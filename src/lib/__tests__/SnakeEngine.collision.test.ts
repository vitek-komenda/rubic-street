import { describe, it, expect } from 'vitest';
import {
  buildSnake,
  findCollisions,
  prismsOverlap,
  isValidSnake,
  tryTurnJoint,
  type SnakeSpec,
  type JointTurn,
  type Vec3,
} from '../SnakeEngine';

const A = 0.45;
const TOL = 1e-6 * A;

const straight = (pieces: number): SnakeSpec => ({
  edge: A,
  joints: new Array<JointTurn>(pieces - 1).fill(0),
});

const shift = (v: Vec3[], dx: number, dy = 0, dz = 0): Vec3[] =>
  v.map((p) => [p[0] + dx, p[1] + dy, p[2] + dz] as Vec3);

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === 'object') {
    Object.freeze(o);
    for (const k of Object.values(o as object)) deepFreeze(k);
  }
  return o;
};

describe('prismsOverlap', () => {
  const pieces = buildSnake(straight(6));
  const p0 = pieces[0].vertices;

  it('a piece overlaps itself', () => {
    expect(prismsOverlap(p0, p0, TOL)).toBe(true);
  });

  it('far-away copy does not overlap', () => {
    expect(prismsOverlap(p0, shift(p0, 50 * A), TOL)).toBe(false);
  });

  it('adjacent pieces sharing a square face do not overlap', () => {
    expect(prismsOverlap(p0, pieces[1].vertices, TOL)).toBe(false);
    expect(prismsOverlap(pieces[1].vertices, p0, TOL)).toBe(false);
  });

  it('slightly translated copy overlaps', () => {
    expect(prismsOverlap(p0, shift(p0, 0.1 * A), TOL)).toBe(true);
  });

  it('copy translated by the full x-extent only touches', () => {
    expect(prismsOverlap(p0, shift(p0, A * Math.SQRT2), TOL)).toBe(false);
  });
});

describe('straight chains', () => {
  it.each([24, 30])('%i-piece straight chain has no collisions', (n) => {
    const spec = straight(n);
    expect(findCollisions(buildSnake(spec))).toEqual([]);
    expect(isValidSnake(spec)).toBe(true);
  });
});

describe('known folds', () => {
  it('colliding fold is detected', () => {
    const spec: SnakeSpec = { edge: 1, joints: [1, 2, 2, 0, 0] };
    expect(findCollisions(buildSnake(spec)).length).toBeGreaterThan(0);
    expect(isValidSnake(spec)).toBe(false);
  });

  it('valid fold is accepted', () => {
    expect(isValidSnake({ edge: 1, joints: [0, 2, 2, 0, 0] })).toBe(true);
  });
});

describe('tryTurnJoint', () => {
  it('rejects a colliding turn without mutating input', () => {
    const input = deepFreeze<SnakeSpec>({ edge: 1, joints: [0, 2, 2, 0, 0] });
    const snapshot = JSON.parse(JSON.stringify(input));
    const res = tryTurnJoint(input, 0, 1);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.collisions.length).toBeGreaterThan(0);
    expect(res.spec).toEqual(snapshot);
    expect(res.spec.joints).not.toBe(input.joints);
    expect(input).toEqual(snapshot);
  });

  it('accepts a valid turn and returns a new joints array', () => {
    const spec = straight(24);
    const res = tryTurnJoint(spec, 11, 2);
    expect(res.ok).toBe(true);
    expect(res.spec.joints).not.toBe(spec.joints);
    expect(res.spec.joints[11]).toBe(2);
    expect(spec.joints[11]).toBe(0);
  });

  it('normalizes negative turns', () => {
    const res = tryTurnJoint(straight(24), 11, -1);
    expect(res.ok).toBe(true);
    expect(res.spec.joints[11]).toBe(3);
  });

  it('throws RangeError for bad index or non-integer turns', () => {
    const spec = straight(6);
    expect(() => tryTurnJoint(spec, -1, 1)).toThrow(RangeError);
    expect(() => tryTurnJoint(spec, 5, 1)).toThrow(RangeError);
    expect(() => tryTurnJoint(spec, 1.5, 1)).toThrow(RangeError);
    expect(() => tryTurnJoint(spec, 0, 0.5)).toThrow(RangeError);
    expect(() => tryTurnJoint(spec, 0, NaN)).toThrow(RangeError);
  });

  it('checks only the final pose (half-turn swinging 3 pieces is accepted)', () => {
    const res = tryTurnJoint(straight(6), 2, 2);
    expect(res.ok).toBe(true);
  });
});

describe('malformed specs', () => {
  it('are invalid', () => {
    expect(isValidSnake({ edge: 0, joints: [0, 0] })).toBe(false);
    expect(isValidSnake({ edge: NaN, joints: [0, 0] })).toBe(false);
    expect(isValidSnake({ edge: 1, joints: [4 as JointTurn] })).toBe(false);
    expect(isValidSnake({ edge: 1, joints: [1.5 as JointTurn] })).toBe(false);
  });
});
