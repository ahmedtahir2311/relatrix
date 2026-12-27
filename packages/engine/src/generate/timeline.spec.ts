import { buildTemplate, type LiveRhythm } from '@relatrix/contracts';
import type { Design } from '../types';
import { paceOf, timeline, type TimelineOptions } from './timeline';

const START = new Date('2026-06-01T00:00:00Z');
const END = new Date('2026-06-29T00:00:00Z');
let n = 0;
const design = buildTemplate('shop', () => `id${n++}`) as unknown as Design;
const id = (name: string) => design.tables.find((t) => t.name === name)!.id;
const tell = (extra: Partial<TimelineOptions> = {}, dialect: 'postgresql' | 'mysql' = 'postgresql') =>
  timeline(design, {
    seed: 9, start: START, end: END, rhythm: 'steady', tag: 'rx', offsets: { [id('orders')]: 1000 },
    rows: Object.fromEntries(design.tables.map((t) => [t.id, t.name === 'products' ? 10 : 200])), ...extra,
  }, dialect);

describe('timeline', () => {
  const events = tell();

  it('keeps to its time, in order', () => {
    const times = events.map((e) => e.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBeGreaterThanOrEqual(START.getTime());
    expect(times.at(-1)).toBeLessThanOrEqual(END.getTime());
  });

  it('adds a row before anything that points at it, and before it changes', () => {
    const seen = new Set<string>();
    for (const e of events) {
      const name = /"(\w+)"/.exec(e.sql)![1];
      if (e.kind === 'insert') {
        const key = /VALUES \((\d+)/.exec(e.sql)![1];
        if (name === 'order_items' || name === 'payments') expect(seen).toContain(`orders ${/VALUES \(\d+, (\d+)/.exec(e.sql)![1]}`);
        seen.add(`${name} ${key}`);
      } else expect(seen).toContain(`${name} ${/WHERE "id" = (\d+)/.exec(e.sql)![1]}`);
    }
  });

  it('ships and delivers orders as their dates come by', () => {
    const inserts = events.filter((e) => e.text.startsWith('New orders'));
    expect(inserts).toHaveLength(200);
    expect(inserts.every((e) => /'paid'/.test(e.sql) && /NULL, NULL\);$/.test(e.sql))).toBe(true);
    const updates = events.filter((e) => e.kind === 'update');
    expect(updates.length).toBeGreaterThan(200);
    expect(updates.every((e) => /SET "(shipped|delivered)_at" = '2026-06-[^']+', "status" = '(shipped|delivered|returned)'/.test(e.sql))).toBe(true);
  });

  it('keeps clear of the rows that are there', () => {
    const order = events.find((e) => e.text === 'New orders 1001')!;
    expect(order.undo).toBe('DELETE FROM "orders" WHERE "id" = 1001;');
    expect(events.find((e) => e.text.startsWith('New customers'))!.sql).toMatch(/\+rx@/);
  });

  it('is the same for the same seed', () => {
    expect(tell()).toEqual(events);
    expect(tell({ seed: 10 })).not.toEqual(events);
    expect(tell({}, 'mysql')[0].sql).toContain('`');
  });

  it.each<[LiveRhythm, (at: Date) => boolean, number, number]>([
    ['business', (d) => d.getUTCHours() < 7, 0, 0.1],
    ['steady', (d) => d.getUTCHours() < 7, 0.2, 0.4],
    ['sale', (d) => Math.abs(d.getTime() - (START.getTime() + END.getTime()) / 2) < (END.getTime() - START.getTime()) / 20, 0.35, 0.8],
  ])('%s has its own rhythm', (rhythm, isIn, least, most) => {
    const orders = tell({ rhythm }).filter((e) => e.text.startsWith('New customers')).map((e) => new Date(e.at));
    const share = orders.filter(isIn).length / orders.length;
    expect(share).toBeGreaterThanOrEqual(least);
    expect(share).toBeLessThanOrEqual(most);
  });

  it('is busiest on Fridays', () => {
    const pace = paceOf('business', 0, 1);
    const noon = (day: string) => pace(Date.parse(`${day}T12:00:00Z`));
    expect(noon('2026-06-05')).toBeGreaterThan(noon('2026-06-04'));
    expect(noon('2026-06-05')).toBeGreaterThan(noon('2026-06-06'));
  });
});
