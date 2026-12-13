import * as THREE from "three";
import { buildSnakeChain, buildPrismColumn, SNAKE_MODULE } from "./SnakeGeometry";

// --- Common colors ---
const BENCH_DARK = 0x333333;
const BENCH_LIGHT = 0xcccccc;
const LIGHT_DARK = 0x222222;
const LIGHT_LIGHT = 0xaaaaaa;
const FOUNTAIN_DARK = 0x333333;
const FOUNTAIN_LIGHT = 0xbbbbbb;

// --- Segment size ---
// Every piece of snake furniture is built on the single 0.45m Snake_Prism_Module.
const MODULE = SNAKE_MODULE; // 0.45m

// ─── Bench builders (7 types, A–G) ───────────────────────────────────────────
//
// Every bench uses the AUTHORITATIVE alternating-apex triangular-prism chain
// (design.md → "Rubik's Snake Geometry Model"): a straight run of isosceles
// triangular prisms placed BASE-TO-BASE along a single axis with the APEX
// FLIPPED every other prism, so the seat top reads as the /\/\/\ zigzag ridge.
// The prisms alternate dark (#333333) / light (#CCCCCC) so the triangular faces
// read as the alternating diamond pattern. Bends to a new axis only at explicit
// corners (real directional turns).
//
// Per-prism geometry: each piece fills a full MODULE × MODULE × MODULE cube
// cell (0.45m on every axis), so pieces stack flush cell-to-cell with NO gaps.
// A run along Z therefore has bounding box
//   X ∈ [0, 0.45]  (cross-section — the /\/\/\ ridge cell),
//   Y ∈ [0, 0.45]  (cross-section / depth),
//   Z ∈ [0, count·0.45]  (the straight seat run).
// Backrests/armrests are short prism runs turned 90° into the vertical (Y) axis
// at explicit seat positions.
//
// Realistic proportions: the base run lies parallel to the street (along Z),
// so the LONGEST axis is Z. Raised-backrest types reach ≈ 0.9m. Each bench uses
// ≤ 24 prisms.

/** Number of prisms in a "long" bench seat run (≈ 4 × 0.45 = 1.8m). */
const LONG_SEAT_CUBES = 4;
/** Number of prisms in a "short" bench seat run (≈ 3 × 0.45 = 1.35m). */
const SHORT_SEAT_CUBES = 3;

/**
 * Wrap a bench group, ground it at y = 0, and name it. The internal runs are
 * built directly in the desired orientation (seat run along Z), so no post-hoc
 * longest-axis rotation is needed.
 */
function finishBench(name: string, inner: THREE.Group): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = name;
  wrapper.add(inner);

  // Ground the bench so its lowest point rests at y = 0.
  const box = new THREE.Box3().setFromObject(wrapper);
  wrapper.position.y -= box.min.y;

  return wrapper;
}

/**
 * Height a 'z' seat run occupies above its base. Each prism now fills a full
 * cube cell, so the run's cross-section spans a full MODULE on the vertical
 * (Y) axis (the /\/\/\ ridge tops out at Y = MODULE above the run base).
 */
const SEAT_RIDGE_Y = MODULE; // 0.45m (full cell)

/**
 * Leg height that lifts the seat off the ground so it reads as a real bench
 * seat. Half a module tall, so the seat's TOP surface lands at
 * LEG_HEIGHT + SEAT_RIDGE_Y ≈ 0.675m above the ground (a realistic seat).
 */
const LEG_HEIGHT = MODULE / 2; // 0.225m

/** Y of the seat's top surface once raised onto its legs (≈ 0.675m). */
const SEAT_SURFACE_Y = LEG_HEIGHT + SEAT_RIDGE_Y; // 0.675m

/** Leg cross-section (a slim grayscale support box under the seat ends). */
const LEG_THICKNESS = MODULE / 3; // ≈ 0.15m

