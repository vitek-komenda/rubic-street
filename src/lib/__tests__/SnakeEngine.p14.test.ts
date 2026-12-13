import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildSnake, type JointTurn, type Vec3 } from '../SnakeEngine';

const dist = (a: Vec3, b: Vec3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const caseArb = fc
  .tuple(
    fc.double({ min: 0.05, max: 2, noNaN: true }),
    fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 30 }),
  )
  .chain(([edge, joints]) =>
    fc.record({
      edge: fc.constant(edge),
      joints: fc.constant(joints as JointTurn[]),
      k: fc.integer({ min: 0, max: joints.length - 1 }),
      q: fc.integer({ min: 1, max: 3 }),
    }),
  );

describe('SnakeEngine property 14', () => {
  // Feature: rubics-street, Property 14: Turn Moves Later Pieces Rigidly
  // **Validates: Requirements 13.4**
  it('turning joint k keeps pieces 0..k fixed and later pieces rigid', () => {
    fc.assert(
      fc.property(caseArb, ({ edge, joints, k, q }) => {
        const turned = joints.slice();
        turned[k] = ((joints[k] + q) % 4) as JointTurn;
        const before = buildSnake({ edge, joints });
        const after = buildSnake({ edge, joints: turned });
        const tol = 1e-7 * edge;

        expect(after.length).toBe(before.length);

        // Pieces 0..k unchanged.
        for (let i = 0; i <= k; i++) {
          for (let v = 0; v < before[i].vertices.length; v++) {
            expect(dist(before[i].vertices[v], after[i].vertices[v])).toBeLessThanOrEqual(tol);
          }
        }

        // Later pieces: pairwise distances preserved.
        const b = before.slice(k + 1).flatMap((p) => p.vertices);
        const a = after.slice(k + 1).flatMap((p) => p.vertices);
        for (let i = 0; i < b.length; i++) {
          for (let j = i + 1; j < b.length; j++) {
            expect(Math.abs(dist(b[i], b[j]) - dist(a[i], a[j]))).toBeLessThanOrEqual(tol);
          }
        }

        // Shared face between piece k and k+1 (computed from `before`).
        const near = (u: Vec3, w: Vec3) => dist(u, w) <= tol;
        const sharedIdx = before[k].vertices
          .map((v, idx) => ({ v, idx }))
          .filter(({ v }) => before[k + 1].vertices.some((w) => near(v, w)));
        expect(sharedIdx.length).toBe(4);
        const c: Vec3 = [0, 1, 2].map(
          (d) => sharedIdx.reduce((s, { v }) => s + v[d], 0) / 4,
        ) as Vec3;

        // Distance from later vertices to the shared face center preserved.
        for (let i = 0; i < b.length; i++) {
          const d0 = dist(b[i], c);
          expect(Math.abs(d0 - dist(a[i], c))).toBeLessThanOrEqual(tol * Math.max(1, d0));
        }

        // Set of shared vertices identical before/after.
        const sharedBefore = sharedIdx.map(({ v }) => v);
        const sharedAfter = after[k].vertices.filter((v) =>
          after[k + 1].vertices.some((w) => near(v, w)),
        );
        expect(sharedAfter.length).toBe(4);
        for (const v of sharedBefore) {
          expect(sharedAfter.some((w) => near(v, w))).toBe(true);
        }
        return true;
      }),
      { numRuns: 200 },
    );
  });
});
