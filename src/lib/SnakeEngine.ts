/**
 * SnakeEngine: standalone Rubik's Snake engine.
 *
 * This file MUST stay import-free (no three, React, DOM or Node APIs) and
 * work only with plain JSON-serializable data, so it can be copied into
 * another project or wrapped by a microservice unchanged.
 */

export type Vec3 = [number, number, number];
export type JointTurn = 0 | 1 | 2 | 3;

export interface SnakeSpec {
  /** Edge length A of the prism (square side and prism depth). */
  edge: number;
  /** Joint turns; length = pieceCount - 1. */
  joints: JointTurn[];
}

export interface SnakePiece {
  index: number;
  /** Color index, i % 2. */
  color: number;
  /** 6 vertices in world space, in canonical order P0..P5. */
  vertices: Vec3[];
}

export interface PieceFace {
  kind: 'rect' | 'square' | 'triangle';
  /** Indices into the piece's 6 vertices. */
  indices: number[];
}

// Affine transform: 3x3 rotation (row-major, 9) + translation (3).
interface Affine {
  m: number[];
  t: Vec3;
}

const IDENTITY: Affine = { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };

function apply(a: Affine, p: Vec3): Vec3 {
  const m = a.m;
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + a.t[0],
    m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + a.t[1],
    m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + a.t[2],
  ];
}

/** Returns a * b (apply b first, then a). */
function compose(a: Affine, b: Affine): Affine {
  const m = new Array<number>(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      m[r * 3 + c] =
        a.m[r * 3] * b.m[c] + a.m[r * 3 + 1] * b.m[3 + c] + a.m[r * 3 + 2] * b.m[6 + c];
    }
  }
  return { m, t: apply(a, b.t) };
}

/** Right-handed rotation by `angle` about a unit axis through `center`. */
function rotationAbout(axis: Vec3, center: Vec3, angle: number): Affine {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  const [x, y, z] = axis;
  const m = [
    c + x * x * k, x * y * k - z * s, x * z * k + y * s,
    y * x * k + z * s, c + y * y * k, y * z * k - x * s,
    z * x * k - y * s, z * y * k + x * s, c + z * z * k,
  ];
  const rc: Vec3 = [
    m[0] * center[0] + m[1] * center[1] + m[2] * center[2],
    m[3] * center[0] + m[4] * center[1] + m[5] * center[2],
    m[6] * center[0] + m[7] * center[1] + m[8] * center[2],
  ];
  return { m, t: [center[0] - rc[0], center[1] - rc[1], center[2] - rc[2]] };
}

function canonicalVertices(A: number): Vec3[] {
  const r2 = Math.SQRT2;
  return [
    [0, 0, 0],
    [A * r2, 0, 0],
    [A * r2, A, 0],
    [0, A, 0],
    [0.5 * A * r2, 0, A / r2],
    [0.5 * A * r2, A, A / r2],
  ];
}

/** Builds all pieces of the snake in world space. */
export function buildSnake(spec: SnakeSpec): SnakePiece[] {
  const A = spec.edge;
  const r2 = Math.SQRT2;
  const canon = canonicalVertices(A);
  const C: Vec3 = [(3 * A * r2) / 4, A / 2, (A * r2) / 4];
  const n: Vec3 = [1 / r2, 0, 1 / r2];
  // Left square face (indices 0,4,5,3): free face of odd pieces.
  const CL: Vec3 = [(A * r2) / 4, A / 2, (A * r2) / 4];
  const nL: Vec3 = [-1 / r2, 0, 1 / r2];
  const flipR = rotationAbout([0, 1, 0], C, Math.PI);
  const flipL = rotationAbout([0, 1, 0], CL, Math.PI);

  const pieces: SnakePiece[] = [];
  let T = IDENTITY;
  const count = spec.joints.length + 1;
  for (let k = 0; k < count; k++) {
    pieces.push({
      index: k,
      color: k % 2,
      vertices: canon.map((p) => apply(T, p)),
    });
    if (k < spec.joints.length) {
      const even = k % 2 === 0;
      const turn = even
        ? rotationAbout(n, C, (spec.joints[k] * Math.PI) / 2)
        : rotationAbout(nL, CL, (spec.joints[k] * Math.PI) / 2);
      T = compose(compose(T, turn), even ? flipR : flipL);
    }
  }
  return pieces;
}

/** Face table by vertex index (same for every piece). */
export function pieceFaces(): PieceFace[] {
  return [
    { kind: 'rect', indices: [0, 1, 2, 3] },
    { kind: 'square', indices: [0, 4, 5, 3] },
    { kind: 'square', indices: [1, 4, 5, 2] },
    { kind: 'triangle', indices: [0, 1, 4] },
    { kind: 'triangle', indices: [3, 2, 5] },
  ];
}

// ---------------------------------------------------------------------------
// Collision detection (final pose only)
// ---------------------------------------------------------------------------

/** The 9 edges of a prism, as vertex index pairs. */
const PRISM_EDGES: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [0, 4], [1, 4], [3, 5], [2, 5],
  [4, 5],
];

function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function len3(a: Vec3): number {
  return Math.sqrt(dot3(a, a));
}

