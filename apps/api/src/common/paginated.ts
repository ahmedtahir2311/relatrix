import type { PaginationMeta } from '@relatrix/contracts';

/**
 * Wrap paginated results so TransformInterceptor can spread `meta`
 * at the top level: { success, message, data: T[], meta: {...} }
 */
export class Paginated<T> {
  constructor(
    public readonly data: T[],
    public readonly meta: PaginationMeta,
  ) {}

  /** Map each item, typically through a presenter, keeping `meta`. */
  map<U>(fn: (item: T) => U): Paginated<U> {
    return new Paginated(this.data.map(fn), this.meta);
  }
}
