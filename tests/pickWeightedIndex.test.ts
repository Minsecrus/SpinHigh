import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WheelOption } from '../src/core/types';
import { pickWeightedIndex } from '../src/core/weights';

describe('pickWeightedIndex', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never selects excluded labels when remaining options have zero weight', () => {
    const options: WheelOption[] = [
      { id: 'a', label: 'A', weight: 10, color: '#E53F52' },
      { id: 'b', label: 'B', weight: 0, color: '#4F83E8' },
    ];
    const exclude = new Set(['A']);

    for (const r of [0, 0.5, 0.999999]) {
      vi.spyOn(Math, 'random').mockReturnValue(r);
      expect(pickWeightedIndex(options, exclude)).toBe(1);
    }
  });
});
