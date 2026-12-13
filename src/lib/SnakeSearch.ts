/**
 * Pure search helper: finds collision-free joint sequences whose built shape
 * scores best under a caller-supplied function (lower is better).
 */
import { buildSnake, prismsOverlap } from './SnakeEngine';
import type { JointTurn, SnakePiece, Vec3 } from './SnakeEngine';

export interface ShapeMetrics {
  pieces: SnakePiece[];
  min: Vec3;
  max: Vec3;
  extent: Vec3;
  centroids: Vec3[];
}

export type ScoreFn = (m: ShapeMetrics, joints: JointTurn[]) => number;

export interface SearchOptions {
  edge: number;
  pieceCount: number;
  score: ScoreFn;
  beamWidth?: number;
  fixed?: Partial<Record<number, JointTurn>>;
  tolerance?: number;
}

export interface SearchResult {
  joints: JointTurn[];
  score: number;
}

export function measure(pieces: SnakePiece[]): ShapeMetrics {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const centroids: Vec3[] = [];
  for (const p of pieces) {
    const c: Vec3 = [0, 0, 0];
    for (const v of p.vertices) {
      for (let a = 0; a < 3; a++) {
        if (v[a] < min[a]) min[a] = v[a];
        if (v[a] > max[a]) max[a] = v[a];
        c[a] += v[a] / p.vertices.length;
      }
    }
    centroids.push(c);
  }
  const extent: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return { pieces, min, max, extent, centroids };
}

function compareJoints(a: JointTurn[], b: JointTurn[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

function defaultTolerance(edge: number, tolerance?: number): number {
  return tolerance !== undefined ? tolerance : 1e-6 * edge;
}

/** Candidate values for joint index i. */
function choices(i: number, fixed?: Partial<Record<number, JointTurn>>): JointTurn[] {
  const f = fixed ? fixed[i] : undefined;
  return f !== undefined ? [f] : [0, 1, 2, 3];
}

/** True when the last piece overlaps any non-neighbour piece. */
function lastPieceCollides(pieces: SnakePiece[], tol: number): boolean {
  const last = pieces.length - 1;
  for (let j = 0; j <= last - 2; j++) {
    if (prismsOverlap(pieces[j].vertices, pieces[last].vertices, tol)) return true;
  }
  return false;
}

interface State {
  joints: JointTurn[];
  score: number;
}

function byScoreThenJoints(a: State, b: State): number {
  if (a.score !== b.score) return a.score - b.score;
  return compareJoints(a.joints, b.joints);
}

export function beamSearch(opts: SearchOptions): SearchResult | null {
  const width = Math.max(1, opts.beamWidth ?? 64);
  const tol = defaultTolerance(opts.edge, opts.tolerance);
  const depthMax = opts.pieceCount - 1;
  if (depthMax < 0) return null;
  if (depthMax === 0) {
    const pieces = buildSnake({ edge: opts.edge, joints: [] });
    return { joints: [], score: opts.score(measure(pieces), []) };
  }
  let beam: State[] = [{ joints: [], score: 0 }];
  for (let d = 0; d < depthMax; d++) {
    const next: State[] = [];
    for (const s of beam) {
      for (const q of choices(d, opts.fixed)) {
        const joints = [...s.joints, q];
        const pieces = buildSnake({ edge: opts.edge, joints });
        if (lastPieceCollides(pieces, tol)) continue;
        const score = opts.score(measure(pieces), joints);
        if (Number.isNaN(score)) continue;
        next.push({ joints, score });
      }
    }
    if (next.length === 0) return null;
    next.sort(byScoreThenJoints);
    beam = next.slice(0, width);
  }
  const best = beam[0];
  return { joints: best.joints, score: best.score };
}

/** Evaluates all 4^(n-1) sequences (n <= 8); returns the best collision-free one. */
export function exhaustiveSearch(opts: SearchOptions): SearchResult | null {
  if (opts.pieceCount > 8) throw new Error('exhaustiveSearch supports at most 8 pieces');
  const tol = defaultTolerance(opts.edge, opts.tolerance);
  const depthMax = opts.pieceCount - 1;
  if (depthMax < 0) return null;
  let best: State | null = null;

  const rec = (joints: JointTurn[]): void => {
    const d = joints.length;
    const pieces = buildSnake({ edge: opts.edge, joints });
    if (d > 0 && lastPieceCollides(pieces, tol)) return;
    if (d === depthMax) {
      const score = opts.score(measure(pieces), joints);
      if (Number.isNaN(score)) return;
      const cand: State = { joints, score };
      if (best === null || byScoreThenJoints(cand, best) < 0) best = cand;
      return;
    }
    for (const q of choices(d, opts.fixed)) rec([...joints, q]);
  };
  rec([]);
  const b = best as State | null;
  return b ? { joints: b.joints, score: b.score } : null;
}
