import { describe, expect, it } from 'vitest';
import { paginate } from './DocumentPage';

describe('paginate', () => {
  it('fills pages greedily by block height', () => {
    expect(paginate([40, 40, 40, 40], [false, false, false, false], 100)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
  it('puts a block taller than a page on its own page', () => {
    expect(paginate([30, 250, 30], [false, false, false], 100)).toEqual([[0], [1], [2]]);
  });
  it('honours page breaks before a paragraph', () => {
    expect(paginate([10, 10, 10], [false, true, false], 100)).toEqual([[0], [1, 2]]);
  });
  it('ignores a page break on the first block of a page', () => {
    expect(paginate([10, 10], [true, false], 100)).toEqual([[0, 1]]);
  });
});
