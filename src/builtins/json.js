'use strict';

/**
 * json.js — the JSON folder loader: every .json file of one folder of the
 * site (not its subfolders), parsed, as an array; a natural `loop` collection.
 *
 * Reached as `tools.json.loadDir(dir, options)` from resolvers and
 * interceptors, and as {{fn:statico.loadJsonDir(dir, sortBy, order, onError)}}
 * from templates and build.json. Generalized from the music portfolio's
 * loadPieces.
 */

const fs   = require('fs');
const path = require('path');

const ORDERS   = ['asc', 'desc'];
const ON_ERROR = ['fail', 'skip'];

/** A value by dotted path ("meta.rank"); undefined if any step is missing. */
function getField(obj, field) {
  return field.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

/** Lexicographic comparison of two field values, numbers compared as numbers. */
function compareValues(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * Sort parsed files (already in file-name order; the sort is stable, so
 * equals keep it).
 *
 * @param {object[]}        items
 * @param {string|function} sortBy  A dotted field, or a comparator (a, b) => number
 * @param {string}          order   "asc" or "desc"
 */
function sortItems(items, sortBy, order) {
  const sign = order === 'desc' ? -1 : 1;
  if (typeof sortBy === 'function') {
    return items.sort((a, b) => sign * sortBy(a, b));
  }
  return items.sort((a, b) => {
    const x = getField(a, sortBy);
    const y = getField(b, sortBy);
    const xMissing = x === undefined || x === null;
    const yMissing = y === undefined || y === null;
    if (xMissing || yMissing) return xMissing - yMissing; // those lacking the field last, either way
    return sign * compareValues(x, y);
  });
}

/**
 * The JSON loader bound to a site's folder.
 *
 * @param {string}   siteRoot  Absolute path to the site folder
 * @param {function} [log]     Where skipped files are reported
 */
function createJson(siteRoot, log = () => {}) {
  /**
   * The folder's .json files, parsed, in file-name order unless sorted.
   *
   * @param {string} dir      Relative to the site
   * @param {object} [options]
   *   sortBy:  a dotted field of the data, or a comparator function
   *   order:   "asc" (default) or "desc"
   *   onError: "fail" (default: a file that does not parse, or a missing folder,
   *            stops the build) or "skip" (reported to the log and left out)
   * @returns {object[]}
   */
  function loadDir(dir, options = {}) {
    const { sortBy, order = 'asc', onError = 'fail' } = options;
    if (!ORDERS.includes(order)) throw new Error(`order must be "asc" or "desc", not "${order}"`);
    if (!ON_ERROR.includes(onError)) throw new Error(`onError must be "fail" or "skip", not "${onError}"`);

    const abs = path.resolve(siteRoot, dir);
    const rel = path.relative(siteRoot, abs);
    if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
      throw new Error(`"${dir}" is outside the site (${siteRoot})`);
    }

    const problem = message => {
      if (onError === 'fail') throw new Error(message);
      log(`[statico] ${message}: skipped`);
    };

    if (!fs.existsSync(abs)) {
      problem(`JSON folder not found: "${dir}"`);
      return [];
    }

    const items = [];
    const files = fs.readdirSync(abs, { withFileTypes: true })
      .filter(e => e.isFile() && e.name.endsWith('.json'))
      .map(e => e.name)
      .sort();
    for (const file of files) {
      try {
        items.push(JSON.parse(fs.readFileSync(path.join(abs, file), 'utf8')));
      } catch (e) {
        problem(`Could not parse "${path.join(dir, file)}": ${e.message}`);
      }
    }
    return sortBy ? sortItems(items, sortBy, order) : (order === 'desc' ? items.reverse() : items);
  }

  return { loadDir };
}

module.exports = { createJson, compareValues };
