import { describe, expect, it } from 'vitest';
import { clampPage } from './admin-pagination';

describe('clampPage', () => {
  it('returns a page inside the range unchanged', () => {
    expect(clampPage('4', 10)).toBe(4);
  });

  it('clamps past the last page to the last page', () => {
    expect(clampPage('99', 10)).toBe(10);
  });

  it('clamps zero and negatives to page 1', () => {
    expect(clampPage('0', 10)).toBe(1);
    expect(clampPage('-3', 10)).toBe(1);
  });

  it('returns null for an empty or non-numeric entry', () => {
    expect(clampPage('', 10)).toBeNull();
    expect(clampPage('abc', 10)).toBeNull();
  });
});
