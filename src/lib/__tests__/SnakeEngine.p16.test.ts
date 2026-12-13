import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { buildSnake, prismsOverlap, type Vec3 } from '../SnakeEngine';

// Feature: rubics-street, Property 16: Collision Test Symmetry and Contact Tolerance
// **Validates: Requirements 1.5, 1.6**

const A = 0.45;
const TOL = 1e-6 * A;

type Rigid = { q: [number, number, number, number]; t: Vec3 };

function rotate(q: [number, number, number, number], p: Vec3): Vec3 {
  const [w, x, y, z] = q;
  const m = [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
    m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
    m[6] * p[0] + m[7] * p[1] + m[8] * p[2],
  ];
}

function transform(r: Rigid, v: Vec3[]): Vec3[] {
  return v.map((p) => {
    const R = rotate(r.q, p);
    return [R[0] + r.t[0], R[1] + r.t[1], R[2] + r.t[2]] as Vec3;
  });
}

const rigidArb: fc.Arbitrary<Rigid> = fc
  .tuple(
    fc.double({ min: -1, max: 1, noNaN: true }),
    fc.double({ min: -1, max: 1, noNaN: true }),
    fc.double({ min: -1, max: 1, noNaN: true }),
    fc.double({ min: -1, max: 1, noNaN: true }),
    fc.tuple(
      fc.double({ min: -2, max: 2, noNaN: true }),
      fc.double({ min: -2, max: 2, noNaN: true }),
      fc.double({ min: -2, max: 2, noNaN: true }),
    ),
  )
  .filter(([a, b, c, d]) => Math.hypot(a, b, c, d) > 1e-3)
  .map(([a, b, c, d, t]) => {
    const n = Math.hypot(a, b, c, d);
    return { q: [a / n, b / n, c / n, d / n], t: t as Vec3 } as Rigid;
  });

const centroid = (v: Vec3[]): Vec3 => {
  const c: Vec3 = [0, 0, 0];
  for (const p of v) for (let i = 0; i < 3; i++) c[i] += p[i] / v.length;
  return c;
};
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const radius = (v: Vec3[]) => {
  const c = centroid(v);
  return Math.max(...v.map((p) => dist(p, c)));
};

const canonical = buildSnake({ edge: A, joints: [] })[0].vertices;

describe('Property 16: Collision Test Symmetry and Contact Tolerance', () => {
  it('is symmetric, reflexive, and respects bounding radii', () => {
    fc.assert(
      fc.property(rigidArb, rigidArb, (ra, rb) => {
        const a = transform(ra, canonical);
        const b = transform(rb, canonical);
        expect(prismsOverlap(a, b, TOL)).toBe(prismsOverlap(b, a, TOL));
        expect(prismsOverlap(a, a, TOL)).toBe(true);
        if (dist(centroid(a), centroid(b)) > radius(a) + radius(b) + 1e-6) {
          expect(prismsOverlap(a, b, TOL)).toBe(false);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('face-sharing adjacent pieces are contact, not overlap, under any rigid transform', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3 }), rigidArb, (q, r) => {
        const pieces = buildSnake({ edge: A, joints: [q] });
        const p0 = pieces[0].vertices;
        const p1 = pieces[1].vertices;
        expect(prismsOverlap(p0, p1, TOL)).toBe(false);
        expect(prismsOverlap(p1, p0, TOL)).toBe(false);
        expect(prismsOverlap(transform(r, p0), transform(r, p1), TOL)).toBe(false);
      }),
      { numRuns: 200 },
    );
  });
});
