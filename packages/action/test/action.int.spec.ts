import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from '@relatrix/cli/database';

// Runs the bundled file as GitHub does: on its own, with no node_modules near it
const base = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:password@localhost:5432/relatrix_test';
const mysql = process.env.TEST_MYSQL_URL;
const at = (url: string, path: string) => Object.assign(new URL(url), { pathname: path }).href;
// A database of its own on each, since the API's and the CLI's suites run at the same time
const servers = [at(base, '/postgres'), ...(mysql ? [mysql] : [])];
const urls = servers.map((s) => at(s, '/relatrix_action'));

const folder = mkdtempSync(join(tmpdir(), 'relatrix-action-'));
copyFileSync(join(__dirname, '../dist/index.js'), join(folder, 'index.js'));
copyFileSync(join(__dirname, 'shop.recipe.json'), join(folder, 'shop.json'));
const act = (env: Record<string, string>) => {
  const { status, stdout } = spawnSync(process.execPath, ['index.js'], { cwd: folder, env: { PATH: process.env.PATH, INPUT_RECIPE: 'shop.json', ...env }, encoding: 'utf8' });
  return { status, stdout };
};

describe('the bundled action', () => {
  beforeAll(async () => {
    for (const server of servers) {
      const db = await connect(new URL(server));
      // One at a time: PostgreSQL makes no database inside a script of several statements
      await db.run('DROP DATABASE IF EXISTS relatrix_action');
      await db.run('CREATE DATABASE relatrix_action');
      await db.close();
    }
  });

  it.each(urls.map((u) => [new URL(u).protocol, u]))('fills %s, twice', (_, url) => {
    for (let i = 0; i < 2; i++) {
      const { status, stdout } = act({ INPUT_URL: url, INPUT_REPLACE: 'true', INPUT_CHECK: 'true' });
      expect(stdout).toMatch(/50 {2}orders/);
      expect(status).toBe(0);
    }
    const again = act({ INPUT_URL: url });
    expect(again.status).toBe(1);
    expect(again.stdout).toContain('::error');
  });
});
