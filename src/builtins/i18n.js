'use strict';

/**
 * i18n.js — localised fields ({ en: 'Fall', ro: 'Toamna' } read in one
 * language: `tools.i18n.t`, {{fn:statico.t(...)}}), and the language switch's
 * two page scripts (`tools.i18n.switchScript`, `tools.i18n.arrivalScript`).
 * From the music portfolio's t(), getLangSwitcherScript() and root page.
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

// Cookie and attribute names go into the scripts as they are: plain words only.
const PLAIN_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;

function plainName(what, value) {
  if (!PLAIN_NAME.test(value)) throw new Error(`The ${what} must be a plain word (letters, digits, - and _), not "${value}"`);
  return value;
}

/**
 * A page script: a click on an element carrying the attribute (its value a
 * language) stores that language in a cookie, and goes to the same page in it,
 * the language being a segment of the page's path ("/en/a.html" to
 * "/ro/a.html"); on a page with no language in its path, it only stores it.
 *
 * @param {string[]} languages
 * @param {object}   [options]  { cookie: 'lang', days: 365, attribute: 'data-lang-switch' }
 * @returns {string}  The script, for a <script> element
 */
function switchScript(languages, options = {}) {
  const cookie    = plainName('cookie name', options.cookie || 'lang');
  const attribute = plainName('attribute', options.attribute || 'data-lang-switch');
  const days      = Number(options.days || 365);
  return `(function(){
  function setCookie(n,v,days){var d=new Date();d.setTime(d.getTime()+days*864e5);document.cookie=n+'='+v+';expires='+d.toUTCString()+';path=/';}
  var supported=${JSON.stringify(languages)};
  var segs=window.location.pathname.split('/');
  var langIdx=-1;
  for(var i=0;i<segs.length;i++){if(supported.indexOf(segs[i])!==-1){langIdx=i;break;}}
  document.querySelectorAll('[${attribute}]').forEach(function(el){
    el.addEventListener('click',function(e){
      e.preventDefault();
      var target=el.getAttribute('${attribute}');
      setCookie('${cookie}',target,${days});
      if(langIdx!==-1){
        var next=segs.slice();next[langIdx]=target;
        window.location.href=next.join('/');
      }
    });
  });
})();`;
}

/**
 * A script for the site's root page: it goes to the home page of the stored
 * language, else of the browser's (exact, or by prefix: "ro-RO" is "ro"),
 * else of the default one; relative to the root page ("ro/home.html").
 *
 * @param {string[]} languages
 * @param {string}   defaultLang  One of languages
 * @param {object}   [options]    { cookie: 'lang', home: 'home.html' }
 * @returns {string}  The script, for a <script> element
 */
function arrivalScript(languages, defaultLang, options = {}) {
  const cookie = plainName('cookie name', options.cookie || 'lang');
  const home   = options.home || 'home.html';
  if (!languages.includes(defaultLang)) {
    throw new Error(`The default language "${defaultLang}" is not one of ${JSON.stringify(languages)}`);
  }
  return `(function () {
  var supported = ${JSON.stringify(languages)};
  var defaultLang = ${JSON.stringify(defaultLang)};

  function getCookie(n) {
    var m = document.cookie.match(new RegExp('(^| )' + n + '=([^;]+)'));
    return m ? decodeURIComponent(m[2]) : null;
  }

  function getBrowserLang() {
    var raw = (navigator.language || navigator.userLanguage || '').toLowerCase();
    for (var i = 0; i < supported.length; i++) {
      if (raw === supported[i]) return supported[i];
    }
    for (var j = 0; j < supported.length; j++) {
      if (raw.indexOf(supported[j]) === 0) return supported[j];
    }
    return null;
  }

  var lang = getCookie('${cookie}');
  if (!lang || supported.indexOf(lang) === -1) {
    lang = getBrowserLang() || defaultLang;
  }

  window.location.replace(lang + '/' + ${JSON.stringify(home)});
})();`;
}

module.exports = { t, switchScript, arrivalScript };
