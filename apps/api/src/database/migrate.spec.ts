import { explainMigrationError } from './migrate';

const url = 'postgresql://ada:hunter2@localhost:5432/relatrix';
const explain = (error: unknown) => explainMigrationError(error, url);

describe('explainMigrationError', () => {
  it.each([
    ['28P01', 'refused the password for user "ada"'],
    ['3D000', 'no database "relatrix"'],
    ['ECONNREFUSED', 'pnpm services:up'],
  ])('%s says what to do, without the password', (code, text) => {
    const message = explain(Object.assign(new Error('raw'), { code }));
    expect(message).toContain(text);
    expect(message).not.toContain('hunter2');
  });

  it("shows the database's own error, not the query Drizzle wraps it in", () => {
    const cause = new Error('column "x" already exists');
    expect(explain(Object.assign(new Error('Failed query: ALTER TABLE ...'), { cause }))).toBe(cause.message);
    expect(explain(new Error('boom'))).toBe('boom');
  });
});