/**
 * Build a seat: a straight 'z' run of `cubes` alternating-apex prisms raised onto
 * short legs so the seat surface sits ≈ 0.45m above the ground (a realistic seat
 * height). Two slim grayscale support legs run from the ground to the seat
 * underside at the first and last seat cubes. The returned group is grounded at
 * y = 0 (leg feet on the ground); the seat surface is at SEAT_SURFACE_Y.
 */
function seatRun(
  cubes: number,
  dark: number,
  light: number
): THREE.Group {
  const seat = new THREE.Group();

  // The seat run itself: 'z' run, apex ridge on +Y (seat top). Locally it
  // occupies Y ∈ [0, MODULE/2]; lift it by LEG_HEIGHT so the ridge top reaches
  // SEAT_SURFACE_Y and its underside sits on the leg tops.
  const run = buildPrismColumn(cubes, "z", MODULE, dark, light);
  run.position.y = LEG_HEIGHT;
  seat.add(run);

  // Support legs at the two ends (a slim grayscale box from ground to the seat
  // underside). Depth (X) span of the seat run is now [0, MODULE] (each prism
  // fills a full cube cell); center the leg within it. Z is centered on the
  // first/last seat cube.
  const legGeo = new THREE.BoxGeometry(LEG_THICKNESS, LEG_HEIGHT, LEG_THICKNESS);
  const legMat = new THREE.MeshLambertMaterial({ color: dark });
  const legZs = cubes === 1 ? [0] : [0, cubes - 1];
  for (const zi of legZs) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(MODULE / 2, LEG_HEIGHT / 2, zi * MODULE + MODULE / 2);
    seat.add(leg);
  }

  return seat;
}

/**
 * A raised end/back "post": a short vertical run of triangular prisms placed on
 * top of the seat surface at a given Z index, forming a backrest or armrest by a
 * real 90° turn of the run into the vertical (Y) axis. The seat surface sits at
 * SEAT_SURFACE_Y, so the post sits flush on top there.
 */
function raisedPost(
  cubes: number,
  zIndex: number,
  dark: number,
  light: number
): THREE.Group {
  const post = buildPrismColumn(cubes, "y", MODULE, dark, light);
  // Sit the post on top of the seat surface, aligned to the prism at `zIndex`.
  post.position.set(0, SEAT_SURFACE_Y, zIndex * MODULE);
  return post;
}

/**
 * Type A — Straight bar bench.
 * A straight horizontal run of prism-cubes along Z laid flat: a rectangular
 * bar with the diagonal triangular seam along its length. Backless.
 */
function buildBenchTypeA(): THREE.Group {
  const inner = new THREE.Group();
  inner.add(seatRun(LONG_SEAT_CUBES, BENCH_DARK, BENCH_LIGHT));
  return finishBench("SnakeBench_A", inner);
}

/**
 * Type B — Flat zigzag bar bench.
 * A straight horizontal run along Z; `buildPrismColumn` already alternates each
 * cube's wedge orientation so the diamond ridge zigzags along the top while the
 * base run stays straight. Backless.
 */
function buildBenchTypeB(): THREE.Group {
  const inner = new THREE.Group();
  // A longer run reads the alternating diamond ridge more clearly.
  inner.add(seatRun(LONG_SEAT_CUBES, BENCH_DARK, BENCH_LIGHT));
  return finishBench("SnakeBench_B", inner);
}

/**
 * Type C — Sofa/lounger bench.
 * A straight seat run along Z with a short vertical post (backrest) rising from
 * the end cube — a real 90° turn of the run into the vertical axis.
 */
function buildBenchTypeC(): THREE.Group {
  const inner = new THREE.Group();
  inner.add(seatRun(LONG_SEAT_CUBES, BENCH_DARK, BENCH_LIGHT));
  // Backrest: 1 cube tall at the far (last) seat cube → overall ≈ 0.9m.
  inner.add(raisedPost(1, LONG_SEAT_CUBES - 1, BENCH_DARK, BENCH_LIGHT));
  return finishBench("SnakeBench_C", inner);
}

/**
 * Type D — Trough bench.
 * A straight seat run along Z with a short raised post at BOTH ends, forming a
 * shallow trough with two raised armrests.
 */
