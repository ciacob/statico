'use strict';

/**
 * i18n.js — localised fields: { en: 'Fall', ro: 'Toamna' } read in one
 * language. Reached as `tools.i18n.t(field, lang)` and
 * {{fn:statico.t(field, lang)}}. From the music portfolio's t().
 */

/**
 * A field in a language: the language asked, else the fallback language, else
 * the field's first value. A plain string is its own value; nothing gives ''.
 * An empty text in a language is that language's value (no fallback).
 *
 * @param {object|string} field     { <lang>: value, ... }, or a plain string
 * @param {string}        lang
 * @param {string}        [fallback='en']
 * @returns {*}
 */
function t(field, lang, fallback = 'en') {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return field[lang] ?? field[fallback] ?? Object.values(field)[0] ?? '';
}

module.exports = { t };
