'use strict';

/**
 * out-dir.test.js
 *
 * The output folder: <site>/_out by default, any folder through build()'s
 * `outDir` option or the CLI's `--out <dir>`; the output and copy steps are
 * bound to it, and a folder holding the sources is refused.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fsp  = require('fs/promises');
const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { spawnSync } = require('child_process');

const { build } = require('../../src/cli/build');

const BIN = path.join(__dirname, '..', '..', 'bin', 'build.js');
const quiet = { logger: () => {} };

/** A scratch folder holding a site (`site/`) whose build writes a page and copies an asset. */
async function makeSite(steps) {
  const root = fs.realpathSync(await fsp.mkdtemp(path.join(os.tmpdir(), 'statico-out-')));
  const site = path.join(root, 'site');
  for (const d of ['_templates', 'contents', 'assets']) {
    await fsp.mkdir(path.join(site, d), { recursive: true });
  }
  await fsp.writeFile(path.join(site, 'contents', 'commons.json'), '{"site":{"name":"Out"}}');
  await fsp.writeFile(path.join(site, '_templates', 'index.html'), '<p>{{commons.site.name}}</p>');
  await fsp.writeFile(path.join(site, 'assets', 'logo.png'), 'fake-png');
  await fsp.writeFile(path.join(site, 'build.json'), JSON.stringify({ buildSteps: steps || [
    { type: 'resolve', template: 'index.html', target: 'pages.index' },
    { type: 'output', source: 'pages.index', target: 'index.html' },
    { type: 'copy', source: 'assets', target: 'assets' },
  ]}));
  return { root, site };
}

const read = file => fs.readFileSync(file, 'utf8');

describe('the output folder', () => {
  it('is <site>/_out by default', async () => {
    const { site } = await makeSite();
    await build(site, quiet);
    assert.equal(read(path.join(site, '_out', 'index.html')), '<p>Out</p>');
    assert.equal(read(path.join(site, '_out', 'assets', 'logo.png')), 'fake-png');
  });

  it('is the outDir option when given, and <site>/_out is left alone', async () => {
    const { root, site } = await makeSite();
    const out = path.join(root, 'elsewhere', 'out');
    await build(site, { ...quiet, outDir: out });
    assert.equal(read(path.join(out, 'index.html')), '<p>Out</p>');
    assert.equal(read(path.join(out, 'assets', 'logo.png')), 'fake-png');
    assert.equal(fs.existsSync(path.join(site, '_out')), false);
  });

  it('is cleared before the build', async () => {
    const { root, site } = await makeSite();
    const out = path.join(root, 'out');
    await fsp.mkdir(out);
    await fsp.writeFile(path.join(out, 'stale.html'), 'old');
    await build(site, { ...quiet, outDir: out });
    assert.equal(fs.existsSync(path.join(out, 'stale.html')), false);
  });

  it('refuses the site folder itself, or one that holds it, and deletes nothing', async () => {
    const { root, site } = await makeSite();
    await assert.rejects(() => build(site, { ...quiet, outDir: site }), /holds the site/);
    await assert.rejects(() => build(site, { ...quiet, outDir: root }), /holds the site/);
    assert.equal(fs.existsSync(path.join(site, 'build.json')), true);
  });
});

describe('the steps are bound to the output folder', () => {
  // The escapes below land in <site>/_out: a step still bound to it would let them through.
  it('an output step may not write outside it', async () => {
    const { root, site } = await makeSite([
      { type: 'resolve', template: 'index.html', target: 'x' },
      { type: 'output', source: 'x', target: '../site/_out/escape.html' },
    ]);
    await assert.rejects(() => build(site, { ...quiet, outDir: path.join(root, 'out') }), /escapes/);
    assert.equal(fs.existsSync(path.join(site, '_out', 'escape.html')), false);
  });

  it('a copy step may not write outside it', async () => {
    const { root, site } = await makeSite([
      { type: 'copy', source: 'assets/logo.png', target: '../site/_out/logo.png' },
    ]);
    await assert.rejects(() => build(site, { ...quiet, outDir: path.join(root, 'out') }), /escapes/);
    assert.equal(fs.existsSync(path.join(site, '_out', 'logo.png')), false);
  });

  it('a copy step still reads from the site folder only', async () => {
    const { root, site } = await makeSite([
      { type: 'copy', source: '../outside.txt', target: 'outside.txt' },
    ]);
    await fsp.writeFile(path.join(root, 'outside.txt'), 'outside');
    await assert.rejects(() => build(site, { ...quiet, outDir: path.join(root, 'out') }), /escapes site root/);
  });
});

describe('the CLI', () => {
  const cli = (args, cwd) => spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8' });

  it('takes --out <dir>, relative to where it is run', async () => {
    const { root } = await makeSite();
    const r = cli(['site', '--out', 'built'], root);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(read(path.join(root, 'built', 'index.html')), '<p>Out</p>');
    assert.equal(fs.existsSync(path.join(root, 'site', '_out')), false);
  });

  it('takes --out=<dir>, and options before the site', async () => {
    const { root } = await makeSite();
    const r = cli(['--out=built', 'site'], root);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(read(path.join(root, 'built', 'index.html')), '<p>Out</p>');
  });

  it('writes <site>/_out without --out', async () => {
    const { root, site } = await makeSite();
    const r = cli(['site'], root);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(read(path.join(site, '_out', 'index.html')), '<p>Out</p>');
  });

  it('refuses --out with no folder', async () => {
    const { root, site } = await makeSite();
    const r = cli(['site', '--out'], root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--out/);
    assert.equal(fs.existsSync(path.join(site, '_out')), false);
  });
});