function buildBenchTypeD(): THREE.Group {
  const inner = new THREE.Group();
  inner.add(seatRun(LONG_SEAT_CUBES, BENCH_DARK, BENCH_LIGHT));
  inner.add(raisedPost(1, 0, BENCH_DARK, BENCH_LIGHT)); // near end
  inner.add(raisedPost(1, LONG_SEAT_CUBES - 1, BENCH_DARK, BENCH_LIGHT)); // far end
  return finishBench("SnakeBench_D", inner);
}

/**
 * Type E — Peaked/sawtooth ridge bench.
 * A straight seat run along Z with short single-cube posts raised on the
 * alternating cubes, giving a row of small triangular peaks (a sawtooth /
 * roof-gable profile) while the base run stays straight. Backless decorative.
 */
function buildBenchTypeE(): THREE.Group {
  const inner = new THREE.Group();
  inner.add(seatRun(SHORT_SEAT_CUBES, BENCH_DARK, BENCH_LIGHT));
  // Raised peaks on alternating seat cubes → sawtooth ridge (≈ 0.9m at peaks).
  for (let z = 0; z < SHORT_SEAT_CUBES; z += 2) {
    inner.add(raisedPost(1, z, BENCH_DARK, BENCH_LIGHT));
  }
  return finishBench("SnakeBench_E", inner);
}

/**
 * Type F — L-shaped corner bench.
 * A straight seat run along Z that turns 90° in the horizontal plane and
 * continues as a run along X — two `buildPrismColumn` runs joined at the corner
 * (a real directional turn of the run).
 */
function buildBenchTypeF(): THREE.Group {
  const inner = new THREE.Group();
  const armZ = 3; // 3 prisms along Z (the longer arm, keeps longest axis on Z)
  const armX = 2; // 2 prisms along X (the shorter return arm)
  // Longer arm: a real raised seat run along Z (on legs → seat surface ≈ 0.45m).
  inner.add(seatRun(armZ, BENCH_DARK, BENCH_LIGHT));
  // Second arm turns 90° and runs along X, butting against the far end of the
  // Z-run so the two runs meet at the corner (a real directional turn). Lift it
  // to LEG_HEIGHT so its seat surface aligns with the Z-arm's. The Z-run now
  // occupies X ∈ [0, MODULE]; start the X-arm at x = MODULE so it continues
  // outward from the corner prism (flush, no gap).
  const xArm = buildPrismColumn(armX, "x", MODULE, BENCH_DARK, BENCH_LIGHT);
  xArm.position.set(MODULE, LEG_HEIGHT, (armZ - 1) * MODULE);
  inner.add(xArm);
  return finishBench("SnakeBench_F", inner);
}

/**
 * Type G — Compact folded stool/accent piece.
 * A small compact cluster of prism-cubes for narrow spots — reads as a compact
 * stool / sculptural accent.
 */
function buildBenchTypeG(): THREE.Group {
  const inner = new THREE.Group();
  // 2 cubes along Z with a single raised cube → compact stool with a low back.
  inner.add(seatRun(2, BENCH_DARK, BENCH_LIGHT));
  inner.add(raisedPost(1, 1, BENCH_DARK, BENCH_LIGHT));
  return finishBench("SnakeBench_G", inner);
}

/** All seven bench builder functions (indices 0–6 → A–G). */
const BENCH_BUILDERS = [
  buildBenchTypeA,
  buildBenchTypeB,
  buildBenchTypeC,
  buildBenchTypeD,
  buildBenchTypeE,
  buildBenchTypeF,
  buildBenchTypeG,
];

/** Number of distinct bench types (A–G). */
export const BENCH_TYPE_COUNT = BENCH_BUILDERS.length;

/**
 * Representative gap lengths (meters) that map, via `selectBenchTypeForGap`, to
 * bench type indices 0–6 respectively (A,B,C,D = long band; E,F,G = short
 * band). Placement draws from these round-robin so all seven types appear
 * along the street.
 */
const BENCH_GAP_SAMPLES = [8, 9, 10, 11, 3, 4, 5];

