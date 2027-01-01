import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from '../src/database';

// The package as people get it from npm: packed, and installed in an empty
// project. In databases of its own, like cli.int.spec.ts.
const base = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:password@localhost:5432/relatrix_test';
const mysql = process.env.TEST_MYSQL_URL;
const at = (url: string, path: string) => Object.assign(new URL(url), { pathname: path }).href;
const servers = [at(base, '/postgres'), ...(mysql ? [mysql] : [])];
const urls = servers.map((s) => at(s, '/relatrix_package'));

const build = join(__dirname, '../build');
const project = mkdtempSync(join(tmpdir(), 'relatrix-package-'));
// npm is a script on Windows, which needs the shell
const shell = process.platform === 'win32';
const run = (command: string, ...args: string[]) => {
  const { status, stdout, stderr } = spawnSync(command, args, { cwd: project, encoding: 'utf8', shell });
  return { status, text: stdout + stderr };
};

describe('the relatrix package in an empty project', () => {
  beforeAll(async () => {
    for (const server of servers) {
      const db = await connect(new URL(server));
      await db.run('DROP DATABASE IF EXISTS relatrix_package');
      await db.run('CREATE DATABASE relatrix_package');
      await db.close();
    }
    writeFileSync(join(project, 'package.json'), '{ "name": "shop", "private": true }');
    copyFileSync(join(__dirname, '../../action/test/shop.recipe.json'), join(project, 'shop.json'));
    const packed = readdirSync(build).find((f) => f.endsWith('.tgz'))!;
    const { status, text } = run('npm', 'install', '--no-audit', '--no-fund', '--prefer-offline', join(build, packed));
    expect([status, text]).toEqual([0, text]);
  }, 300_000);

  it('brings only the database drivers, and the licences of what is inside it', () => {
    const folder = join(project, 'node_modules/relatrix');
    expect(Object.keys(require(join(folder, 'package.json')).dependencies)).toEqual(['pg', 'mysql2']);
    expect(readdirSync(folder).sort()).toEqual(['LICENSE', 'NOTICE', 'README.md', 'THIRD-PARTY-LICENSES.txt', 'bin', 'dist', 'package.json']);
    for (const ours of ['@relatrix', '@faker-js', 'zod']) expect(readdirSync(join(project, 'node_modules'))).not.toContain(ours);
  });

  it.each(urls.map((u) => [new URL(u).protocol, u]))('fills %s from the command and from a test', (_, url) => {
    const filled = run('npx', 'relatrix', 'seed', 'shop.json', '--url', url);
    expect(filled.text).toMatch(/50 {2}orders/);
    expect(filled.status).toBe(0);
    expect(run('npx', 'relatrix', 'check', 'shop.json', '--url', url)).toMatchObject({ status: 0, text: expect.stringContaining('ok ') });
    expect(run('npx', 'relatrix', 'seed', 'shop.json', '--url', url)).toMatchObject({ status: 1, text: expect.stringContaining('No rows were added') });

    const use = `seed('shop.json', { url: process.argv[2], replace: true }).then((rows) => console.log(rows.orders.length, rows.customers[0].email));`;
    writeFileSync(join(project, 'use.mjs'), `import { seed } from 'relatrix';\n${use}`);
    writeFileSync(join(project, 'use.cjs'), `const { seed } = require('relatrix');\n${use}`);
    const [first, second] = ['use.mjs', 'use.cjs'].map((file) => run(process.execPath, file, url));
    expect(first).toEqual({ status: 0, text: expect.stringMatching(/^50 \S+@\S+\n$/) });
    expect(second).toEqual(first);
  }, 60_000);
});
