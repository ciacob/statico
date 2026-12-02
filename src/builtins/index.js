'use strict';

/**
 * builtins/index.js — statico's built-ins, bound to a site's folder, in the
 * two places a site reaches them:
 *   - tools: what an interceptor's transform gets besides `log`
 *     (tools.markdown.auto(value), tools.links.relativize(...));
 *   - the resolver namespace `statico`, reserved, for templates and
 *     build.json ({{fn:statico.markdown(texts/bio.md)}}).
 * Nothing runs unless a site calls it.
 */

const { createMarkdown } = require('./markdown');
const links = require('./links');

const NAMESPACE = 'statico';

/** What interceptors get in `tools`, besides `log`. */
function toolsFor(siteRoot) {
  return { markdown: createMarkdown(siteRoot), links };
}

/** The `statico` resolver namespace: template-callable, arguments as strings. */
function namespaceFor(siteRoot) {
  const markdown = createMarkdown(siteRoot);
  return {
    /** A value made HTML by what it is: a path to an .md or .html file of the site, HTML, or Markdown text. */
    markdown: value => markdown.auto(value),
  };
}

/** A site's resolver registry with the `statico` namespace added (a new object). */
function withBuiltins(registry, siteRoot) {
  return { ...registry, [NAMESPACE]: namespaceFor(siteRoot) };
}

module.exports = { NAMESPACE, toolsFor, namespaceFor, withBuiltins };
