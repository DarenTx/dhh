import { describe, expect, it } from 'vitest';
import { fetchAllRows } from './fetch-all';

describe('fetchAllRows', () => {
  it('pages until a short page and concatenates in order', async () => {
    const all = Array.from({ length: 7 }, (_, i) => i);
    const ranges: Array<[number, number]> = [];
    const rows = await fetchAllRows<number>((from, to) => {
      ranges.push([from, to]);
      return Promise.resolve({ data: all.slice(from, to + 1), error: null });
    }, 3);
    expect(rows).toEqual(all);
    expect(ranges).toEqual([
      [0, 2],
      [3, 5],
      [6, 8],
    ]);
  });

  it('handles an exact multiple of the page size', async () => {
    const rows = await fetchAllRows<number>(
      (from, to) =>
        Promise.resolve({
          data: [0, 1, 2, 3].slice(from, to + 1),
          error: null,
        }),
      2,
    );
    expect(rows).toEqual([0, 1, 2, 3]);
  });

  it('returns [] for empty and null data', async () => {
    await expect(fetchAllRows(() => Promise.resolve({ data: null, error: null }))).resolves.toEqual(
      [],
    );
  });

  it('throws on error, including on a later page', async () => {
    let call = 0;
    await expect(
      fetchAllRows<number>(() => {
        call += 1;
        return Promise.resolve(
          call === 1 ? { data: [1, 2], error: null } : { data: null, error: new Error('boom') },
        );
      }, 2),
    ).rejects.toThrow('boom');
  });
});
