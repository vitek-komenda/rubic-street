import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  buildSnake,
  findCollisions,
  tryTurnJoint,
  type JointTurn,
  type SnakeSpec,
} from '../SnakeEngine';

function deepFreeze(spec: SnakeSpec): SnakeSpec {
  Object.freeze(spec.joints);
  return Object.freeze(spec);
}

function wouldBe(spec: SnakeSpec, idx: number, q: number): SnakeSpec {
  const joints = spec.joints.slice();
  joints[idx] = ((((joints[idx] + q) % 4) + 4) % 4) as JointTurn;
  return { edge: spec.edge, joints };
}

let okCount = 0;
let rejectedCount = 0;

function check(edge: number, joints: number[], jointIndex: number, quarterTurns: number): void {
  const spec = deepFreeze({ edge, joints: joints.slice() as JointTurn[] });
  const result = tryTurnJoint(spec, jointIndex, quarterTurns);
  const expected = wouldBe(spec, jointIndex, quarterTurns);
  if (result.ok) {
    okCount++;
    expect(findCollisions(buildSnake(result.spec))).toEqual([]);
    expect(result.spec.joints[jointIndex]).toBe(
      (((spec.joints[jointIndex] + quarterTurns) % 4) + 4) % 4
    );
    result.spec.joints.forEach((v, i) => {
      if (i !== jointIndex) expect(v).toBe(spec.joints[i]);
    });
    expect(result.spec.joints.length).toBe(spec.joints.length);
  } else {
    rejectedCount++;
    expect(result.spec).toEqual(spec);
    expect(result.collisions.length).toBeGreaterThan(0);
    expect(findCollisions(buildSnake(expected)).length).toBeGreaterThan(0);
  }
}

// Feature: rubics-street, Property 17: Rejected Turns Leave the Snake Unchanged
// **Validates: Requirements 13.9**
describe('SnakeEngine Property 17: Rejected Turns Leave the Snake Unchanged', () => {
  it('accepted turns are collision-free; rejected turns leave the spec unchanged', () => {
    okCount = 0;
    rejectedCount = 0;
    fc.assert(
      fc
        .property(
          fc.double({ min: 0.05, max: 2, noNaN: true }),
          fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 16 }),
          fc.nat(),
          fc.integer({ min: -8, max: 8 }),
          (edge, joints, idxRaw, q) => check(edge, joints, idxRaw % joints.length, q)
        ),
      {
        numRuns: 200,
        examples: [[1, [0, 2, 2, 0, 0], 0, 1] as [number, number[], number, number]],
      }
    );
    expect(okCount).toBeGreaterThan(0);
    expect(rejectedCount).toBeGreaterThan(0);
  });

  it('known colliding case {edge:1, joints:[0,2,2,0,0]}, index 0, +1 is rejected', () => {
    const spec = deepFreeze({ edge: 1, joints: [0, 2, 2, 0, 0] as JointTurn[] });
    const result = tryTurnJoint(spec, 0, 1);
    expect(result.ok).toBe(false);
    check(1, [0, 2, 2, 0, 0], 0, 1);
  });
});
