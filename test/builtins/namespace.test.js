'use strict';

/**
 * namespace.test.js — statico's built-ins in templates: the reserved resolver
 * namespace `statico` ({{fn:statico.*}}), in builds and in validation.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { spawnSync } = require('child_process');

const { build } = require('../../src/cli/build');
const { loadRegistry, RegistryError } = require('../../src/engine/registry');

const VALIDATE = path.join(__dirname, '..', '..', 'bin', 'validate.js');

/** A scratch site holding the given files, a page built from _templates/p.html. */
function siteWith(files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-ns-')));
  const all = {
    'contents/commons.json': '{}',
    'build.json': JSON.stringify({ buildSteps: [
      { type: 'resolve', template: 'p.html', target: 'p' },
      { type: 'output', source: 'p', target: 'p.html' },
    ]}),
    ...files,
  };
  for (const [file, content] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  return root;
}

const page = site => fs.readFileSync(path.join(site, '_out', 'p.html'), 'utf8');

describe('the statico namespace in templates', () => {
  it('renders a Markdown file inline in a page', async () => {
    const site = siteWith({
      'texts/bio.md': '**Bio**',
      '_templates/p.html': '<div>{{fn:statico.markdown(texts/bio.md)}}</div>',
    });
    await build(site, { logger: () => {} });
    assert.equal(page(site), '<div><p><strong>Bio</strong></p>\n</div>');
  });

  it('renders a ctx value, the call being the whole template', async () => {
    const site = siteWith({
      'contents/commons.json': JSON.stringify({ notes: 'Some *notes*' }),
      '_templates/p.html': '{{fn:statico.markdown({{commons.notes}})}}',
    });
    await build(site, { logger: () => {} });
    assert.equal(page(site), '<p>Some <em>notes</em></p>\n');
  });

  it('refuses a file outside the site', async () => {
    const site = siteWith({ '_templates/p.html': '{{fn:statico.markdown(../x.md)}}' });
    fs.writeFileSync(path.join(site, '..', 'x.md'), 'x');
    await assert.rejects(() => build(site, { logger: () => {} }), /outside the site/);
  });

  it('is reserved: a site exporting it is refused', () => {
    const site = siteWith({ '_resolvers/mine.js': 'module.exports = { statico: { markdown: () => "mine" } };' });
    assert.throws(() => loadRegistry(path.join(site, '_resolvers')), /reserved/);
    assert.throws(() => loadRegistry(path.join(site, '_resolvers')), RegistryError);
  });

  it('wins over a registry handed to withBuiltins that has one (programmatic use)', () => {
    const { withBuiltins } = require('../../src/builtins');
    const reg = withBuiltins({ statico: { markdown: () => 'theirs' } }, os.tmpdir());
    assert.equal(reg.statico.markdown('*a*'), '<p><em>a</em></p>\n');
  });

  it('sits beside the site\'s own namespaces', async () => {
    const site = siteWith({
      '_resolvers/utils.js': 'module.exports = { utils: { up: s => s.toUpperCase() } };',
      '_templates/p.html': '{{fn:utils.up(a)}} {{fn:statico.markdown(b)}}',
    });
    await build(site, { logger: () => {} });
    assert.equal(page(site), 'A <p>b</p>\n');
  });
});

describe('validation knows the statico namespace', () => {
  const validate = site => spawnSync(process.execPath, [VALIDATE, site], { encoding: 'utf8' });

  it('a call to one of its functions validates', () => {
    const site = siteWith({
      'texts/bio.md': 'x',
      '_templates/p.html': 'x',
      'build.json': JSON.stringify({ buildSteps: [
        { type: 'resolve', template: '{{fn:statico.markdown(texts/bio.md)}}', target: 'p' },
      ]}),
    });
    const r = validate(site);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  it('a call to a function it lacks does not', () => {
    const site = siteWith({
      'build.json': JSON.stringify({ buildSteps: [
        { type: 'resolve', template: '{{fn:statico.nothing()}}', target: 'p' },
      ]}),
    });
    const r = validate(site);
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /statico\.nothing/);
  });

  it('a site exporting it fails validation', () => {
    const site = siteWith({ '_resolvers/mine.js': 'module.exports = { statico: { x: () => 1 } };' });
    const r = validate(site);
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /reserved/);
  });
});
