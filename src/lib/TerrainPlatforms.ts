import * as THREE from "three";
import { getBays, getGroundY, bayOffset, type Bay } from "./RoadMarkings";

const PLATFORM_COLOR = 0x444444;
const GRASS_COLOR = 0x777777;

/** Road half-width — ground mesh starts at this X distance from center */
const ROAD_HALF_WIDTH = 7;

/** Ground mesh extends outward to this X distance from center (200m per side) */
const GROUND_OUTER_X = 200;

/** Beyond this X distance, the ground is "grass" (lighter gray) */
const GRASS_START_X = 60; // ~20m beyond building edge (building center at ~27, half-size 12, edge at ~39, +20 = ~60)

/** Road length in world units */
const ROAD_LENGTH = 500;

/** Number of subdivisions in the lateral (X) direction */
const SEGMENTS_X = 40;

/**
 * Coarse baseline number of longitudinal (Z) subdivisions. This provides a cheap
 * uniform grid (~2.5m spacing over ROAD_LENGTH) for the straight sections and the
 * far-from-road platform steps. Bay ease zones are additionally sampled DENSELY
 * and ALIGNED to their breakpoints (see buildZRows) so the retreated inner edge
 * traces the exact bayOffset(z) contour instead of faceting across sparse rows.
 */
const SEGMENTS_Z = 200;

/**
 * Length of each bay's ease-out / ease-in transition (m). Must match
 * BAY_EASE_LENGTH in RoadMarkings — the ramp over which bayOffset eases between
 * full depth and 0. The old uniform 2.5m Z grid sampled this 3m ramp with only
 * ~1-2 rows, which never landed on the bay breakpoints, so the retreated inner
 * edge connected sparse points with straight segments (visible faceting).
 */
const BAY_EASE_LENGTH = 3;

/** Fine Z step used to densely sample each bay ease ramp (m). ~12 samples/ramp. */
const EASE_SAMPLE_STEP = 0.25;

/** Coarse Z step used to sample across each bay's flat parallel run (m). */
const PARALLEL_SAMPLE_STEP = 2.5;

/**
 * Tiny inward overlap (meters) applied to the ground's inner edge so it tucks
 * fractionally UNDER the road's outer (bulged) edge, eliminating any hairline
 * see-through seam between the two meshes. 2cm is far smaller than the pocket
 * interior where the white parking markings sit, so it never re-covers them.
 */
const EDGE_OVERLAP = 0.02;

/** Bay pocket depth — the maximum outward bulge of the road edge (see RoadMarkings). */
const BAY_DEPTH = 2.5;

// NOTE: getGroundY — the authoritative ground surface-height function this mesh
// consumes — is defined in and imported from RoadMarkings. It depends on the
// parking-bay contour (bayOffset/getBays) which RoadMarkings owns; keeping the
// helper there (and importing it here) shares one identical implementation
// between the terrain mesh and the road markings while avoiding a circular
// import. The math (RAMP_LENGTH=5, smoothstep ramp, platform steps) is unchanged.

/**
 * Create a single continuous ground mesh for one side of the road.
 * The mesh spans from the road edge (X = ROAD_HALF_WIDTH) to beyond buildings
 * (X = GROUND_OUTER_X), and the full street length (Z = 0 to Z = -ROAD_LENGTH).
 *
 * Each vertex Y is set by the getGroundY height function, producing:
 * - A smooth ramp from road slope to flat platform near the road edge
 * - Flat platform steps at each building's elevation further from the road
 */
/**
 * Build the sorted, deduped list of Z sample positions (rows) for the ground
 * mesh, spanning 0 → -ROAD_LENGTH.
 *
 * A coarse uniform baseline keeps straight sections and far-from-road platform
 * steps cheap. On top of that, for EVERY same-side bay we insert the bay's exact
 * Z breakpoints plus DENSE samples through both 3m ease ramps and a few across
 * the flat parallel run. This guarantees mesh rows land exactly on the bay
 * contour so the retreated inner edge traces bayOffset(z) smoothly instead of
 * faceting across sparse rows.
 */
function buildZRows(bays: Bay[], sideSign: -1 | 1): number[] {
  const set = new Set<number>();
  const add = (z: number): void => {
    const clamped = Math.max(-ROAD_LENGTH, Math.min(0, z));
    set.add(clamped);
  };

  // 1. Coarse uniform baseline (~2.5m rows), including both exact endpoints.
  for (let i = 0; i <= SEGMENTS_Z; i++) {
    add(-(ROAD_LENGTH * i) / SEGMENTS_Z);
  }

  // 2. Dense, breakpoint-aligned samples for each same-side bay.
  for (const bay of bays) {
    if (bay.side !== sideSign) continue;
    const half = bay.parallelLength / 2; // 15
    const c = bay.centerZ;

    // Exact breakpoints: ease-out outer end, parallel start/end, ease-in outer end.
    const outerLo = c - (half + BAY_EASE_LENGTH);
    const parallelLo = c - half;
    const parallelHi = c + half;
    const outerHi = c + (half + BAY_EASE_LENGTH);
    add(outerLo);
    add(parallelLo);
    add(parallelHi);
    add(outerHi);

    // Dense samples through the two ease ramps (~12 each at 0.25m).
    for (let z = outerLo; z <= parallelLo; z += EASE_SAMPLE_STEP) add(z);
    for (let z = parallelHi; z <= outerHi; z += EASE_SAMPLE_STEP) add(z);

    // A few samples across the flat parallel run.
    for (let z = parallelLo; z <= parallelHi; z += PARALLEL_SAMPLE_STEP) add(z);
  }

  // 3. Sort descending (0 → -ROAD_LENGTH) so rows advance down the street.
  return Array.from(set).sort((a, b) => b - a);
}

