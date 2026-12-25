import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { Paginated } from '../paginated';
import { toIso, toIsoOrNull } from '../utils/dates';
import { TransformInterceptor } from './transform.interceptor';

const intercept = (handler: CallHandler) =>
  lastValueFrom(new TransformInterceptor().intercept({} as ExecutionContext, handler));
const wrap = (result: unknown) => intercept({ handle: () => of(result) });

describe('TransformInterceptor', () => {
  it('wraps a result in the success envelope', async () => {
    await expect(wrap({ id: 1 })).resolves.toEqual({ success: true, message: 'ok', data: { id: 1 } });
  });

  it('puts pagination meta next to the data', async () => {
    const meta = { total: 9, offset: 0, limit: 1 };
    await expect(wrap(new Paginated([1], meta))).resolves.toEqual({ success: true, message: 'ok', data: [1], meta });
  });

  it.each([undefined, null])('sends null when a handler returns %p', async (value) => {
    await expect(wrap(value)).resolves.toMatchObject({ success: true, data: null });
  });

  it.each([0, false, ''])('keeps the falsy value %p', async (value) => {
    await expect(wrap(value)).resolves.toMatchObject({ data: value });
  });

  it('leaves errors to the exception filter', async () => {
    const err = new Error('boom');
    await expect(intercept({ handle: () => throwError(() => err) })).rejects.toBe(err);
  });
});

describe('Paginated', () => {
  it('maps items into a new page and keeps the meta', () => {
    const page = new Paginated([1, 2], { total: 5, offset: 2, limit: 2 });
    const mapped = page.map((n) => `#${n}`);
    expect(mapped).toBeInstanceOf(Paginated);
    expect(mapped).toEqual({ data: ['#1', '#2'], meta: page.meta });
    expect(page.data).toEqual([1, 2]);
  });
});

describe('dates', () => {
  it('renders ISO 8601, or null for a missing date', () => {
    const date = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));
    expect(toIso(date)).toBe('2026-01-02T03:04:05.000Z');
    expect(toIsoOrNull(date)).toBe('2026-01-02T03:04:05.000Z');
    expect(toIsoOrNull(null)).toBeNull();
  });
});
