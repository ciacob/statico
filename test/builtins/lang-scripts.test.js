'use strict';

/**
 * lang-scripts.test.js — the language switch (src/builtins/i18n.js):
 * switchScript (a click stores the language and goes to the same page in it)
 * and arrivalScript (the root page goes to the stored, else the browser's,
 * else the default language). Each script runs against a stand-in browser.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');

const { switchScript, arrivalScript } = require('../../src/builtins/i18n');

// The music portfolio's script, byte for byte: what switchScript gives with its defaults.
const PORTFOLIO_SWITCH = "(function(){\n  function setCookie(n,v,days){var d=new Date();d.setTime(d.getTime()+days*864e5);document.cookie=n+'='+v+';expires='+d.toUTCString()+';path=/';}\n  var supported=[\"en\",\"ro\"];\n  var segs=window.location.pathname.split('/');\n  var langIdx=-1;\n  for(var i=0;i<segs.length;i++){if(supported.indexOf(segs[i])!==-1){langIdx=i;break;}}\n  document.querySelectorAll('[data-lang-switch]').forEach(function(el){\n    el.addEventListener('click',function(e){\n      e.preventDefault();\n      var target=el.getAttribute('data-lang-switch');\n      setCookie('lang',target,365);\n      if(langIdx!==-1){\n        var next=segs.slice();next[langIdx]=target;\n        window.location.href=next.join('/');\n      }\n    });\n  });\n})();";

/** A stand-in browser: a path, a cookie jar, elements carrying an attribute, a browser language. */
function browser({ pathname = '/', cookie = '', attribute = 'data-lang-switch', languages = [], navLang = '' } = {}) {
  const cookies = [];
  const elements = languages.map(lang => ({
    handlers: {},
    getAttribute: name => (name === attribute ? lang : null),
    addEventListener(type, fn) { this.handlers[type] = fn; },
  }));
  const location = { pathname, href: pathname, replaced: null, replace(url) { this.replaced = url; } };
  const document = {
    get cookie() { return cookie; },
    set cookie(value) { cookies.push(value); },
    querySelectorAll: selector => (selector === `[${attribute}]` ? elements : []),
  };
  const context = { window: { location }, document, navigator: { language: navLang }, Date };
  return { context, cookies, location, click(i) {
    let prevented = false;
    elements[i].handlers.click({ preventDefault: () => { prevented = true; } });
    return prevented;
  } };
}

const run = (script, b) => vm.runInNewContext(script, b.context);

describe('switchScript', () => {
  it('is the music portfolio\'s script with its defaults', () => {
    assert.equal(switchScript(['en', 'ro']), PORTFOLIO_SWITCH);
  });

  it('on a click, stores the language for a year and goes to the same page in it', () => {
    const b = browser({ pathname: '/site/en/portfolio/x.html', languages: ['en', 'ro'] });
    run(switchScript(['en', 'ro']), b);
    assert.equal(b.click(1), true);
    assert.match(b.cookies[0], /^lang=ro;expires=.*;path=\/$/);
    const days = (Date.parse(b.cookies[0].match(/expires=([^;]+)/)[1]) - Date.now()) / 864e5;
    assert.ok(days > 364 && days <= 365, String(days));
    assert.equal(b.location.href, '/site/ro/portfolio/x.html');
  });

  it('on a page with no language in its path, only stores the language', () => {
    const b = browser({ pathname: '/index.html', languages: ['en', 'ro'] });
    run(switchScript(['en', 'ro']), b);
    b.click(1);
    assert.equal(b.cookies.length, 1);
    assert.equal(b.location.href, '/index.html');
  });

  it('takes another cookie, lifetime and attribute', () => {
    const b = browser({ pathname: '/fr/a.html', attribute: 'data-locale', languages: ['fr', 'de'] });
    run(switchScript(['fr', 'de'], { cookie: 'locale', days: 30, attribute: 'data-locale' }), b);
    b.click(1);
    assert.match(b.cookies[0], /^locale=de;/);
    const days = (Date.parse(b.cookies[0].match(/expires=([^;]+)/)[1]) - Date.now()) / 864e5;
    assert.ok(days > 29 && days <= 30, String(days));
    assert.equal(b.location.href, '/de/a.html');
  });

  it('refuses names that are not plain words', () => {
    assert.throws(() => switchScript(['en'], { cookie: "x';alert(1);'" }), /cookie/);
    assert.throws(() => switchScript(['en'], { attribute: 'a]b' }), /attribute/);
  });
});

describe('arrivalScript', () => {
  const go = (opts, script = arrivalScript(['en', 'ro'], 'en')) => {
    const b = browser(opts);
    run(script, b);
    return b.location.replaced;
  };

  it('goes to the stored language\'s home page, relative to the root page', () => {
    assert.equal(go({ cookie: 'x=1; lang=ro' }), 'ro/home.html');
  });

  it('else to the browser\'s language, exact or by prefix', () => {
    assert.equal(go({ navLang: 'ro' }), 'ro/home.html');
    assert.equal(go({ navLang: 'ro-RO' }), 'ro/home.html');
    assert.equal(go({ cookie: 'lang=de', navLang: 'RO-ro' }), 'ro/home.html');
  });

  it('else to the default language', () => {
    assert.equal(go({ navLang: 'de-DE' }), 'en/home.html');
    assert.equal(go({}, arrivalScript(['en', 'ro'], 'ro')), 'ro/home.html');
  });

  it('takes another cookie and home page', () => {
    assert.equal(go({ cookie: 'locale=ro' }, arrivalScript(['en', 'ro'], 'en', { cookie: 'locale', home: 'index.html' })),
      'ro/index.html');
  });

  it('refuses a cookie name that is not a plain word, and a default it does not list', () => {
    assert.throws(() => arrivalScript(['en'], 'en', { cookie: 'a b' }), /cookie/);
    assert.throws(() => arrivalScript(['en'], 'ro'), /ro/);
  });
});