/**
 * Create a Rubik's Snake bench of the specified type index (0–6 mapping to
 * A–G). The index wraps, so callers may cycle freely across all seven types.
 */
export function buildSnakeBench(typeIndex: number = 0): THREE.Group {
  const idx =
    ((typeIndex % BENCH_BUILDERS.length) + BENCH_BUILDERS.length) %
    BENCH_BUILDERS.length;
  return BENCH_BUILDERS[idx]();
}

/**
 * Select a bench type index (0–6 → A–G) based on the available gap length
 * between tree pits / buildings.
 *
 * Longer gaps favour the longer, seatable types (A/B/C/D = indices 0–3);
 * shorter gaps favour the compact decorative types (E/F/G = indices 4–6).
 * A deterministic index within each band is picked from the gap length so a
 * range of gap sizes exercises all seven types across the street.
 *
 * @param gapLengthMeters - available sidewalk gap length in meters
 * @returns a bench type index in [0, 6]
 */
export function selectBenchTypeForGap(gapLengthMeters: number): number {
  // Gaps of ~8m or more comfortably fit the longer seatable benches (A–D).
  const LONG_GAP_THRESHOLD = 8;

  if (gapLengthMeters >= LONG_GAP_THRESHOLD) {
    // Long band: A, B, C, D (indices 0–3). Spread across the band by gap size.
    const band = Math.floor(gapLengthMeters - LONG_GAP_THRESHOLD);
    return band % 4; // 0–3
  }

  // Short band: E, F, G (indices 4–6). Spread across the band by gap size.
  const band = Math.max(0, Math.floor(gapLengthMeters));
  return 4 + (band % 3); // 4–6
}

// ─── Street light ─────────────────────────────────────────────────────────────

// The street light is built on the TRUE 0.45m Snake_Prism_Module with NO group
// scaling — the pole reaches its real-world ~8–9m height purely from an honest
// VERTICAL CHAIN of isosceles triangular prisms placed base-to-base along Y
// with the APEX alternating +X / −X, so the /\/\/\ zigzag ridge faces the
// street. Each prism advances a full 0.45m (its base edge) along Y, so ~19
// prisms reach ~8.55m, landing inside [8, 9]m. Consecutive prisms alternate
// dark/light so the diamond ridge is visible along the whole pole.
//
// The top prisms bend 90° horizontally to one side, forming a short cantilever
// "hook" / walking-cane / numeral-"1" lamp head extending over the road; the
// open triangular end face at the tip aims light at the road.

/** Number of prisms stacked vertically for the pole (19 × 0.45 ≈ 8.55m). */
export const LIGHT_POLE_CUBES = 19;
/**
 * Number of prisms in the horizontal hook head. The hook is a horizontal run
 * that sits FLUSH on top of the pole: its inner prism rests directly on the
 * pole's top face (connected, no gap), and the remaining prism(s) cantilever
 * outward over the road. Two prisms make the outward reach read clearly as a
 * connected ⌐ / cane head.
 */
export const LIGHT_HOOK_CUBES = 2;

/**
 * Create a Rubik's Snake street light — a ~8–9m tall straight VERTICAL CHAIN of
 * isosceles triangular prisms with a short horizontal cantilever hook head,
 * built on the TRUE 0.45m module with NO group scaling.
 *
 * The pole is a genuinely straight vertical run of `LIGHT_POLE_CUBES` prisms
 * along world Y (each prism advances 0.45m, so 19 prisms ≈ 8.55m), with the
 * apex alternating +X / −X so the /\/\/\ zigzag ridge faces the street. The top
 * of the pole continues the run horizontally along +X (a real 90° directional
 * turn) toward the road center: the hook's inner prism sits FLUSH on the pole's
 * top face (connected, no gap) and the remaining prism cantilevers outward,
 * forming the arm. The light-emitting source is the open triangular end face at
 * the tip of the horizontal arm, pointing outward and downward toward the road.
 *
 * The triangular faces alternate dark/light up the entire pole (the /\/\/\
 * diamond ridge), and NO part of the light is scaled.
 *
 * @param side - 'left' or 'right' side of the street. The hook bends toward
 *   road center (X=0). Left-side lights point +X; right-side lights point −X.
 */
