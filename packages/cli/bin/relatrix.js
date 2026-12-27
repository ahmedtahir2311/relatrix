#!/usr/bin/env node
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const main = join(__dirname, '../dist/main.js');
if (!existsSync(main)) {
  console.error('Build it first: pnpm build');
  process.exit(1);
}
require(main)
  .main(process.argv.slice(2))
  .then((code) => process.exit(code));
