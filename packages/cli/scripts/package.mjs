// Makes packages/cli/build: the `relatrix` package as it goes to npm. Our other
// packages, Faker and Zod are inside it, so a recipe gives the same rows
// whatever else is installed. See docs/decisions/0014-npm-package.md.
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const here = join(import.meta.dirname, '..');
const root = join(here, '../..');
const out = join(here, 'build');
const source = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
// The database drivers stay outside: a project often has them already
const drivers = ['pg', 'mysql2'];

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'bin'), { recursive: true });

const { metafile } = await build({
  absWorkingDir: here,
  stdin: { contents: "export { seed } from './src/index'; export { main } from './src/main';", resolveDir: here, loader: 'ts' },
  outfile: join(out, 'dist/relatrix.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: drivers,
  // Jest can't run import() in CommonJS
  supported: { 'dynamic-import': false },
  minifyWhitespace: true,
  minifySyntax: true,
  metafile: true,
  logLevel: 'warning',
});
writeFileSync(join(out, 'dist/index.js'), "'use strict';\nexports.seed = require('./relatrix.js').seed;\n");
writeFileSync(join(out, 'bin/relatrix.js'), `#!/usr/bin/env node
require('../dist/relatrix.js')
  .main(process.argv.slice(2))
  .then((code) => { process.exitCode = code; });
`);
chmodSync(join(out, 'bin/relatrix.js'), 0o755);

const types = join(out, 'types');
execFileSync(process.execPath, [join(here, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.build.json', '--emitDeclarationOnly', '--declarationMap', 'false', '--outDir', types], { cwd: here, stdio: 'inherit' });
copyFileSync(join(types, 'index.d.ts'), join(out, 'dist/index.d.ts'));
rmSync(types, { recursive: true });
if (/^import |import\(/m.test(readFileSync(join(out, 'dist/index.d.ts'), 'utf8'))) {
  throw new Error('The types in src/index.ts need another file, which the package does not have.');
}

writeFileSync(join(out, 'THIRD-PARTY-LICENSES.txt'), licences(Object.keys(metafile.inputs)));
copyFileSync(join(here, 'npm/README.md'), join(out, 'README.md'));
for (const file of ['LICENSE', 'NOTICE']) copyFileSync(join(root, file), join(out, file));
writeFileSync(join(out, 'package.json'), `${JSON.stringify({
  name: 'relatrix',
  version: source.version,
  description: 'Fills a PostgreSQL or MySQL database with the same realistic test data on every computer, from one recipe file.',
  keywords: ['seed', 'test-data', 'fake-data', 'fixtures', 'postgresql', 'mysql', 'database', 'cli'],
  license: source.license,
  repository: source.repository,
  homepage: 'https://github.com/ahmedtahir2311/relatrix#readme',
  bugs: 'https://github.com/ahmedtahir2311/relatrix/issues',
  engines: { node: '>=22' },
  main: './dist/index.js',
  types: './dist/index.d.ts',
  exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' }, './package.json': './package.json' },
  bin: { relatrix: 'bin/relatrix.js' },
  files: ['bin', 'dist', 'NOTICE', 'THIRD-PARTY-LICENSES.txt'],
  dependencies: Object.fromEntries(drivers.map((name) => [name, source.dependencies[name]])),
}, null, 2)}\n`);
// The file to install in a project without npm's registry
execFileSync('npm', ['pack', '--silent'], { cwd: out, shell: process.platform === 'win32' });
console.log(`relatrix ${source.version} is in packages/cli/build`);

/** The licence of every package that was bundled, which each of them asks for. */
function licences(files) {
  const folders = new Set();
  for (const file of files) {
    if (!file.includes('node_modules')) continue;
    let folder = dirname(join(here, file));
    while (!existsSync(join(folder, 'package.json')) || !JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).name) folder = dirname(folder);
    folders.add(folder);
  }
  return [...folders].sort().map((folder) => {
    const { name, version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    return `${name} ${version}\n\n${readFileSync(join(folder, 'LICENSE'), 'utf8').trim()}\n`;
  }).join(`\n${'-'.repeat(72)}\n\n`);
}
