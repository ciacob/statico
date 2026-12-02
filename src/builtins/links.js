'use strict';

/**
 * links.js — the links built-in: root-relative links made relative to the
 * page that holds them, so a site works from any folder or host path.
 *
 * Pure functions; nothing runs unless a site calls them, from an output
 * interceptor as `tools.links.relativize(args.content, args['file-path'],
 * args['out-dir'])`. Taken from the music portfolio's relativize-links.
 */

const path = require('path');

// href="...", src="..." and action="...", in single or double quotes.
// Captures: [1] attribute, [2] quote, [3] value.
const ATTR_RE = /\b(href|src|action)=(['"])([^'"]+)\2/g;

/**
 * Whether a link is root-relative: one "/" first, not "//".
 *
 * @param {string} value
 * @returns {boolean}
 */
function isRootRelative(value) {
  if (!value || value.length < 2)          return false;
  if (!value.startsWith('/'))              return false;
  return !value.startsWith('//');          // protocol-relative (a scheme never starts with "/")
}

/**
 * The root-relative href, src and action values of an HTML page rewritten
 * relative to the page, the root being the output folder.
 *
 * @param {string} html      The page
 * @param {string} filePath  Absolute path the page is written to
 * @param {string} outDir    Absolute path of the output folder (the site's root)
 * @returns {{ html: string, count: number }}  The page, and how many links changed
 */
function relativize(html, filePath, outDir) {
  let count = 0;
  const fromDir = path.dirname(filePath);

  const result = html.replace(ATTR_RE, (match, attr, quote, value) => {
    if (!isRootRelative(value)) return match;
    let relative = path.relative(fromDir, path.join(outDir, value)).split(path.sep).join('/');
    if (!relative.startsWith('.')) relative = './' + relative;
    count++;
    return `${attr}=${quote}${relative}${quote}`;
  });

  return { html: result, count };
}

module.exports = { isRootRelative, relativize };