function buildSideGroundMesh(
  side: "left" | "right",
  streetPath: THREE.CatmullRomCurve3,
  bays: Bay[]
): THREE.Mesh {
  const width = GROUND_OUTER_X - ROAD_HALF_WIDTH; // 23m lateral span
  const sideSign: -1 | 1 = side === "left" ? -1 : 1;

  // Explicit, adaptive Z rows: dense + aligned through bay ease zones, coarse on
  // straights. The mesh has zRows.length rows (zRows.length - 1 Z segments).
  const zRows = buildZRows(bays, sideSign);
  const zSegments = zRows.length - 1;

  // Create a subdivided plane in the XY plane sized to the adaptive Z-row count.
  const geometry = new THREE.PlaneGeometry(
    width,
    ROAD_LENGTH,
    SEGMENTS_X,
    zSegments
  );

  // Rotate from XY plane to XZ plane (face up)
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2));

  // After rotation, the plane is centered at origin:
  //   X: -width/2 to +width/2
  //   Z: -ROAD_LENGTH/2 to +ROAD_LENGTH/2
  // We need to shift it so:
  //   Z: 0 to -ROAD_LENGTH
  //   X: positioned on the correct side at the correct offset
  const xCenter =
    side === "left"
      ? -(ROAD_HALF_WIDTH + width / 2)
      : +(ROAD_HALF_WIDTH + width / 2);

  geometry.applyMatrix4(
    new THREE.Matrix4().makeTranslation(xCenter, 0, -ROAD_LENGTH / 2)
  );

  // Overwrite each row's Z with the adaptive zRows value. PlaneGeometry lays out
  // vertices row-major: row r (0..zSegments) contains SEGMENTS_X+1 consecutive
  // vertices sharing one Z. After the rotate+translate above the plane's Z runs
  // linearly from 0 (row 0) to -ROAD_LENGTH; we replace it with zRows[r] so the
  // rows land exactly on the bay breakpoints/ease samples. The X/Y remap below
  // then runs on these correctly-spaced rows.
  {
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const cols = SEGMENTS_X + 1;
    for (let r = 0; r <= zSegments; r++) {
      const zr = zRows[r];
      for (let cIdx = 0; cIdx < cols; cIdx++) {
        pos.setZ(r * cols + cIdx, zr);
      }
    }
    pos.needsUpdate = true;
  }

  // Remap each vertex's lateral X so the INNER (road-side) edge follows the
  // bulged road edge instead of a constant X = ROAD_HALF_WIDTH, then set Y from
  // the height function and per-vertex color.
  //
  // As laid out, each vertex's |X| runs uniformly from ROAD_HALF_WIDTH (inner
  // edge) to GROUND_OUTER_X (outer edge). We recover the vertex's normalized
  // lateral position `u ∈ [0, 1]` (0 = inner edge, 1 = outer edge) from that
  // original |X|, then remap the inner endpoint to ROAD_HALF_WIDTH + bulge(z)
  // (a hair further, minus EDGE_OVERLAP, so it tucks under the road edge) while
  // keeping the outer endpoint fixed at GROUND_OUTER_X. On straight sections
  // bulge = 0 so the inner edge stays at ROAD_HALF_WIDTH exactly as before.
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const platformCol = new THREE.Color(PLATFORM_COLOR);
  const grassCol = new THREE.Color(GRASS_COLOR);

  for (let i = 0; i < posAttr.count; i++) {
    const origX = posAttr.getX(i);
    const z = posAttr.getZ(i);

    // Normalized lateral position across the plane width (0 = inner, 1 = outer),
    // derived from the ORIGINAL |X| before remap.
    const u = (Math.abs(origX) - ROAD_HALF_WIDTH) / width;

    // Outward bulge of the road edge on this side at this Z (0 on straights).
    let bulge = 0;
    for (const bay of bays) {
      if (bay.side !== sideSign) continue;
      const o = bayOffset(z, bay);
      if (o > bulge) bulge = o;
    }

    // Retreat the inner edge to hug the bulged road edge (tucked under by
    // EDGE_OVERLAP so there is no hairline seam). Redistribute columns linearly
    // between the retreated inner edge and the fixed outer edge.
    const innerX = ROAD_HALF_WIDTH + bulge - EDGE_OVERLAP;
    const remappedAbsX = innerX + (GROUND_OUTER_X - innerX) * u;
    const x = sideSign * remappedAbsX;
    posAttr.setX(i, x);

    // Y from the true ground surface at the FINAL remapped (x, z).
    const y = getGroundY(x, z, streetPath, bays);
    posAttr.setY(i, y);

    // Platform zone (#444444) vs grass zone (#777777), using the FINAL x.
    const distFromCenter = Math.abs(x);
    const col = distFromCenter > GRASS_START_X ? grassCol : platformCol;
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  posAttr.needsUpdate = true;
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `Ground_${side}`;
  return mesh;
}

/**
 * Build terrain platforms as two continuous ground meshes (left and right sides).
 * Each mesh is a single subdivided plane with vertex heights set by a height function,
 * producing smooth ramp transitions from the sloped road to flat building platforms.
 * No gaps, no separate BoxGeometry pieces.
 */
export function buildTerrainPlatforms(
  streetPath: THREE.CatmullRomCurve3
): THREE.Group {
  const group = new THREE.Group();
  group.name = "TerrainPlatforms";

  const bays = getBays(streetPath);
  group.add(buildSideGroundMesh("left", streetPath, bays));
  group.add(buildSideGroundMesh("right", streetPath, bays));

  return group;
}
