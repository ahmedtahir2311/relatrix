import { fromMysql, fromPostgres, literalDefault, sameDefault } from './default-value';

describe('defaults read from a database', () => {
  it.each([
    [null, true, null],
    ["'abc'::character varying", true, 'abc'],
    ["'in progress'::text", true, "'in progress'"],
    ["'it''s'::text", true, "'it''s'"],
    ["''::text", true, "''"],
    ["'0'::text", true, "'0'"],
    ["'-1'::integer", false, '-1'],
    ["'2024-01-01 00:00:00'::timestamp without time zone", false, "'2024-01-01 00:00:00'"],
    ["'{}'::jsonb", true, "'{}'"],
    ["'ok'::public.mood", true, 'ok'],
    ['NULL::character varying', true, null],
    ['0', false, '0'],
    ['true', false, 'true'],
    ['now()', false, 'now()'],
    ["(now() + '1 day'::interval)", false, "(now() + '1 day'::interval)"],
  ])('PostgreSQL %s', (stored, isText, expected) => {
    expect(fromPostgres(stored, isText)).toBe(expected);
  });

  it.each([
    [null, false, true, null],
    ['NULL', false, true, null],
    ['abc', false, true, 'abc'],
    ['in use', false, true, "'in use'"],
    ["it's", false, true, "'it''s'"],
    ['0', false, false, '0'],
    ['CURRENT_TIMESTAMP(3)', true, false, 'now()'],
    ['uuid()', true, true, 'uuid()'],
    ["_utf8mb4\\'a b\\'", true, true, "'a b'"],
  ])('MySQL %s', (stored, isExpression, isText, expected) => {
    expect(fromMysql(stored, isExpression, isText)).toBe(expected);
  });

  it('keeps text that looks like something else in quotes', () => {
    for (const text of ['true', '12', 'a b', 'f()', '']) expect(literalDefault(text, true)).toBe(`'${text}'`);
    expect(literalDefault('draft', true)).toBe('draft');
  });

  it('compares what defaults mean, not how they are written', () => {
    const same: Array<[string | null, string | null]> = [
      [null, null], [null, ''], ["'a'", 'a'], ['0', '0.00'], ['true', '1'], ['NOW()', 'CURRENT_TIMESTAMP'], ['gen_random_uuid()', '(uuid())'],
      ['(a + b)', 'A + B'], ["'5'", '5'], ['null', null],
    ];
    for (const [a, b] of same) expect([a, b, sameDefault(a, b)]).toEqual([a, b, true]);
    expect(sameDefault('a', 'b')).toBe(false);
    expect(sameDefault('now()', null)).toBe(false);
    expect(sameDefault('now()', "now() + '1 day'")).toBe(false);
    // Databases rewrite expressions, so these may be equal
    expect(sameDefault('lower(x)', "concat('a', 'b')")).toBe('unknown');
  });
});
