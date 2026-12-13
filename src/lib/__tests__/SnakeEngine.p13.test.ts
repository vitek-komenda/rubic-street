import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildSnake, type JointTurn, type Vec3 } from '../SnakeEngine';

function allVertices(edge: number, joints: JointTurn[]): Vec3[] {
  return buildSnake({ edge, joints }).flatMap((p) => p.vertices);
}

function expectSameVertices(a: Vec3[], b: Vec3[], tol: number): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    for (let c = 0; c < 3; c++) {
      if (Math.abs(a[i][c] - b[i][c]) > tol) return false;
    }
  }
  return true;
}

const turnAt = (joints: JointTurn[], k: number, q: number): JointTurn[] => {
  const out = joints.slice();
  out[k] = ((out[k] + q) % 4) as JointTurn;
  return out;
};

const caseArb = fc
  .tuple(
    fc.double({ min: 0.05, max: 2, noNaN: true }),
    fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 40 }),
  )
  .chain(([edge, joints]) =>
    fc.record({
      edge: fc.constant(edge),
      joints: fc.constant(joints as JointTurn[]),
      k: fc.integer({ min: 0, max: joints.length - 1 }),
      q: fc.integer({ min: 0, max: 3 }),
    }),
  );

describe('SnakeEngine property 13', () => {
  // Feature: rubics-street, Property 13: Joint Turn Round Trip
  // **Validates: Requirements 13.3**
  it('turning a joint by q then by (4-q)%4 restores all vertices', () => {
    fc.assert(
      fc.property(caseArb, ({ edge, joints, k, q }) => {
        const original = allVertices(edge, joints);
        const turned = turnAt(joints, k, q);
        const back = turnAt(turned, k, (4 - q) % 4);
        return expectSameVertices(allVertices(edge, back), original, 1e-7 * edge);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: rubics-street, Property 13: Joint Turn Round Trip
  // **Validates: Requirements 13.3**
  it('four quarter turns of one joint restore all vertices', () => {
    fc.assert(
      fc.property(caseArb, ({ edge, joints, k }) => {
        const original = allVertices(edge, joints);
        let cur = joints;
        for (let i = 0; i < 4; i++) cur = turnAt(cur, k, 1);
        return expectSameVertices(allVertices(edge, cur), original, 1e-7 * edge);
      }),
      { numRuns: 200 },
    );
  });
});
