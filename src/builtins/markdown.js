'use strict';

/**
 * markdown.js — the Markdown built-in.
 *
 * Pure functions; nothing runs unless a site calls them: from an interceptor
 * as `tools.markdown.*` (bound to the site's folder), or from code requiring
 * this module. Rendering is `marked` (GitHub-flavoured, no hard breaks on
 * single newlines), with external links opened in a new tab unless asked
 * otherwise. Taken from the music portfolio's `resolve-piece-content`.
 */

const fs   = require('fs');
const path = require('path');
const { Marked, Renderer } = require('marked');

// Any HTML tag but <br>: a value holding one is HTML already.
const NON_BR_TAG_RE = /<(?!\s*\/?br\b)[a-zA-Z][^>]*>/i;
// A whole value that is a path to an .html or an .md file.
const HTML_PATH_RE = /^[^\n]+\.html\s*$/i;
const MD_PATH_RE   = /^[^\n]+\.md\s*$/i;
// A link to elsewhere: a scheme ("https:", "mailto:") or protocol-relative.
const EXTERNAL_RE  = /^([a-z][a-z0-9+\-.]*:|\/\/)/i;

const CATEGORY = {
  INLINE_HTML: 'inline-html',
  HTML_FILE:   'html-file',
  MD_FILE:     'md-file',
  INLINE_MD:   'inline-md',
};

/** A Marked instance per option set, so no option leaks between callers. */
const instances = new Map();
function markedFor(externalLinksInNewTab) {
  if (!instances.has(externalLinksInNewTab)) {
    const instance = new Marked({ gfm: true, breaks: false });
    if (externalLinksInNewTab) {
      instance.use({
        renderer: {
          link(token) {
            const html = Renderer.prototype.link.call(this, token);
            return EXTERNAL_RE.test(token.href)
              ? html.replace('>', ' target="_blank" rel="noopener noreferrer">')
              : html;
          },
        },
      });
    }
    instances.set(externalLinksInNewTab, instance);
  }
  return instances.get(externalLinksInNewTab);
}

/**
 * Markdown text as HTML.
 *
 * @param {string} text
 * @param {object} [options]  { externalLinksInNewTab: true }
 * @returns {string}
 */
function render(text, options = {}) {
  return markedFor(options.externalLinksInNewTab !== false).parse(text);
}

/**
 * What a value is: inline HTML, a path to an HTML file, a path to a Markdown
 * file, or else inline Markdown. One of CATEGORY's values.
 *
 * @param {string} content
 * @returns {string}
 */
function classify(content) {
  if (NON_BR_TAG_RE.test(content)) return CATEGORY.INLINE_HTML;
  if (HTML_PATH_RE.test(content))  return CATEGORY.HTML_FILE;
  if (MD_PATH_RE.test(content))    return CATEGORY.MD_FILE;
  return CATEGORY.INLINE_MD;
}

/**
 * A file of the site: relative or root-relative ("/texts/a.md") to its folder;
 * refused if it leaves the folder or is missing.
 */
function readSiteFile(siteRoot, rawPath) {
  const trimmed  = rawPath.trim();
  const resolved = path.resolve(siteRoot, trimmed.replace(/^\//, ''));
  const rel = path.relative(siteRoot, resolved);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new Error(`"${rawPath}" is outside the site (${siteRoot})`);
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: "${rawPath}" (${resolved})`);
  }
  return fs.readFileSync(resolved, 'utf8');
}

/**
 * The Markdown built-in bound to a site's folder: what interceptors get as
 * `tools.markdown`.
 *
 * @param {string} siteRoot  Absolute path to the site folder
 */
function createMarkdown(siteRoot) {
  return {
    render,
    classify,
    /** A Markdown file of the site, rendered. */
    renderFile(filePath, options) {
      return render(readSiteFile(siteRoot, filePath), options);
    },
    /**
     * A value made HTML by what it is (classify): inline HTML as it is, an
     * HTML file read in, a Markdown file or inline Markdown rendered. What is
     * not a string is returned as it is.
     */
    auto(content, options) {
      if (typeof content !== 'string') return content;
      switch (classify(content)) {
        case CATEGORY.INLINE_HTML: return content;
        case CATEGORY.HTML_FILE:   return readSiteFile(siteRoot, content);
        case CATEGORY.MD_FILE:     return render(readSiteFile(siteRoot, content), options);
        default:                   return render(content, options);
      }
    },
  };
}

module.exports = { render, classify, createMarkdown, CATEGORY };
