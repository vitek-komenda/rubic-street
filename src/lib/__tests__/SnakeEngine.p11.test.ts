import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildSnake, type JointTurn, type Vec3 } from '../SnakeEngine';

function sortedPairwise(v: Vec3[]): number[] {
  const d: number[] = [];
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 1; j < v.length; j++) {
      d.push(Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]));
    }
  }
  return d.sort((a, b) => a - b);
}

describe('SnakeEngine property tests', () => {
  // Feature: rubics-street, Property 11: Snake Piece Congruence
  // **Validates: Requirements 13.1, 13.7**
  it('every piece is congruent to the canonical piece', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 2, noNaN: true }),
        fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 59 }),
        (edge, joints) => {
          const pieces = buildSnake({ edge, joints: joints as JointTurn[] });
          expect(pieces.length).toBe(joints.length + 1);
          const canon = sortedPairwise(pieces[0].vertices);
          expect(canon.length).toBe(15);
          for (const p of pieces) {
            expect(p.vertices.length).toBe(6);
            const d = sortedPairwise(p.vertices);
            expect(d.length).toBe(15);
            for (let i = 0; i < 15; i++) {
              expect(Math.abs(d[i] - canon[i])).toBeLessThanOrEqual(1e-7 * Math.max(edge, canon[i]));
            }
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});
