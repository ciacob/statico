'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { initSite } = require('../../src/init/init');

function tmpSite() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'statico-init-')), 'site');
}

test('the scaffolded utils resolver reads JSON (it requires fs itself)', async () => {
  const site = await initSite(tmpSite());
  const { utils } = require(path.join(site, '_resolvers', 'utils.js'));
  const commons = utils.readJson(path.join(site, 'contents', 'commons.json'));
  assert.equal(commons.site.name, 'My Site');
});

test('init refuses a folder that exists', async () => {
  const site = await initSite(tmpSite());
  await assert.rejects(initSite(site), /already exists/);
});
