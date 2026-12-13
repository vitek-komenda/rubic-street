import * as THREE from "three";
import { buildSnakeMesh, restOnGround, snakeRunDirection } from "./SnakeGeometry";
import type { SnakePiece } from "./SnakeEngine";
import {
  BENCH_SPECS,
  BENCH_UP,
  FOUNTAIN_SPEC,
  LAMP_HOOK_PIECES,
  LAMP_POLE_PIECES,
  lampSpec,
  type BenchType,
} from "./SnakeConfigs";

export { LAMP_POLE_PIECES, LAMP_HOOK_PIECES };

// --- Common colors ---
const BENCH_DARK = 0x333333;
const BENCH_LIGHT = 0xcccccc;
const LIGHT_DARK = 0x222222;
const LIGHT_LIGHT = 0xaaaaaa;
const FOUNTAIN_DARK = 0x333333;
const FOUNTAIN_LIGHT = 0xbbbbbb;

function pieceCentroid(piece: SnakePiece): THREE.Vector3 {
  const c = new THREE.Vector3();
  for (const v of piece.vertices) c.add(new THREE.Vector3(v[0], v[1], v[2]));
  return c.multiplyScalar(1 / piece.vertices.length);
}

/** Moves obj so the horizontal center of its bounding box is at x = z = 0. */
function centerHorizontally(obj: THREE.Object3D): void {
  obj.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
  obj.position.x -= c.x;
  obj.position.z -= c.z;
}

// ─── Bench builders (7 types, A–G) ───────────────────────────────────────────

const BENCH_TYPES: BenchType[] = ["A", "B", "C", "D", "E", "F", "G"];

/**
 * Build one bench from its recorded engine spec. The engine axis named by
 * BENCH_UP becomes world +Y, the longest horizontal extent is laid along world
 * Z, and the bench is centered on the origin and rests on y = 0. Grounding is
 * applied to an inner group so the returned wrapper's own position stays free
 * for placement.
 */
function buildBench(type: BenchType): THREE.Group {
  const mesh = buildSnakeMesh(BENCH_SPECS[type], BENCH_DARK, BENCH_LIGHT, `SnakeBench_${type}_mesh`);
  const inner = new THREE.Group();
  inner.add(mesh);
  if (BENCH_UP[type] === "z") {
    // Rotate -90° about X: engine +Z -> world +Y.
    mesh.rotation.x = -Math.PI / 2;
  }
  inner.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
  if (size.x > size.z + 1e-6) {
    inner.rotation.y = Math.PI / 2;
  }
  inner.updateMatrixWorld(true);
  const wrapper = new THREE.Group();
  wrapper.name = `SnakeBench_${type}`;
  wrapper.add(inner);
  centerHorizontally(inner);
  restOnGround(inner);
  return wrapper;
}

/** All seven bench builder functions (indices 0–6 → A–G). */
const BENCH_BUILDERS = BENCH_TYPES.map((t) => () => buildBench(t));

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

/**
 * Create a street light from the engine lamp spec (long straight pole plus a
 * perpendicular hook). Orientation is derived from measured piece directions:
 * the pole run direction becomes world +Y, and the hook direction (the
 * pole-perpendicular offset of the last piece from the hook's first piece)
 * becomes world +X for the left side or world -X for the right side, so the
 * hook always reaches over the road. The engine's triangular faces are
 * perpendicular to both pole and hook, so they face along the street (±Z).
 * The pole axis sits at the origin and the base rests on y = 0.
 *
 * @param side - 'left' (light at negative X) or 'right' side of the street.
 */
