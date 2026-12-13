/**
 * Recorded joint sequences for the snake furniture (street light, benches A-G,
 * fountain). All sequences were found OFFLINE with SnakeSearch / exhaustive
 * enumeration and are hard-coded here; nothing is searched at runtime.
 *
 * Engine frame: with all joints 0 the run goes along +X as a flat zigzag strip
 * (Y-thickness A, Z-height A/sqrt(2), X-span (n+1)*A/sqrt(2)); triangular
 * faces are the +-Y faces. A q = 2 joint turns the later run by 90 degrees to
 * +Z (even joint index) or -Z (odd joint index). Pieces alternate two colors.
 *
 * This module imports only types from './SnakeEngine' (no three).
 */
import type { JointTurn, SnakeSpec } from './SnakeEngine';

/** Edge length A of every furniture piece, metres. */
const EDGE = 0.45;

/** Shorthand: spec on the true 0.45m edge. */
function spec(joints: JointTurn[]): SnakeSpec {
  return { edge: EDGE, joints };
}

/** Extents (x, y, z) of every recorded shape are listed beside it; metres. */

// ---------------------------------------------------------------------------
// Street light
// ---------------------------------------------------------------------------

/** Number of pieces in the straight pole run. */
export const LAMP_POLE_PIECES = 26;
/** Number of pieces after the half-turn joint (the hook). 1 is also valid. */
export const LAMP_HOOK_PIECES = 2;
/**
 * Pole span along its run axis: (n + 1) * A / sqrt(2) for n straight pieces
 * (about 8.59 m for 26 pieces).
 */
export const LAMP_POLE_LENGTH = ((LAMP_POLE_PIECES + 1) * EDGE) / Math.SQRT2;

/**
 * Street light: LAMP_POLE_PIECES - 1 zero joints, one half-turn (q = 2) joint
 * at index LAMP_POLE_PIECES - 1 (odd, so the hook turns toward -Z), then
 * hookPieces - 1 zero joints. The hook is perpendicular to the pole.
 * Total pieces = LAMP_POLE_PIECES + hookPieces.
 */
export function lampSpec(hookPieces: number = LAMP_HOOK_PIECES): SnakeSpec {
  const joints: JointTurn[] = [];
  for (let i = 0; i < LAMP_POLE_PIECES - 1; i++) joints.push(0);
  joints.push(2);
  for (let i = 0; i < hookPieces - 1; i++) joints.push(0);
  return spec(joints);
}

// ---------------------------------------------------------------------------
// Benches A-G (each <= 24 pieces)
// ---------------------------------------------------------------------------

export type BenchType = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

/**
 * Engine axis that becomes world-up for each bench. The strip is laid with
 * the run along engine X. 'z' keeps the +-Y triangular faces vertical (facing
 * the road). F uses 'y' so its q = 2 corner (which turns to +-Z) is a
 * horizontal 90 degree corner.
 */
export const BENCH_UP: Record<BenchType, 'y' | 'z'> = {
  A: 'z',
  B: 'z',
  C: 'z',
  D: 'z',
  E: 'z',
  F: 'y',
  G: 'z',
};

/**
 * A: straight bar, 5 pieces (all joints 0), extents 1.909 x 0.450 x 0.318.
 * B: A with a quarter-turned last piece (joint 3 = 1), 5 pieces,
 *    extents 1.909 x 0.450 x 0.636 (a flat zigzag with a twisted end).
 * C: sofa: 5-piece seat, half-turn at joint 4 raises the last 2 pieces as a
 *    backrest, 7 pieces, extents 1.909 x 0.450 x 0.955.
 * D: trough: 8 pieces, both end runs rise (centroid heights 0.74 / 0.85 vs 0.11
 *    in the middle), extents 1.591 x 0.450 x 0.955.
 * E: sawtooth ridge: 8 pieces, run goes out and folds back with two half
 *    turns forming peaks, extents 1.591 x 0.450 x 0.636.
 * F: L corner (up = 'y'): 2 pieces along X, half-turn at joint 1, 2 pieces
 *    along Z, 4 pieces, extents 0.955 x 0.450 x 0.955 (x, z horizontal).
 * G: compact fold, 7 pieces, extents 0.636 x 0.900 x 0.955.
 */
export const BENCH_SPECS: Record<BenchType, SnakeSpec> = {
  A: spec([0, 0, 0, 0]),
  B: spec([0, 0, 0, 1]),
  C: spec([0, 0, 0, 0, 2, 0]),
  D: spec([0, 2, 0, 2, 2, 0, 2]),
  E: spec([0, 0, 0, 2, 2, 0, 0]),
  F: spec([0, 2, 0]),
  G: spec([2, 3, 2, 1, 2, 2]),
};

// ---------------------------------------------------------------------------
// Fountain
// ---------------------------------------------------------------------------

/**
 * Fountain ball: 24 pieces found by beam search (width 400) minimizing radius
 * of gyration with extents capped near 1.45m. Extents 1.273 x 1.350 x 1.273
 * (max / min = 1.06), collision-free.
 */
export const FOUNTAIN_SPEC: SnakeSpec = spec([
  1, 3, 2, 3, 2, 1, 2, 3, 0, 1, 3, 2, 1, 1, 1, 2, 3, 3, 3, 2, 1, 1, 1,
]);

/** Deviations from the design targets that the offline search could not meet. */
export const CONFIG_NOTES: string[] = [
  'Bench B: no collision-free flat zigzag differs from A while keeping Z-extent <= 0.5m (any non-zero joint tilts a piece out of plane); recorded the nearest, a quarter-turned last piece, Z-extent 0.636m.',
  'Bench A: 5 pieces span 1.909m, slightly above the 1.9m upper target (4 pieces give 1.591m).',
  'Bench C: back/arm rises along the last 2 pieces within the seat span; seat length 1.909m, height 0.955m.',
  'Bench D: Z-extent 0.955m with both end runs raised; length 1.591m.',
  'Bench E: peaks are formed by two half turns folding the run back on itself; length 1.591m, height 0.636m.',
  'Bench F: horizontal corner needs up = y (BENCH_UP); arms are 0.955m each, thickness (vertical) 0.45m.',
  'Bench G: no collision-free fold has a footprint <= 0.7m in both horizontal dimensions with height <= 0.96m; nearest is 0.636 x 0.900 (height 0.955m).',
  'Fountain: 24 pieces reach extents 1.273 x 1.350 x 1.273m; no sequence beyond 24 pieces was needed.',
];