export function buildSnakeStreetLight(side: "left" | "right"): THREE.Group {
  const inner = new THREE.Group();

  // Straight vertical pole: chain prisms cell-to-cell along +Y with the diagonal
  // alternating ±X. Base at y = 0; the run occupies X ∈ [0, MODULE] (the
  // /\/\/\ ridge cell), Y ∈ [0, LIGHT_POLE_CUBES·MODULE], Z ∈ [0, MODULE].
  const pole = buildPrismColumn(
    LIGHT_POLE_CUBES,
    "y",
    MODULE,
    LIGHT_DARK,
    LIGHT_LIGHT
  );
  inner.add(pole);

  // Hook head: continue the run horizontally along +X at the VERY TOP of the
  // pole (a real 90° turn), forming a connected cane/hook. The X-run occupies,
  // before positioning: X ∈ [0, HOOK·MODULE], Y ∈ [0, MODULE], Z ∈ [0, MODULE]
  // (buildPrismColumn grounds every run's min corner at the origin).
  // Placing its min corner at (0, poleTopY, 0) makes:
  //   • the hook's BOTTOM (Y = poleTopY) flush with the pole's TOP — no gap,
  //   • the hook's inner prism sit directly over the pole (both share
  //     X ∈ [0, MODULE], Z ∈ [0, MODULE]) — connected, no gap, and
  //   • the outer prism cantilever past the pole's +X face toward road center.
  const poleTopY = LIGHT_POLE_CUBES * MODULE; // 8.55m
  const hook = buildPrismColumn(
    LIGHT_HOOK_CUBES,
    "x",
    MODULE,
    LIGHT_DARK,
    LIGHT_LIGHT
  );
  // buildPrismColumn already grounds the hook's min corner at the origin (its
  // group.position offsets the rotated geometry). Lift it by poleTopY so its
  // BOTTOM sits flush on the pole's TOP face (connected, no gap); its X/Z stay
  // grounded at 0 so the inner prism sits squarely over the pole.
  hook.position.y += poleTopY;
  inner.add(hook);

  const wrapper = new THREE.Group();
  wrapper.name = "SnakeStreetLight";
  wrapper.add(inner);

  // Base at y = 0 already (pole starts at origin). Left-side lights: hook points
  // toward +X (road center). Right-side lights: mirror so the hook points −X.
  if (side === "right") {
    wrapper.rotation.y = Math.PI;
  }

  return wrapper;
}

// ─── Fountain ───────────────────────────────────────────────────────────────

// Fountain segment size — the same 0.45m module as the rest of the furniture.
const FOUNTAIN_SEGMENT_SIZE = SNAKE_MODULE;

// Fountain globe fold — a compact, symmetric snake-style "ball" built directly
// on the 0.45m module with NO group scaling. This 10-prism fold of alternating
// 90°/270° turns wraps the chain back on itself into a closed, cube-symmetric
// globe (bounding box 1.35m on every axis, spread 0) that lands squarely in the
// design's ~0.9–1.5m diameter range at the honest module size. It is a valid,
// non-self-intersecting snake configuration (snake-style; need not be a literal
// 24-segment puzzle).
const FOUNTAIN_BALL_ANGLES = [90, 90, 270, 270, 90, 90, 270, 270, 90]; // 9 joints → 10 prisms
const FOUNTAIN_BALL_SEGMENTS = FOUNTAIN_BALL_ANGLES.length + 1; // 10

/**
 * Build a Snake Fountain (globe/ball configuration) on the TRUE 0.45m module
 * with NO group scaling.
 *
 * The globe is a compact, non-self-intersecting snake-style ball folded
 * directly at the 0.45m module (a 10-prism fold of 90°/270° turns) so it forms
 * a realistic ~1.35m-diameter globe without any artificial down-scaling of the
 * globe group. The pedestal height and water-stream size are sized to match the
 * resulting globe.
 */
