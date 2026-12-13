import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildSnake, type JointTurn } from '../SnakeEngine';

const caseArb = fc.integer({ min: 1, max: 60 }).chain((n) =>
  fc.tuple(
    fc.constant(n),
    fc.array(fc.integer({ min: 0, max: 3 }), { minLength: n - 1, maxLength: n - 1 }),
  ),
);

describe('SnakeEngine color alternation', () => {
  // Feature: rubics-street, Property 15: Color Alternation
  // **Validates: Requirements 13.6**
  it('piece i has color i % 2 and piece count equals n', () => {
    fc.assert(
      fc.property(caseArb, ([n, joints]) => {
        const pieces = buildSnake({ edge: 1, joints: joints as JointTurn[] });
        expect(pieces.length).toBe(n);
        pieces.forEach((p, i) => expect(p.color).toBe(i % 2));
      }),
      { numRuns: 100 },
    );
  });

  it('n = 24 has exactly 12 pieces of each color', () => {
    const joints = Array<JointTurn>(23).fill(0);
    const pieces = buildSnake({ edge: 1, joints });
    expect(pieces.length).toBe(24);
    expect(pieces.filter((p) => p.color === 0).length).toBe(12);
    expect(pieces.filter((p) => p.color === 1).length).toBe(12);
  });
});
