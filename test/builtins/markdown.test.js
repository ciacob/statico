'use strict';

/**
 * markdown.test.js — the Markdown built-in (src/builtins/markdown.js) and its
 * reach from interceptors (tools.markdown) during a build.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fsp  = require('fs/promises');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const { render, classify, createMarkdown } = require('../../src/builtins/markdown');
const { build } = require('../../src/cli/build');

/** A scratch site root holding the given files. */
function siteWith(files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-md-')));
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  return root;
}

describe('render', () => {
  it('renders Markdown to HTML', () => {
    assert.equal(render('# Hi\n\nSome *text*.'), '<h1>Hi</h1>\n<p>Some <em>text</em>.</p>\n');
  });

  it('opens external links in a new tab, by default', () => {
    for (const href of ['https://a.org/x', 'mailto:me@a.org', '//cdn.a.org/x']) {
      assert.equal(render(`[a](${href})`),
        `<p><a href="${href}" target="_blank" rel="noopener noreferrer">a</a></p>\n`, href);
    }
  });

  it('leaves internal links alone, and keeps a title', () => {
    assert.equal(render('[a](/en/home.html "Home")'), '<p><a href="/en/home.html" title="Home">a</a></p>\n');
    assert.equal(render('[a](notes.html)'), '<p><a href="notes.html">a</a></p>\n');
  });

  it('renders formatting inside a link', () => {
    assert.equal(render('[**a**](https://a.org)'),
      '<p><a href="https://a.org" target="_blank" rel="noopener noreferrer"><strong>a</strong></a></p>\n');
  });

  it('opens external links in place when asked', () => {
    assert.equal(render('[a](https://a.org)', { externalLinksInNewTab: false }),
      '<p><a href="https://a.org">a</a></p>\n');
  });

  it('takes GitHub tables, and no hard breaks on single newlines', () => {
    assert.match(render('| a |\n|---|\n| b |'), /<table>/);
    assert.equal(render('one\ntwo'), '<p>one\ntwo</p>\n');
  });
});

describe('classify', () => {
  it('tells inline HTML, an HTML file, a Markdown file and inline Markdown apart', () => {
    assert.equal(classify('<p>hi</p>'), 'inline-html');
    assert.equal(classify('texts/bio.html'), 'html-file');
    assert.equal(classify(' /texts/bio.md '), 'md-file');
    assert.equal(classify('Some **bold** text'), 'inline-md');
  });

  it('takes a lone <br> for Markdown, not HTML', () => {
    assert.equal(classify('one<br>two<br/>three<br />four'), 'inline-md');
    assert.equal(classify('Some <strong>bold</strong><br> text'), 'inline-html');
  });

  it('takes a path with trailing spaces, and a Markdown link to a file for Markdown', () => {
    assert.equal(classify('texts/bio.html  '), 'html-file');
    assert.equal(classify('See [the notes](notes.md) here'), 'inline-md');
  });

  it('takes a path only when it is the whole value', () => {
    assert.equal(classify('See notes.md\nfor more'), 'inline-md');
    assert.equal(classify('See notes.html\nfor more'), 'inline-md');
  });
});

describe('a site\'s markdown (createMarkdown)', () => {
  const root = siteWith({
    'texts/bio.md': '**Bio**',
    'texts/bio.html': '<b>raw</b>',
    'texts/links.md': '[a](https://a.org)',
    '../outside.md': 'secret',
  });
  const md = createMarkdown(root);

  it('renders a Markdown file of the site, relative or root-relative', () => {
    assert.equal(md.renderFile('texts/bio.md'), '<p><strong>Bio</strong></p>\n');
    assert.equal(md.renderFile('/texts/bio.md'), '<p><strong>Bio</strong></p>\n');
  });

  it('renders a file with options', () => {
    assert.equal(md.renderFile('texts/links.md', { externalLinksInNewTab: false }),
      '<p><a href="https://a.org">a</a></p>\n');
  });

  it('refuses a file outside the site, and a missing one', () => {
    assert.throws(() => md.renderFile('../outside.md'), /outside the site/);
    assert.throws(() => md.renderFile('texts/../../outside.md'), /outside the site/);
    assert.throws(() => md.renderFile('texts/none.md'), /not found/);
  });

  it('auto: passes HTML through, reads an HTML file, renders a Markdown file or text', () => {
    assert.equal(md.auto('<p>hi</p>'), '<p>hi</p>');
    assert.equal(md.auto('<span>a</span> *b*'), '<span>a</span> *b*');
    assert.equal(md.auto('texts/bio.html'), '<b>raw</b>');
    assert.equal(md.auto('texts/bio.md'), '<p><strong>Bio</strong></p>\n');
    assert.equal(md.auto('TBD'), '<p>TBD</p>\n');
  });

  it('auto: refuses an HTML file outside the site', () => {
    assert.throws(() => md.auto('../outside.html'), /outside the site/);
  });

  it('auto: leaves what is not text as it is', () => {
    assert.equal(md.auto(undefined), undefined);
    assert.deepEqual(md.auto({ a: 1 }), { a: 1 });
  });

  it('render, with options, as the module\'s', () => {
    assert.equal(md.render('[a](https://a.org)', { externalLinksInNewTab: false }),
      '<p><a href="https://a.org">a</a></p>\n');
  });
});

describe('tools.markdown in a build', () => {
  it('an interceptor renders through it, files read from the site', async () => {
    const site = siteWith({
      'contents/commons.json': '{}',
      'texts/note.md': '*note*',
      '_templates/p.html': 'texts/note.md',
      '_interceptors/md/interceptor.json': JSON.stringify({ name: 'site.md', stepType: 'resolve' }),
      '_interceptors/md/transformation.js':
        'exports.transform = (args, out, tools) => { out.response = tools.markdown.auto(args.value); };',
      'build.json': JSON.stringify({ buildSteps: [
        { type: 'resolve', template: 'p.html', target: 'p' },
        { type: 'output', source: 'p', target: 'p.html' },
      ]}),
    });
    await build(site, { logger: () => {} });
    assert.equal(fs.readFileSync(path.join(site, '_out', 'p.html'), 'utf8'), '<p><em>note</em></p>\n');
  });

  it('tools still carries log', async () => {
    const lines = [];
    const site = siteWith({
      'contents/commons.json': '{}',
      '_templates/p.html': 'x',
      '_interceptors/l/interceptor.json': JSON.stringify({ name: 'site.l', stepType: 'resolve' }),
      '_interceptors/l/transformation.js': "exports.transform = (args, out, tools) => { tools.log('seen'); };",
      'build.json': JSON.stringify({ buildSteps: [{ type: 'resolve', template: 'p.html', target: 'p' }] }),
    });
    await build(site, { logger: line => lines.push(line) });
    assert.ok(lines.includes('seen'), lines.join('\n'));
  });
});
