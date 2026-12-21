import { unwrap, unwrapList, unwrapVoid } from './unwrap';

describe('unwrap', () => {
  it('returns data', () => {
    expect(unwrap({ data: 42, error: null })).toBe(42);
    expect(unwrapList({ data: [1], error: null })).toEqual([1]);
    expect(unwrapList({ data: null, error: null })).toEqual([]);
    expect(unwrapVoid({ error: null })).toBeUndefined();
  });

  it('throws the error', () => {
    const err = new Error('boom');
    expect(() => unwrap({ data: null, error: err })).toThrow(err);
    expect(() => unwrapList({ data: null, error: err })).toThrow(err);
    expect(() => unwrapVoid({ error: err })).toThrow(err);
  });
});
