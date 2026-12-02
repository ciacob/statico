#!/usr/bin/env node
'use strict';

const path = require('path');
const { build } = require('../src/cli/build');
const { createLogger } = require('../src/engine/logger');

// Usage: statico-build [<site-folder>] [--out <dir>] [--log]
const args = process.argv.slice(2);
let siteRoot = '.';
let outDir   = null;
let useLog   = false;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--log') {
    useLog = true;
  } else if (arg === '--out' || arg.startsWith('--out=')) {
    const value = arg === '--out' ? args[++i] : arg.slice('--out='.length);
    if (!value || value.startsWith('--')) {
      console.error('✗ --out needs a folder: statico-build [<site-folder>] [--out <dir>] [--log]');
      process.exit(1);
    }
    outDir = value;   // build() resolves it against this folder
  } else {
    siteRoot = arg;
  }
}
const abs = path.resolve(siteRoot);

let logger     = console.log;
let fileLogger = null;

if (useLog) {
  fileLogger = createLogger(abs, { echo: true });
  logger = fileLogger;
}

build(abs, { logger, outDir })
  .then(async () => {
    if (fileLogger) {
      await fileLogger.close();
      console.log(`  Log written to: ${fileLogger.logPath}`);
    }
  })
  .catch(async e => {
    if (fileLogger) logger(`✗ Build failed: ${e.message}`);
    console.error(`✗ Build failed: ${e.message}`);
    if (e.cause) console.error(`  Caused by: ${e.cause.message}`);
    if (fileLogger) await fileLogger.close().catch(() => {});
    process.exit(1);
  });
