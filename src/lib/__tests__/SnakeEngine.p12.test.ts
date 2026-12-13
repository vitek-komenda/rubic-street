import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { buildSnake, type JointTurn, type Vec3 } from '../SnakeEngine';

// Feature: rubics-street, Property 12: Joint Face Continuity
// **Validates: Requirements 13.4**
describe('SnakeEngine Property 12: Joint Face Continuity', () => {
  it('pieces k and k+1 share exactly 4 vertices for any joint values', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 2, noNaN: true }),
        fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 40 }),
        fc.nat(),
        (edge, joints, kRaw) => {
          const k = kRaw % joints.length;
          const pieces = buildSnake({ edge, joints: joints as JointTurn[] });
          const tol = 1e-7 * edge;
          const close = (p: Vec3, q: Vec3) =>
            Math.abs(p[0] - q[0]) <= tol &&
            Math.abs(p[1] - q[1]) <= tol &&
            Math.abs(p[2] - q[2]) <= tol;
          const a = pieces[k].vertices;
          const b = pieces[k + 1].vertices;
          const shared = a.filter((p) => b.some((q) => close(p, q)));
          const sharedB = b.filter((q) => a.some((p) => close(p, q)));
          expect(shared.length).toBe(4);
          expect(sharedB.length).toBe(4);
        }
      ),
      { numRuns: 200 }
    );
  });
});
