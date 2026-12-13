import { describe, it, expect } from 'vitest';
import { isValidSnake } from '../SnakeEngine';
import { beamSearch, exhaustiveSearch } from '../SnakeSearch';
import type { ShapeMetrics } from '../SnakeSearch';

const edge = 0.1;
const straight = (m: ShapeMetrics) => -m.extent[0];
const volume = (m: ShapeMetrics) => m.extent[0] * m.extent[1] * m.extent[2];

describe('SnakeSearch', () => {
  it('finds the straight run', () => {
    const r = beamSearch({ edge, pieceCount: 6, score: straight });
    expect(r).not.toBeNull();
    expect(r!.joints).toEqual([0, 0, 0, 0, 0]);
  });

  it('returns collision-free sequences', () => {
    const r = beamSearch({ edge, pieceCount: 10, score: volume, beamWidth: 16 });
    expect(r).not.toBeNull();
    expect(r!.joints.length).toBe(9);
    expect(isValidSnake({ edge, joints: r!.joints })).toBe(true);
  });

  it('is deterministic', () => {
    const o = { edge, pieceCount: 10, score: volume, beamWidth: 16 };
    expect(beamSearch(o)).toEqual(beamSearch(o));
  });

  it('honors fixed joints', () => {
    const r = beamSearch({ edge, pieceCount: 6, score: straight, fixed: { 2: 3, 0: 1 } });
    expect(r).not.toBeNull();
    expect(r!.joints[0]).toBe(1);
    expect(r!.joints[2]).toBe(3);
  });

  it('exhaustive search returns a valid sequence', () => {
    const r = exhaustiveSearch({ edge, pieceCount: 4, score: volume });
    expect(r).not.toBeNull();
    expect(r!.joints.length).toBe(3);
    expect(isValidSnake({ edge, joints: r!.joints })).toBe(true);
  });
});
