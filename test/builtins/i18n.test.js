'use strict';

/**
 * i18n.test.js — the localised field (src/builtins/i18n.js): tools.i18n.t and
 * {{fn:statico.t(...)}}.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');

const { t } = require('../../src/builtins/i18n');
const { toolsFor, namespaceFor } = require('../../src/builtins');

describe('t(field, lang, fallback)', () => {
  const title = { en: 'Fall', ro: 'Toamna', fr: 'Automne' };

  it('gives the field in the language asked', () => {
    assert.equal(t(title, 'ro'), 'Toamna');
  });

  it('falls back to English, then to the first value', () => {
    assert.equal(t(title, 'de'), 'Fall');
    assert.equal(t({ ro: 'Toamna', en: 'Fall' }, 'de'), 'Fall');   // English, not merely the first
    assert.equal(t({ ro: 'Toamna', fr: 'Automne' }, 'de'), 'Toamna');
  });

  it('falls back to the language given instead of English', () => {
    assert.equal(t(title, 'de', 'fr'), 'Automne');
  });

  it('takes an empty text in the language asked as its value', () => {
    assert.equal(t({ en: 'Fall', ro: '' }, 'ro'), '');
  });

  it('gives a plain string as it is, and nothing as an empty text', () => {
    assert.equal(t('Fall', 'ro'), 'Fall');
    for (const none of [null, undefined, '', {}]) assert.equal(t(none, 'ro'), '', String(none));
  });

  it('gives a value that is not text as it is', () => {
    assert.equal(t({ en: 3 }, 'en'), 3);
  });
});

describe('reached', () => {
  it('as tools.i18n.t', () => {
    assert.equal(toolsFor(os.tmpdir()).i18n.t({ en: 'a', ro: 'b' }, 'ro'), 'b');
  });

  it('with the language switch scripts, as tools.i18n', () => {
    const { i18n } = toolsFor(os.tmpdir());
    assert.match(i18n.switchScript(['en']), /data-lang-switch/);
    assert.match(i18n.arrivalScript(['en'], 'en'), /home\.html/);
  });

  it('as statico.t', () => {
    assert.equal(namespaceFor(os.tmpdir()).t({ en: 'a', ro: 'b' }, 'xx'), 'a');
    assert.equal(namespaceFor(os.tmpdir()).t({ en: 'a', ro: 'b' }, 'xx', 'ro'), 'b');
  });
});
