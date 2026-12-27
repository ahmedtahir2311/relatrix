import type { Client } from 'pg';
import { postgresBuilder } from '@relatrix/engine';
import type { Sandbox } from '../../../integrations/sandbox/sandbox.service';

const PAUSE_MS = 5;
/** Each table takes two connections. */
const MOST_TABLES = 6;

/** Other people using the tables: one row read, and one written, over and over. */
export class Traffic {
  private running = true;
  private readonly longest = { read: 0, write: 0 };
  private loops: Array<Promise<void>> = [];

  static async start(sandbox: Sandbox, tables: Array<{ name: string; column: string }>): Promise<Traffic> {
    const traffic = new Traffic();
    for (const { name, column } of tables.slice(0, MOST_TABLES)) {
      const [t, c] = [postgresBuilder.q(name), postgresBuilder.q(column)];
      const read = `SELECT * FROM ${t} LIMIT 1`;
      const write = `UPDATE ${t} SET ${c} = ${c} WHERE ctid = (SELECT ctid FROM ${t} LIMIT 1)`;
      for (const [kind, sql] of [['read', read], ['write', write]] as const) traffic.loops.push(traffic.loop(await sandbox.owner(), kind, sql));
    }
    return traffic;
  }

  private async loop(client: Client, kind: 'read' | 'write', sql: string): Promise<void> {
    while (this.running) {
      const start = Date.now();
      // A renamed or dropped table is no longer there to be used
      await client.query(sql).catch(() => undefined);
      this.longest[kind] = Math.max(this.longest[kind], Date.now() - start);
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  }

  async stop(): Promise<{ longestReadMs: number; longestWriteMs: number }> {
    this.running = false;
    await Promise.all(this.loops);
    return { longestReadMs: this.longest.read, longestWriteMs: this.longest.write };
  }
}
