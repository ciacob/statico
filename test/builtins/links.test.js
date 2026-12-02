'use strict';

/**
 * links.test.js — the links built-in (src/builtins/links.js), the output
 * folder handed to copy and output interceptors (`out-dir`), and tools.links
 * in a build. The link cases come from the music portfolio's relativize-links.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const { isRootRelative, relativize } = require('../../src/builtins/links');
const { build } = require('../../src/cli/build');

const OUT = path.join('/site', '_out');
const file = (...parts) => path.join(OUT, ...parts);

describe('isRootRelative', () => {
  it('takes a path from the site root', () => {
    assert.equal(isRootRelative('/assets/css/site.css'), true);
    assert.equal(isRootRelative('/en/home.html?x=1'), true);
  });

  it('leaves protocol-relative, absolute, mailto, data, relative and empty values', () => {
    for (const v of ['//cdn.a.org/x.js', 'https://a.org/x', 'mailto:a@b.org', 'data:image/png;base64,abc',
      '../assets/x.css', 'x.css', '', '/', undefined]) {
      assert.equal(isRootRelative(v), false, String(v));
    }
  });
});

describe('relativize', () => {
  it('rewrites href, src and action from a shallow file', () => {
    const at = file('en', 'home.html');
    assert.deepEqual(relativize('<link href="/assets/css/site.css">', at, OUT),
      { html: '<link href="../assets/css/site.css">', count: 1 });
    assert.equal(relativize('<script src="/assets/js/app.js">', at, OUT).html, '<script src="../assets/js/app.js">');
    assert.equal(relativize('<form action="/en/send">', at, OUT).html, '<form action="./send">');
  });

  it('gives a same-folder link a leading ./, and a cross-language one its ../', () => {
    const at = file('en', 'home.html');
    assert.equal(relativize('<a href="/en/contact.html">', at, OUT).html, '<a href="./contact.html">');
    assert.equal(relativize('<a href="/ro/home.html">', at, OUT).html, '<a href="../ro/home.html">');
  });

  it('rewrites to the right depth from a deep file', () => {
    const at = file('en', 'portfolio', 'music', 'fulgura.html');
    assert.equal(relativize('<link href="/assets/css/site.css">', at, OUT).html,
      '<link href="../../../assets/css/site.css">');
    assert.equal(relativize('<a href="/en/portfolio/music/hortus.html">', at, OUT).html,
      '<a href="./hortus.html">');
    assert.equal(relativize('<a href="/ro/portfolio/music/fulgura.html">', at, OUT).html,
      '<a href="../../../ro/portfolio/music/fulgura.html">');
  });

  it('gives ./ for a link to its own folder', () => {
    assert.equal(relativize('<a href="/en">', file('en', 'x.html'), OUT).html, '<a href="./">');
  });

  it('counts what it rewrites, and keeps single quotes', () => {
    const at = file('en', 'home.html');
    assert.equal(relativize('<link href="/a.css"><a href="/b.html"><img src="/c.png">', at, OUT).count, 3);
    assert.equal(relativize("<link href='/a.css'>", at, OUT).html, "<link href='../a.css'>");
  });

  it('leaves other links as they are', () => {
    const input = '<a href="https://a.org"><a href="mailto:a@b.org"><a href="../x.html"><a title="/no">';
    assert.deepEqual(relativize(input, file('en', 'home.html'), OUT), { html: input, count: 0 });
  });
});

/** A scratch site: one page linking to its stylesheet, an asset copied, and the given interceptors. */
function siteWith(interceptors) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-links-')));
  const files = {
    'contents/commons.json': '{}',
    'assets/site.css': 'css',
    '_templates/p.html': '<link href="/assets/site.css">',
    'build.json': JSON.stringify({ buildSteps: [
      { type: 'copy', source: 'assets', target: 'assets' },
      { type: 'resolve', template: 'p.html', target: 'p' },
      { type: 'output', source: 'p', target: 'en/p.html' },
    ]}),
  };
  for (const [name, { stepType, body }] of Object.entries(interceptors)) {
    files[`_interceptors/${name}/interceptor.json`] = JSON.stringify({ name: `site.${name}`, stepType });
    files[`_interceptors/${name}/transformation.js`] = `exports.transform = (args, output, tools) => { ${body} };`;
  }
  for (const [f, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), content);
  }
  return root;
}

describe('the output folder reaches copy and output interceptors', () => {
  const recorder = stepType => ({ stepType,
    body: `require('fs').appendFileSync(${JSON.stringify(path.join(os.tmpdir(), 'statico-outdir-'))} + process.pid + '-' + ${JSON.stringify(stepType)}, args['out-dir'] + '\\n');` });
  const seen = stepType => {
    const f = path.join(os.tmpdir(), `statico-outdir-${process.pid}-${stepType}`);
    const lines = fs.readFileSync(f, 'utf8').trim().split('\n');
    fs.rmSync(f);
    return [...new Set(lines)];
  };

  it('as out-dir: <site>/_out by default', async () => {
    const site = siteWith({ c: recorder('copy'), o: recorder('output') });
    await build(site, { logger: () => {} });
    assert.deepEqual(seen('copy'), [path.join(site, '_out')]);
    assert.deepEqual(seen('output'), [path.join(site, '_out')]);
  });

  it('as out-dir: the folder given, when built elsewhere', async () => {
    const site = siteWith({ c: recorder('copy'), o: recorder('output') });
    const out = path.join(path.dirname(site), 'elsewhere');
    await build(site, { logger: () => {}, outDir: out });
    assert.deepEqual(seen('copy'), [out]);
    assert.deepEqual(seen('output'), [out]);
  });
});

describe('tools.links in a build', () => {
  it('relativizes a page built in another folder', async () => {
    const site = siteWith({ links: { stepType: 'output',
      body: "const r = tools.links.relativize(args.content, args['file-path'], args['out-dir']); output.response = r.html;" } });
    const out = path.join(path.dirname(site), 'built');
    await build(site, { logger: () => {}, outDir: out });
    assert.equal(fs.readFileSync(path.join(out, 'en', 'p.html'), 'utf8'), '<link href="../assets/site.css">');
  });
});

describe('the output folder, through the pipeline alone', () => {
  it('reaches a copy interceptor as <site>/_out when none is given', async () => {
    const { runPipeline } = require('../../src/engine/pipeline');
    const site = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-pipe-')));
    fs.writeFileSync(path.join(site, 'a.txt'), 'a');
    let seen;
    const interceptors = new Map([['site.c', { definition: { name: 'site.c', stepType: 'copy' },
      transformFn: (args, output) => { seen = args['out-dir']; output.response = true; }, dir: '' }]]);
    await runPipeline({ buildSteps: [{ type: 'copy', source: 'a.txt', target: 'a.txt' }] }, {}, {}, site,
      { interceptors });
    assert.equal(seen, path.join(site, '_out'));
  });
});