function faceNormals(v: Vec3[]): Vec3[] {
  return pieceFaces().map((f) =>
    cross3(sub3(v[f.indices[1]], v[f.indices[0]]), sub3(v[f.indices[2]], v[f.indices[0]]))
  );
}

function prismEdges(v: Vec3[]): Vec3[] {
  return PRISM_EDGES.map(([i, j]) => sub3(v[j], v[i]));
}

function projectRange(v: Vec3[], axis: Vec3): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of v) {
    const d = dot3(p, axis);
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

/**
 * True when two convex prisms (6 vertices each, canonical order) overlap by
 * more than `tolerance` along every candidate separating axis. Contact
 * (face, edge or point) is not an overlap. Symmetric by construction.
 */
export function prismsOverlap(a: Vec3[], b: Vec3[], tolerance: number): boolean {
  // Bounding-sphere early-out.
  const centroid = (v: Vec3[]): Vec3 => {
    const c: Vec3 = [0, 0, 0];
    for (const p of v) {
      c[0] += p[0] / v.length;
      c[1] += p[1] / v.length;
      c[2] += p[2] / v.length;
    }
    return c;
  };
  const radius = (v: Vec3[], c: Vec3): number => {
    let r = 0;
    for (const p of v) r = Math.max(r, len3(sub3(p, c)));
    return r;
  };
  const ca = centroid(a);
  const cb = centroid(b);
  if (len3(sub3(ca, cb)) > radius(a, ca) + radius(b, cb)) return false;

  const na = faceNormals(a);
  const nb = faceNormals(b);
  const ea = prismEdges(a);
  const eb = prismEdges(b);

  const axes: Vec3[] = [...na, ...nb];
  for (const x of ea) {
    for (const y of eb) {
      const c = cross3(x, y);
      // Skip (near-)parallel edge pairs: the axis is degenerate.
      if (len3(c) <= 1e-9 * len3(x) * len3(y)) continue;
      axes.push(c);
    }
  }

  for (const raw of axes) {
    const l = len3(raw);
    if (l < 1e-12) continue;
    const axis: Vec3 = [raw[0] / l, raw[1] / l, raw[2] / l];
    const [aLo, aHi] = projectRange(a, axis);
    const [bLo, bHi] = projectRange(b, axis);
    const depth = Math.min(aHi, bHi) - Math.max(aLo, bLo);
    if (depth <= tolerance) return false;
  }
  return true;
}

/**
 * Returns index pairs (i < j) of non-adjacent pieces whose interiors overlap
 * by more than `tolerance` (default 1e-6 * A) in the given final pose.
 */
export function findCollisions(
  pieces: SnakePiece[],
  tolerance?: number
): Array<[number, number]> {
  const result: Array<[number, number]> = [];
  if (pieces.length < 3) return result;
  const tol =
    tolerance !== undefined
      ? tolerance
      : 1e-6 * len3(sub3(pieces[0].vertices[3], pieces[0].vertices[0]));
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 2; j < pieces.length; j++) {
      if (prismsOverlap(pieces[i].vertices, pieces[j].vertices, tol)) {
        result.push([i, j]);
      }
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Validity and turning
// ---------------------------------------------------------------------------

function isWellFormedSpec(spec: SnakeSpec): boolean {
  if (!spec || typeof spec.edge !== 'number' || !Number.isFinite(spec.edge) || spec.edge <= 0) {
    return false;
  }
  if (!Array.isArray(spec.joints)) return false;
  for (const j of spec.joints) {
    if (!Number.isInteger(j) || j < 0 || j > 3) return false;
  }
  return true;
}

/** True iff the spec is well-formed and its final pose has no collisions. */
export function isValidSnake(spec: SnakeSpec, tolerance?: number): boolean {
  if (!isWellFormedSpec(spec)) return false;
  return findCollisions(buildSnake(spec), tolerance).length === 0;
}

export type TurnResult =
  | { ok: true; spec: SnakeSpec }
  | { ok: false; spec: SnakeSpec; collisions: Array<[number, number]> };

/**
 * Turns joint `jointIndex` by `quarterTurns` (modulo 4) and checks only the
 * final pose. Never mutates `spec`. On collision returns a copy of the
 * original spec plus the collision list.
 */
export function tryTurnJoint(
  spec: SnakeSpec,
  jointIndex: number,
  quarterTurns: number,
  tolerance?: number
): TurnResult {
  if (!Number.isInteger(jointIndex) || jointIndex < 0 || jointIndex >= spec.joints.length) {
    throw new RangeError(`jointIndex ${jointIndex} out of range`);
  }
  if (!Number.isInteger(quarterTurns)) {
    throw new RangeError(`quarterTurns ${quarterTurns} must be an integer`);
  }
  const joints = spec.joints.slice();
  joints[jointIndex] = ((((joints[jointIndex] + quarterTurns) % 4) + 4) % 4) as JointTurn;
  const next: SnakeSpec = { edge: spec.edge, joints };
  const collisions = findCollisions(buildSnake(next), tolerance);
  if (collisions.length === 0) return { ok: true, spec: next };
  return { ok: false, spec: { edge: spec.edge, joints: spec.joints.slice() }, collisions };
}
