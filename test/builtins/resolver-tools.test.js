'use strict';

/**
 * resolver-tools.test.js — a resolver file may export a function of `tools`
 * (the built-ins interceptors get, and log); statico calls it and registers
 * the namespaces it returns.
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

function siteWith(files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-rt-')));
  const all = {
    'contents/commons.json': '{}',
    'build.json': JSON.stringify({ buildSteps: [
      { type: 'resolve', template: 'p.html', target: 'p' },
      { type: 'output', source: 'p', target: 'p.html' },
    ]}),
    ...files,
  };
  for (const [f, content] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), content);
  }
  return root;
}

describe('a resolver exporting a function of tools', () => {
  it('reaches the built-ins, bound to the site', async () => {
    const site = siteWith({
      'texts/a.md': '*a*',
      '_resolvers/mine.js': 'module.exports = tools => ({ mine: { md: p => tools.markdown.auto(p) } });',
      '_templates/p.html': '<div>{{fn:mine.md(texts/a.md)}}</div>',
    });
    await build(site, { logger: () => {} });
    assert.equal(fs.readFileSync(path.join(site, '_out', 'p.html'), 'utf8'), '<div><p><em>a</em></p>\n</div>');
  });

  it('gets links, and the build\'s log', async () => {
    const lines = [];
    const site = siteWith({
      '_resolvers/mine.js': "module.exports = tools => ({ mine: { x: () => { tools.log('from a resolver'); " +
        "return typeof tools.links.relativize; } } });",
      '_templates/p.html': '{{fn:mine.x()}}',
    });
    await build(site, { logger: line => lines.push(line) });
    assert.ok(lines.includes('from a resolver'), lines.join('\n'));
    assert.equal(fs.readFileSync(path.join(site, '_out', 'p.html'), 'utf8'), 'function');
  });

  it('sits beside plain-object resolver files', async () => {
    const site = siteWith({
      '_resolvers/a.js': 'module.exports = { a: { x: () => "A" } };',
      '_resolvers/b.js': 'module.exports = () => ({ b: { x: () => "B" } });',
      '_templates/p.html': '{{fn:a.x()}}{{fn:b.x()}}',
    });
    await build(site, { logger: () => {} });
    assert.equal(fs.readFileSync(path.join(site, '_out', 'p.html'), 'utf8'), 'AB');
  });

  it('must return a plain object of namespaces', () => {
    const site = siteWith({ '_resolvers/bad.js': 'module.exports = () => 42;' });
    assert.throws(() => loadRegistry(path.join(site, '_resolvers'), {}), RegistryError);
  });

  it('is named when it throws', () => {
    const site = siteWith({ '_resolvers/bad.js': 'module.exports = () => { throw new Error("boom"); };' });
    assert.throws(() => loadRegistry(path.join(site, '_resolvers'), {}), /bad\.js.*boom/);
  });

  it('may not return the reserved namespace', () => {
    const site = siteWith({ '_resolvers/bad.js': 'module.exports = () => ({ statico: { x: () => 1 } });' });
    assert.throws(() => loadRegistry(path.join(site, '_resolvers'), {}), /reserved/);
  });

  it('gets an empty tools object when loadRegistry is given none', () => {
    const site = siteWith({ '_resolvers/r.js': 'module.exports = tools => ({ r: { keys: () => Object.keys(tools) } });' });
    assert.deepEqual(loadRegistry(path.join(site, '_resolvers')).r.keys(), []);
  });

  it('validates, with the tools it takes when it loads', () => {
    const site = siteWith({
      '_resolvers/mine.js': 'module.exports = tools => ({ mine: { md: tools.markdown.auto } });',
      '_templates/p.html': 'x',
      'build.json': JSON.stringify({ buildSteps: [
        { type: 'resolve', template: '{{fn:mine.md(x)}}', target: 'p' },
      ]}),
    });
    const r = spawnSync(process.execPath, [VALIDATE, site], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });
});
