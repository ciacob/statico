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
const { createJson } = require('./json');
const i18n = require('./i18n');

const NAMESPACE = 'statico';

/** What interceptors and resolvers get in `tools`, besides `log` (which the loader reports to). */
function toolsFor(siteRoot, log = () => {}) {
  return { markdown: createMarkdown(siteRoot), links, json: createJson(siteRoot, log), i18n };
}

/** The `statico` resolver namespace: template-callable, arguments as strings. */
function namespaceFor(siteRoot, log = () => {}) {
  const markdown = createMarkdown(siteRoot);
  const json = createJson(siteRoot, log);
  return {
    /** A value made HTML by what it is: a path to an .md or .html file of the site, HTML, or Markdown text. */
    markdown: value => markdown.auto(value),
    /** A localised field in a language: t(field, lang, fallback), the fallback English by default. */
    t: i18n.t,
    /** A folder's .json files as an array: loadJsonDir(dir, sortBy, order, onError), the last three optional. */
    loadJsonDir: (dir, sortBy, order, onError) =>
      json.loadDir(dir, { sortBy: sortBy || undefined, order: order || undefined, onError: onError || undefined }),
  };
}

/** A site's resolver registry with the `statico` namespace added (a new object). */
function withBuiltins(registry, siteRoot, log) {
  return { ...registry, [NAMESPACE]: namespaceFor(siteRoot, log) };
}

module.exports = { NAMESPACE, toolsFor, namespaceFor, withBuiltins };
