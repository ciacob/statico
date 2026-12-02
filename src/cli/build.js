'use strict';

/**
 * build.js  (src/cli/build.js)
 *
 * Wires together all engine modules to execute a full site build.
 * Called by bin/build.js; also importable for programmatic use.
 */

const fsp = require('fs/promises');
const fs  = require('fs');
const path = require('path');

const { loadRegistry }  = require('../engine/registry');
const { createCtx }     = require('../engine/context');
const { loadBuildDef, runPipeline } = require('../engine/pipeline');
const { loadInterceptors }  = require('../engine/interceptors');
const { toolsFor, withBuiltins } = require('../builtins');

/**
 * Run a full build for the given site root.
 *
 * @param {string}   siteRoot   Absolute path to the site folder
 * @param {object}   options    { logger?, clearOut?, outDir? }
 *                              outDir: the output folder (absolute, or relative
 *                              to the current folder); <siteRoot>/_out by default.
 *                              Refused if it is the site folder or holds it.
 */
async function build(siteRoot, options = {}) {
  const log = options.logger || console.log;
  const abs = path.resolve(siteRoot);

  const outDir = options.outDir ? path.resolve(options.outDir) : path.join(abs, '_out');
  const fromOut = path.relative(outDir, abs);
  const outside = fromOut === '..' || fromOut.startsWith('..' + path.sep) || path.isAbsolute(fromOut);
  if (!outside) {
    throw new Error(`The output folder holds the site, and would be cleared: ${outDir}`);
  }

  log(`[statico] Building site at: ${abs}`);

  // Change into the site folder for the duration of the build so that
  // resolver functions using relative paths always work regardless of
  // where the statico-build command was invoked from.
  const originalCwd = process.cwd();
  process.chdir(abs);

  try {
    // 1. Load resolver registry
    const resolversDir = path.join(abs, '_resolvers');
    const builtins = toolsFor(abs, log);
    const registry = withBuiltins(loadRegistry(resolversDir, { ...builtins, log }), abs, log);
    log(`[statico] Loaded ${Object.keys(registry).length} resolver namespace(s)`);

    // 2. Load interceptors
    const interceptors = loadInterceptors(abs);
    log(`[statico] Loaded ${interceptors.size} interceptor(s)`);

    // 3. Seed ctx from commons.json
    const ctx = createCtx(abs);
    log(`[statico] Context seeded`);

    // 4. Load build definition
    const buildDef = loadBuildDef(abs);
    log(`[statico] Build definition loaded (${buildDef.buildSteps.length} step(s))`);

    // 5. Optionally clear the output folder
    if (options.clearOut !== false) {
      if (fs.existsSync(outDir)) {
        await fsp.rm(outDir, { recursive: true, force: true });
        log(`[statico] Cleared ${outDir}`);
      }
      await fsp.mkdir(outDir, { recursive: true });
    }

    // 6. Run pipeline
    await runPipeline(buildDef, ctx, registry, abs, { logger: log, interceptors, outDir, builtins });

    log(`[statico] Build complete → ${outDir}`);

  } finally {
    // Always restore the original working directory.
    process.chdir(originalCwd);
  }
}

module.exports = { build };
