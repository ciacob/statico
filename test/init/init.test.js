'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { initSite } = require('../../src/init/init');
const { build } = require('../../src/cli/build');
const { toolsFor } = require('../../src/builtins');

function tmpSite() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-init-')), 'site');
}

test('the scaffolded utils resolver is a function of tools, and reads JSON (it requires fs itself)', async () => {
  const site = await initSite(tmpSite());
  const { utils } = require(path.join(site, '_resolvers', 'utils.js'))(toolsFor(site));
  const commons = utils.readJson(path.join(site, 'contents', 'commons.json'));
  assert.equal(commons.site.name, 'My Site');
});

test('the scaffolded utils resolver leaves the language switch to statico\'s tools.i18n', async () => {
  const site = await initSite(tmpSite());
  const source = fs.readFileSync(path.join(site, '_resolvers', 'utils.js'), 'utf8');
  assert.doesNotMatch(source, /getLanguageSwitcherScript|getCookieScript/);
  assert.match(source, /tools\.i18n\.switchScript/);
});

test('a scaffolded site builds', async () => {
  const site = await initSite(tmpSite());
  await build(site, { logger: () => {} });
  assert.match(fs.readFileSync(path.join(site, '_out', 'index.html'), 'utf8'), /<title>My Site<\/title>/);
});

test('init refuses a folder that exists', async () => {
  const site = await initSite(tmpSite());
  await assert.rejects(initSite(site), /already exists/);
});
