'use strict';

/**
 * interceptor-chain.test.js
 *
 * Several interceptors on one step compose: each sees the value so far in its
 * step's usual key, the other args unchanged, and the untouched args under
 * `original`.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fsp  = require('fs/promises');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const { runStepInterceptors } = require('../../src/engine/interceptors');
const { build } = require('../../src/cli/build');

/** A registry of interceptors on one step type, run in the order given. */
function registryOf(stepType, ...transforms) {
  const registry = new Map();
  transforms.forEach((transformFn, i) => {
    registry.set(`site.t${i}`, { definition: { name: `site.t${i}`, stepType }, transformFn, dir: '' });
  });
  return registry;
}

describe('interceptors on one step compose', () => {
  it('resolve: the second sees the first one\'s value', () => {
    const seen = [];
    const registry = registryOf('resolve',
      (args, out) => { out.response = args.value + ' A'; },
      (args, out) => { seen.push(args.template); out.response = args.value + ' B'; });
    const r = runStepInterceptors(registry, 'resolve', { template: 't.html', value: 'v' });
    assert.deepEqual(r, { skip: false, value: 'v A B' });
    assert.deepEqual(seen, ['t.html']);
  });

  it('resolve: an object value is passed on as the value, not as the args', () => {
    let seen;
    const registry = registryOf('resolve',
      (args, out) => { out.response = { page: args.value }; },
      (args, out) => { seen = args; out.response = true; });
    const r = runStepInterceptors(registry, 'resolve', { template: 't.html', value: 'v' });
    assert.deepEqual(seen.value, { page: 'v' });
    assert.equal(seen.template, 't.html');
    assert.deepEqual(r.value, { page: 'v' });
  });

  it('copy: a redirected source reaches the next one, the target unchanged', () => {
    let seen;
    const registry = registryOf('copy',
      (args, out) => { out.response = '/alt/source.txt'; },
      (args, out) => { seen = args; out.response = true; });
    const r = runStepInterceptors(registry, 'copy', { 'source-path': '/src.txt', 'target-path': '/out/src.txt' });
    assert.equal(seen['source-path'], '/alt/source.txt');
    assert.equal(seen['target-path'], '/out/src.txt');
    assert.equal(r.value, '/alt/source.txt');
  });

  it('output: content passes through each in turn', () => {
    const registry = registryOf('output',
      (args, out) => { out.response = args.content.toUpperCase(); },
      (args, out) => { out.response = `<${args.content}>`; });
    const r = runStepInterceptors(registry, 'output', { content: 'x', 'file-path': '/out/x.html' });
    assert.equal(r.value, '<X>');
  });

  it('the untouched args stay reachable under `original`, frozen', () => {
    let seen;
    const registry = registryOf('resolve',
      (args, out) => { out.response = 'changed'; },
      (args, out) => { seen = args.original; out.response = true; });
    runStepInterceptors(registry, 'resolve', { template: 't.html', value: 'v' });
    assert.deepEqual({ ...seen }, { template: 't.html', value: 'v' });
    assert.ok(Object.isFrozen(seen));
  });

  it('a skip by a later one skips the step', () => {
    const registry = registryOf('output',
      (args, out) => { out.response = 'y'; },
      (args, out) => { out.response = false; });
    assert.deepEqual(runStepInterceptors(registry, 'output', { content: 'x', 'file-path': '/f' }),
      { skip: true, value: null });
  });

  it('none changing anything gives no value', () => {
    const registry = registryOf('output', (args, out) => { out.response = true; });
    assert.deepEqual(runStepInterceptors(registry, 'output', { content: 'x', 'file-path': '/f' }),
      { skip: false, value: null });
  });

  it('a whole build: two output interceptors both reach the written page', async () => {
    const site = await fsp.mkdtemp(path.join(os.tmpdir(), 'statico-chain-'));
    for (const d of ['_templates', 'contents', '_interceptors/a', '_interceptors/b']) {
      await fsp.mkdir(path.join(site, d), { recursive: true });
    }
    await fsp.writeFile(path.join(site, 'contents', 'commons.json'), '{}');
    await fsp.writeFile(path.join(site, '_templates', 'p.html'), 'page');
    await fsp.writeFile(path.join(site, 'build.json'), JSON.stringify({ buildSteps: [
      { type: 'resolve', template: 'p.html', target: 'p' },
      { type: 'output', source: 'p', target: 'p.html' },
    ]}));
    const interceptor = (name, suffix) => Promise.all([
      fsp.writeFile(path.join(site, '_interceptors', name, 'interceptor.json'),
        JSON.stringify({ name: `site.${name}`, stepType: 'output' })),
      fsp.writeFile(path.join(site, '_interceptors', name, 'transformation.js'),
        `exports.transform = (args, out) => { out.response = args.content + '${suffix}'; };`),
    ]);
    await interceptor('a', '+a');
    await interceptor('b', '+b');
    await fsp.writeFile(path.join(site, '_interceptors', 'config.json'),
      JSON.stringify({ stepInterceptors: { order: { output: ['site.a', 'site.b'] } } }));
    await build(site, { logger: () => {} });
    assert.equal(fs.readFileSync(path.join(site, '_out', 'p.html'), 'utf8'), 'page+a+b');
  });
});