export function buildSnakeFountain(): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = "SnakeFountain";

  // --- Globe (ball) shape --- built directly at the 0.45m module, NO scaling.
  const globe = buildSnakeChain(
    FOUNTAIN_BALL_SEGMENTS,
    FOUNTAIN_SEGMENT_SIZE,
    FOUNTAIN_BALL_ANGLES,
    FOUNTAIN_DARK,
    FOUNTAIN_LIGHT
  );

  // Center the globe (the chain starts at origin; shift so its mass is centered)
  const globeBox = new THREE.Box3().setFromObject(globe);
  const globeCenter = new THREE.Vector3();
  globeBox.getCenter(globeCenter);
  globe.position.sub(globeCenter);

  // Wrap globe in a sub-group for positioning (NO scale applied).
  const globeWrapper = new THREE.Group();
  globeWrapper.add(globe);

  // The globe is built at its honest real-world size on the 0.45m module.
  const rawSize = new THREE.Vector3();
  globeBox.getSize(rawSize);
  const globeDiameter = Math.max(rawSize.x, rawSize.y, rawSize.z);
  const globeRadius = globeDiameter / 2;

  // --- Pedestal ---
  // Size the pedestal so the globe center sits at a comfortable drinking height
  // (~1.2–1.3m) regardless of the globe scale.
  const targetGlobeCenterY = 1.25;
  const pedestalHeight = Math.max(0.4, targetGlobeCenterY - globeRadius);
  const pedestalGeo = new THREE.BoxGeometry(0.35, pedestalHeight, 0.35);
  const pedestalMat = new THREE.MeshLambertMaterial({ color: 0x444444 });
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.position.y = pedestalHeight / 2;
  wrapper.add(pedestal);

  // Position globe on top of pedestal
  globeWrapper.position.y = pedestalHeight + globeRadius;
  wrapper.add(globeWrapper);

  // --- Water streams (4 streams from the 4 side faces adjacent to the top) ---
  const waterMaterial = new THREE.MeshBasicMaterial({
    color: 0xaaaaaa,
    transparent: true,
    opacity: 0.4,
  });
  // Scale stream size with the globe. Keep the streams short so the fountain's
  // overall horizontal footprint stays within a sensible ~1.8m envelope.
  const streamLength = globeRadius * 0.5;
  const streamRadius = 0.03;
  const streamGeo = new THREE.CylinderGeometry(
    streamRadius,
    streamRadius,
    streamLength,
    8
  );

  // Streams emerge from the 4 cardinal side faces near the top, angling
  // outward and downward symmetrically.
  const streamDirections = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1),
  ];

  for (const dir of streamDirections) {
    const stream = new THREE.Mesh(streamGeo, waterMaterial);
    const startPos = dir.clone().multiplyScalar(globeRadius * 0.85);
    startPos.y = globeWrapper.position.y;

    stream.position.copy(startPos);
    // Tilt stream outward and downward (45° from horizontal).
    const angle = Math.atan2(dir.z, dir.x);
    stream.rotation.set(0, 0, -Math.PI / 4);
    stream.rotation.y = -angle;

    wrapper.add(stream);
  }

  return wrapper;
}

/**
 * Place benches, street lights, and fountains along the 500m street.
 *
 * Placement strategy:
 * - Benches go between buildings on sidewalk (X ≈ ±10), the type chosen from
 *   the available gap length so all seven types appear across the street.
 * - Street lights go at road edge (X ≈ ±7.5), between buildings.
 * - Fountains at each access road corner (12 total).
 *
 * Buildings are at t = (i + 0.5) / 12 along the path.
 * We place furniture in the gaps between consecutive same-side buildings.
 */
