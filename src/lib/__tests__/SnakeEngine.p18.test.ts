import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { buildSnake, type SnakeSpec, type JointTurn } from '../SnakeEngine';

// Feature: rubics-street, Property 18: JSON Round Trip
// **Validates: Requirements 13.11**
describe('SnakeEngine Property 18: JSON Round Trip', () => {
  const specArb = fc.record({
    edge: fc.double({ min: 0.05, max: 2, noNaN: true }),
    joints: fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 40 }),
  }) as fc.Arbitrary<SnakeSpec>;

  it('buildSnake(JSON round-tripped spec) equals buildSnake(spec), and pieces are plain JSON data', () => {
    fc.assert(
      fc.property(specArb, (spec) => {
        const roundTripped = JSON.parse(JSON.stringify(spec)) as SnakeSpec;
        expect(roundTripped.joints as JointTurn[]).toEqual(spec.joints);
        const pieces = buildSnake(spec);
        expect(buildSnake(roundTripped)).toEqual(pieces);
        expect(JSON.parse(JSON.stringify(pieces))).toEqual(pieces);
        for (const p of pieces) {
          expect(Number.isFinite(p.index)).toBe(true);
          expect(Number.isFinite(p.color)).toBe(true);
          for (const v of p.vertices) {
            expect(v).toHaveLength(3);
            for (const c of v) expect(Number.isFinite(c)).toBe(true);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