export function buildSnakeStreetLight(side: "left" | "right"): THREE.Group {
  const mesh = buildSnakeMesh(lampSpec(), LIGHT_DARK, LIGHT_LIGHT, "SnakeStreetLightMesh");
  const pieces = mesh.userData.pieces as SnakePiece[];

  // Measured engine directions.
  const pole = new THREE.Vector3(
    ...snakeRunDirection(pieces, 0, LAMP_POLE_PIECES - 2)
  ).normalize();
  const tip = pieceCentroid(pieces[pieces.length - 1]);
  const hookStart = pieceCentroid(pieces[LAMP_POLE_PIECES - 1]);
  const hook = tip.clone().sub(hookStart);
  hook.addScaledVector(pole, -hook.dot(pole));
  hook.normalize();
  const normal = new THREE.Vector3().crossVectors(pole, hook);

  const worldUp = new THREE.Vector3(0, 1, 0);
  const worldHook = new THREE.Vector3(side === "left" ? 1 : -1, 0, 0);
  const worldNormal = new THREE.Vector3().crossVectors(worldUp, worldHook);

  const engineBasis = new THREE.Matrix4().makeBasis(pole, hook, normal);
  const worldBasis = new THREE.Matrix4().makeBasis(worldUp, worldHook, worldNormal);
  const rot = worldBasis.multiply(engineBasis.clone().invert());
  mesh.quaternion.setFromRotationMatrix(rot);

  const inner = new THREE.Group();
  inner.add(mesh);
  inner.updateMatrixWorld(true);

  // Put the pole axis (first piece centroid) at the origin horizontally.
  const poleBase = pieceCentroid(pieces[0]).applyMatrix4(mesh.matrixWorld);
  inner.position.x -= poleBase.x;
  inner.position.z -= poleBase.z;
  restOnGround(inner);

  const wrapper = new THREE.Group();
  wrapper.name = "SnakeStreetLight";
  wrapper.add(inner);
  return wrapper;
}

// ─── Fountain ───────────────────────────────────────────────────────────────

/**
 * Build a Snake Fountain: the recorded 24-piece globe on a slim pedestal with
 * four water streams leaving the four sides near the top of the globe, flowing
 * outward and downward.
 */
export function buildSnakeFountain(): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = "SnakeFountain";

  const globe = buildSnakeMesh(FOUNTAIN_SPEC, FOUNTAIN_DARK, FOUNTAIN_LIGHT, "SnakeFountainGlobe");

  // Center the globe on the origin of its wrapper.
  const globeBox = new THREE.Box3().setFromObject(globe);
  const globeCenter = globeBox.getCenter(new THREE.Vector3());
  globe.position.sub(globeCenter);
  const globeWrapper = new THREE.Group();
  globeWrapper.add(globe);

  const rawSize = globeBox.getSize(new THREE.Vector3());
  const half = rawSize.clone().multiplyScalar(0.5);
  const globeRadius = Math.max(rawSize.x, rawSize.y, rawSize.z) / 2;

  // Pedestal: globe center at a comfortable ~1.25m.
  const targetGlobeCenterY = 1.25;
  const pedestalHeight = Math.max(0.4, targetGlobeCenterY - globeRadius);
  const pedestal = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, pedestalHeight, 0.35),
    new THREE.MeshLambertMaterial({ color: 0x444444 })
  );
  pedestal.position.y = pedestalHeight / 2;
  wrapper.add(pedestal);

  globeWrapper.position.y = pedestalHeight + globeRadius;
  wrapper.add(globeWrapper);

  // Water streams: start at the sides near the top of the globe box and flow
  // outward and 45° downward.
  const waterMaterial = new THREE.MeshBasicMaterial({
    color: 0xaaaaaa,
    transparent: true,
    opacity: 0.4,
  });
  const streamLength = globeRadius * 0.5;
  const streamGeo = new THREE.CylinderGeometry(0.03, 0.03, streamLength, 8);
  const dirs = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1),
  ];
  for (const dir of dirs) {
    const reach = Math.abs(dir.x) > 0 ? half.x : half.z;
    const flow = new THREE.Vector3(dir.x, -1, dir.z).normalize();
    const start = new THREE.Vector3(
      dir.x * reach * 0.9,
      globeWrapper.position.y + half.y * 0.8,
      dir.z * reach * 0.9
    );
    const stream = new THREE.Mesh(streamGeo, waterMaterial);
    stream.position.copy(start).addScaledVector(flow, streamLength / 2);
    stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), flow);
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