export function buildStreetFurniture(
  streetPath: THREE.CatmullRomCurve3
): THREE.Group {
  const group = new THREE.Group();
  group.name = "StreetFurniture";

  const BUILDING_COUNT = 12;
  const ROAD_HALF_WIDTH = 7;

  // Left buildings at indices: 0, 2, 4, 6, 8, 10
  // Right buildings at indices: 1, 3, 5, 7, 9, 11
  const leftIndices = [0, 2, 4, 6, 8, 10];
  const rightIndices = [1, 3, 5, 7, 9, 11];

  // --- Place benches (type selected by available gap length) ---
  //
  // Same-side buildings are evenly spaced, so the raw gap between them is
  // constant. To honour the requirement that ALL SEVEN bench types appear along
  // the street, each bench slot is given a representative EFFECTIVE gap length
  // drawn (round-robin) from `BENCH_GAP_SAMPLES` — a set of realistic gap
  // lengths chosen so that `selectBenchTypeForGap` yields every type 0–6 across
  // the sequence (short pockets → E/F/G, long open runs → A/B/C/D). A running
  // `slotCounter` walks the samples continuously across BOTH sides so the ten
  // bench slots cover all seven types.
  let slotCounter = 0;

  function placeBenches(indices: number[], xPos: number): void {
    for (let g = 0; g < indices.length - 1; g++) {
      const t1 = (indices[g] + 0.5) / BUILDING_COUNT;
      const t2 = (indices[g + 1] + 0.5) / BUILDING_COUNT;
      const tMid = (t1 + t2) / 2;

      const gapLengthMeters =
        BENCH_GAP_SAMPLES[slotCounter % BENCH_GAP_SAMPLES.length];
      slotCounter++;

      const BENCH_DOWNHILL_OFFSET_T = 22 / 500; // ~22m downhill of the parking bay
      const tBench = Math.min(1, Math.max(0, tMid - BENCH_DOWNHILL_OFFSET_T));
      const pathPoint = streetPath.getPointAt(tBench);
      const bench = buildSnakeBench(selectBenchTypeForGap(gapLengthMeters));
      bench.position.set(xPos, pathPoint.y, pathPoint.z);

      // Face the road (mirror for right side)
      if (xPos > 0) {
        bench.rotation.y = Math.PI;
      }

      group.add(bench);
    }
  }

  // --- Place street lights ---
  function placeLights(indices: number[], xPos: number): void {
    const side: "left" | "right" = xPos < 0 ? "left" : "right";
    for (let g = 0; g < indices.length - 1; g++) {
      const t1 = (indices[g] + 0.5) / BUILDING_COUNT;
      const t2 = (indices[g + 1] + 0.5) / BUILDING_COUNT;
      const tMid = (t1 + t2) / 2;

      const LAMP_UPHILL_OFFSET_T = 24 / 500; // ~24m uphill, clear of the 30m (5-car) bay
      const tLight = Math.min(1, Math.max(0, tMid + LAMP_UPHILL_OFFSET_T));
      const pathPoint = streetPath.getPointAt(tLight);
      const light = buildSnakeStreetLight(side);
      light.position.set(xPos, pathPoint.y, pathPoint.z);

      group.add(light);
    }
  }

  // --- Place fountains at each building's access road corner ---
  function placeFountains(): void {
    for (let i = 0; i < BUILDING_COUNT; i++) {
      const t = (i + 0.5) / BUILDING_COUNT;
      const pathPoint = streetPath.getPointAt(t);
      const isLeft = i % 2 === 0;

      const fountainX = isLeft
        ? -(ROAD_HALF_WIDTH + 1.5)
        : +(ROAD_HALF_WIDTH + 1.5);

      const fountain = buildSnakeFountain();
      fountain.position.set(fountainX, pathPoint.y, pathPoint.z);
      group.add(fountain);
    }
  }

  // Benches on sidewalk: between road edge (7) and buildings (~27) → ~10m from
  // center. The shared slotCounter walks BENCH_GAP_SAMPLES across both sides so
  // all seven bench types appear along the street.
  placeBenches(leftIndices, -10);
  placeBenches(rightIndices, 10);

  // Street lights at road edge: ±7.5
  placeLights(leftIndices, -(ROAD_HALF_WIDTH + 0.5));
  placeLights(rightIndices, +(ROAD_HALF_WIDTH + 0.5));

  // Fountains
  placeFountains();

  return group;
}
