'use strict';

/**
 * json.test.js — the JSON folder loader (src/builtins/json.js): tools.json.loadDir
 * and {{fn:statico.loadJsonDir(...)}}.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const { createJson } = require('../../src/builtins/json');
const { build } = require('../../src/cli/build');

function siteWith(files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-json-')));
  for (const [f, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return root;
}

const PIECES = {
  'pieces/b.json': { slug: 'b', year: 2019, title: 'beta', meta: { rank: 2 } },
  'pieces/a.json': { slug: 'a', year: 2021, title: 'Alpha', meta: { rank: 3 } },
  'pieces/c.json': { slug: 'c', year: 9, title: 'gamma' },
  'pieces/notes.txt': 'not json',
  'pieces/sub/d.json': { slug: 'd' },
  'pieces/folder.json/e.json': { slug: 'e' },
};
const slugs = list => list.map(p => p.slug);

describe('loadDir', () => {
  const lines = [];
  const json = createJson(siteWith(PIECES), line => lines.push(line));

  it('loads the folder\'s own .json files, by file name', () => {
    assert.deepEqual(slugs(json.loadDir('pieces')), ['a', 'b', 'c']);
  });

  it('sorts by a field, numbers as numbers, ascending or descending', () => {
    assert.deepEqual(slugs(json.loadDir('pieces', { sortBy: 'year' })), ['c', 'b', 'a']);
    assert.deepEqual(slugs(json.loadDir('pieces', { sortBy: 'year', order: 'desc' })), ['a', 'b', 'c']);
  });

  it('reverses file-name order with desc alone', () => {
    assert.deepEqual(slugs(json.loadDir('pieces', { order: 'desc' })), ['c', 'b', 'a']);
  });

  it('sorts text lexicographically', () => {
    assert.deepEqual(slugs(json.loadDir('pieces', { sortBy: 'title' })), ['a', 'b', 'c']);   // "Alpha" < "beta"
  });

  it('sorts by a dotted field, those lacking it last in either direction', () => {
    assert.deepEqual(slugs(json.loadDir('pieces', { sortBy: 'meta.rank' })), ['b', 'a', 'c']);
    assert.deepEqual(slugs(json.loadDir('pieces', { sortBy: 'meta.rank', order: 'desc' })), ['a', 'b', 'c']);
  });

  it('sorts by a function, and desc reverses it', () => {
    const byLength = (x, y) => x.title.length - y.title.length;
    assert.deepEqual(slugs(json.loadDir('pieces', { sortBy: byLength })), ['b', 'a', 'c']);
    assert.deepEqual(slugs(json.loadDir('pieces', { sortBy: byLength, order: 'desc' })), ['a', 'c', 'b']);
  });

  it('keeps file-name order among equals, numbers or text', () => {
    const j = createJson(siteWith({ 'x/b.json': { k: 1, t: 'same', s: 'b' }, 'x/a.json': { k: 1, t: 'same', s: 'a' } }));
    assert.deepEqual(j.loadDir('x', { sortBy: 'k' }).map(p => p.s), ['a', 'b']);
    assert.deepEqual(j.loadDir('x', { sortBy: 't' }).map(p => p.s), ['a', 'b']);
  });

  it('takes a null field as missing', () => {
    const j = createJson(siteWith({ 'x/a.json': { k: null, s: 'a' }, 'x/b.json': { k: 5, s: 'b' } }));
    assert.deepEqual(j.loadDir('x', { sortBy: 'k' }).map(p => p.s), ['b', 'a']);
    assert.deepEqual(j.loadDir('x', { sortBy: 'k', order: 'desc' }).map(p => p.s), ['b', 'a']);    const later = createJson(siteWith({ 'x/a.json': { k: 5, s: 'a' }, 'x/b.json': { k: null, s: 'b' } }));
    assert.deepEqual(later.loadDir('x', { sortBy: 'k', order: 'desc' }).map(p => p.s), ['a', 'b']);
  });

  it('orders by file name whatever order the file system lists them in', (t) => {
    const original = fs.readdirSync;
    t.after(() => { fs.readdirSync = original; });
    fs.readdirSync = (...args) => original(...args).reverse();
    assert.deepEqual(slugs(json.loadDir('pieces')), ['a', 'b', 'c']);
  });

  it('refuses an order that is neither asc nor desc', () => {
    assert.throws(() => json.loadDir('pieces', { order: 'up' }), /order/);
  });

  it('refuses a folder outside the site', () => {
    assert.throws(() => json.loadDir('..'), /outside the site/);
  });
});

describe('a file that does not parse, a missing folder', () => {
  const site = siteWith({ 'p/a.json': { slug: 'a' }, 'p/broken.json': '{ "slug": ' });

  it('fail the load by default, naming the file', () => {
    const json = createJson(site);
    assert.throws(() => json.loadDir('p'), /broken\.json/);
    assert.throws(() => json.loadDir('none'), /not found/);
  });

  it('are skipped with a warning when asked (onError: "skip")', () => {
    const lines = [];
    const json = createJson(site, line => lines.push(line));
    assert.deepEqual(slugs(json.loadDir('p', { onError: 'skip' })), ['a']);
    assert.deepEqual(json.loadDir('none', { onError: 'skip' }), []);
    assert.equal(lines.length, 2);
    assert.match(lines[0], /broken\.json/);
  });

  it('refuses an onError that is neither fail nor skip', () => {
    assert.throws(() => createJson(site).loadDir('p', { onError: 'ignore' }), /onError/);
  });
});

describe('from templates: statico.loadJsonDir(dir, sortBy, order, onError)', () => {
  const { namespaceFor } = require('../../src/builtins');
  const site = siteWith({ ...PIECES, 'p/a.json': { slug: 'a' }, 'p/broken.json': '{' });
  const ns = namespaceFor(site);

  it('passes sortBy and order on, empty ones meaning none', () => {
    assert.deepEqual(slugs(ns.loadJsonDir('pieces', 'year')), ['c', 'b', 'a']);
    assert.deepEqual(slugs(ns.loadJsonDir('pieces', 'year', 'desc')), ['a', 'b', 'c']);
    assert.deepEqual(slugs(ns.loadJsonDir('pieces', '', 'desc')), ['c', 'b', 'a']);
  });

  it('passes onError on', () => {
    assert.throws(() => ns.loadJsonDir('p'), /broken\.json/);
    assert.deepEqual(slugs(ns.loadJsonDir('p', '', '', 'skip')), ['a']);
  });
});

describe('in a build', () => {
  it('feeds a loop from a template-side call, sorted', async () => {
    const site = siteWith({
      ...PIECES,
      'contents/commons.json': '{}',
      '_templates/item.html': '{{item.slug}}',
      '_resolvers/r.js': 'module.exports = { r: { file: slug => slug + ".html" } };',
      'build.json': { buildSteps: [{ type: 'loop', collection: '{{fn:statico.loadJsonDir(pieces, year)}}',
        as: 'item', steps: [
          { type: 'resolve', template: 'item.html', target: 'page' },
          { type: 'output', source: 'page', target: '{{fn:r.file({{item.slug}})}}' },
        ] }] },
    });
    const lines = [];
    await build(site, { logger: line => lines.push(line) });
    const written = lines.filter(l => l.includes('output:')).map(l => l.trim().split(' ').pop());
    assert.deepEqual(written, ['c.html', 'b.html', 'a.html']);
  });

  it('reports a skipped file to the build\'s log, from resolvers and templates', async () => {
    const site = siteWith({
      'p/broken.json': '{',
      'contents/commons.json': '{}',
      '_resolvers/r.js': 'module.exports = tools => ({ r: { n: () => tools.json.loadDir("p", { onError: "skip" }).length } });',
      '_templates/p.html': '{{fn:r.n()}}',
      'build.json': { buildSteps: [
        { type: 'resolve', template: 'p.html', target: 'p' },
        { type: 'loop', collection: '{{fn:statico.loadJsonDir(p, , , skip)}}', as: 'i',
          steps: [{ type: 'resolve', template: 'p.html', target: 'q' }] },
      ] },
    });
    const lines = [];
    await build(site, { logger: line => lines.push(line) });
    assert.equal(lines.filter(l => /broken\.json.*skipped/.test(l)).length, 2, lines.join('\n'));
  });

  it('reaches resolvers and interceptors as tools.json', async () => {
    const site = siteWith({
      ...PIECES,
      'contents/commons.json': '{}',
      '_resolvers/r.js': 'module.exports = tools => ({ r: { n: () => tools.json.loadDir("pieces").length } });',
      '_templates/p.html': '{{fn:r.n()}}',
      'build.json': { buildSteps: [
        { type: 'resolve', template: 'p.html', target: 'p' },
        { type: 'output', source: 'p', target: 'p.html' },
      ] },
    });
    await build(site, { logger: () => {} });
    assert.equal(fs.readFileSync(path.join(site, '_out', 'p.html'), 'utf8'), '3');
  });
});
