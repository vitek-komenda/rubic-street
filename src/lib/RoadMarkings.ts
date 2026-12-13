import * as THREE from "three";

const LINE_WIDTH = 0.15;
// Flat 2cm vertical lift applied to every marking. The markings are flat strips
// (planes) that follow the sloped road surface coplanarly, nudged up by this
// small amount. Because they are flat and surface-following — not stacked boxes
// with abutting end-cap faces — they do not self-z-fight, and the small lift
// combined with a strong negative polygonOffset + renderOrder reliably keeps
// them on top of the road (the standard decal approach).
const LINE_Y_OFFSET = 0.02;
const ROAD_HALF_WIDTH = 7;
const ROAD_LENGTH = 500;
/** Number of buildings along the street (mirrors SceneBuilder). */
const BUILDING_COUNT = 12;
/** Length of the ramp zone transitioning from road slope to flat platform. */
const RAMP_LENGTH = 5;
// Center line: 1m dash, 1m gap
const CENTER_DASH_LENGTH = 1;
const CENTER_DASH_GAP = 1;
// Parking bay lines: 40cm dash, 30cm gap
const PARKING_DASH_LENGTH = 0.4;
const PARKING_DASH_GAP = 0.3;
const MARKING_COLOR = 0xeeeeee;

// Parallel parking dimensions (see design: Parking Bays)
const PARKING_SPACE_LENGTH = 6.0; // 6m along the road (Z) per parallel space
const BAY_DEPTH = 2.5; // ~2.4–2.5m lateral pocket depth
const BAY_EASE_LENGTH = 3; // ease-out / ease-in transition length (m)

/**
 * Standard clamped smoothstep. Returns 0 for x<=edge0, 1 for x>=edge1, and a
 * C¹-smooth cubic ease `t*t*(3-2t)` in between.
 */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * A parking bay descriptor. All measurements are in meters/world units.
 * `centerZ` is the Z coordinate at the bay's midpoint (Z is negative along the road).
 * `side` is -1 for the left road edge, +1 for the right road edge.
 * `depth` is the outward lateral bulge magnitude.
 * `parallelLength` is the length of the flat (fully-bulged) parallel run.
 * `spaces` is the number of parallel parking spaces in the bay.
 */
export interface Bay {
  centerZ: number;
  side: -1 | 1;
  depth: number;
  parallelLength: number;
  spaces: number;
}

/**
 * Smooth C¹ lateral outward offset for a bay at a given Z.
 *
 * Zones (measuring |z - centerZ| symmetric about the bay center):
 *   - flat parallel run of `parallelLength` centered on centerZ  → full depth
 *   - ease-out / ease-in transitions of `BAY_EASE_LENGTH` on each side → smoothstep
 *   - outside the bay entirely → 0
 *
 * Returns a value in [0, bay.depth] with no angular corners.
 */
export function bayOffset(z: number, bay: Bay): number {
  const half = bay.parallelLength / 2;
  const d = Math.abs(z - bay.centerZ);
  if (d <= half) {
    // Flat parallel run.
    return bay.depth;
  }
  const easeStart = half; // where the flat run ends
  const easeEnd = half + BAY_EASE_LENGTH; // where offset returns to 0
  if (d >= easeEnd) {
    return 0;
  }
  // In the transition: smoothstep from full depth (at easeStart) to 0 (at easeEnd).
  // smoothstep(easeStart, easeEnd, d) goes 0→1 as d grows, so invert it.
  return bay.depth * (1 - smoothstep(easeStart, easeEnd, d));
}

/**
 * The single source of truth for bay placement. Both the road mesh (SceneBuilder)
 * and the markings (this module) consume this list so the asphalt bulge and the
 * painted lines coincide exactly.
 *
 * Bays sit in the gaps between consecutive same-side buildings. Buildings are at
 * t = (i + 0.5) / 12; left indices [0,2,4,6,8,10], right [1,3,5,7,9,11].
 * Bays alternate sides AND are staggered along Z: left and right bays are pushed
 * in opposite Z directions from their gap midpoints so no left bay is directly
 * opposite a right bay.
 */
export function getBays(streetPath: THREE.CatmullRomCurve3): Bay[] {
  const BUILDING_COUNT = 12;
  const leftIndices = [0, 2, 4, 6, 8, 10];
  const rightIndices = [1, 3, 5, 7, 9, 11];
  const spaces = 5;
  const parallelLength = spaces * PARKING_SPACE_LENGTH; // 30m (5 cars)
  // Stagger: shift left bays one way, right bays the other, along Z.
  const STAGGER = PARKING_SPACE_LENGTH; // 6m offset between L and R

  const bays: Bay[] = [];

  function addBaysForSide(
    indices: number[],
    side: -1 | 1,
    zShift: number
  ): void {
    for (let g = 0; g < indices.length - 1; g++) {
      const t1 = (indices[g] + 0.5) / BUILDING_COUNT;
      const t2 = (indices[g + 1] + 0.5) / BUILDING_COUNT;
      const tMid = (t1 + t2) / 2;
      const zMid = streetPath.getPointAt(tMid).z;
      bays.push({
        centerZ: zMid + zShift,
        side,
        depth: BAY_DEPTH,
        parallelLength,
        spaces,
      });
    }
  }

  addBaysForSide(leftIndices, -1, -STAGGER / 2);
  addBaysForSide(rightIndices, 1, +STAGGER / 2);

  return bays;
}

/**
 * Total outward offset applied to a given road edge (side) at Z, summing the
 * contribution of every bay on that side. Bays never overlap, so this is
 * effectively the single active bay's offset.
 */
function edgeOffsetForSide(
  z: number,
  side: -1 | 1,
  bays: Bay[]
): number {
  let maxOffset = 0;
  for (const bay of bays) {
    if (bay.side !== side) continue;
    const o = bayOffset(z, bay);
    if (o > maxOffset) maxOffset = o;
  }
  return maxOffset;
}

/**
 * Compute the TRUE ground surface Y at a given world position (x, z).
 *
 * This is the authoritative surface-height function the terrain mesh itself
 * consumes (TerrainPlatforms imports it from here). It lives in this module —
 * rather than in TerrainPlatforms — because it depends on the bay contour
 * (`bayOffset` / `getBays`) which this module owns; keeping it here avoids a
 * circular import (TerrainPlatforms already imports bays from RoadMarkings).
 *
 * The ground transitions smoothly from the sloped road elevation at the road
 * edge to a flat platform step height further from the road. The effective road
 * edge is pushed outward by the parking-bay bulge at this Z on this side, so the
 * parking pocket stays flat at road level and the ground does not ramp up into
 * it (which would occlude / z-fight the road-edge markings).
 */
export function getGroundY(
  x: number,
  z: number,
  streetPath: THREE.CatmullRomCurve3,
  bays: Bay[]
): number {
  // 1. Road surface Y at this Z position.
  const t = Math.max(0, Math.min(1, -z / ROAD_LENGTH));
  const roadY = streetPath.getPointAt(t).y;

  // 2. Platform (step) Y for the building this Z falls into.
  const buildingIndex = Math.floor((-z) / (ROAD_LENGTH / BUILDING_COUNT));
  const clampedIndex = Math.max(0, Math.min(BUILDING_COUNT - 1, buildingIndex));
  const platformT = (clampedIndex + 0.5) / BUILDING_COUNT;
  const platformY = streetPath.getPointAt(platformT).y;

  // 3. Lateral blend, accounting for the parking-bay bulge on this side.
  const side: -1 | 1 = x < 0 ? -1 : 1;
  let bulge = 0;
  for (const bay of bays) {
    if (bay.side !== side) continue;
    const o = bayOffset(z, bay);
    if (o > bulge) bulge = o;
  }
  const distFromRoadEdge = Math.abs(x) - (ROAD_HALF_WIDTH + bulge);

  if (distFromRoadEdge <= 0) return roadY; // still on the road / in the pocket
  if (distFromRoadEdge <= RAMP_LENGTH) {
    // Ramp zone: smooth interpolation using smoothstep.
    const blend = distFromRoadEdge / RAMP_LENGTH;
    const smoothBlend = blend * blend * (3 - 2 * blend);
    return roadY + (platformY - roadY) * smoothBlend;
  }
  // Platform zone: flat at platform height.
  return platformY;
}

/**
 * The shared marking material. Every marking is a flat surface-following strip
 * (a plane) nudged up by a small LINE_Y_OFFSET. A strong negative polygonOffset
 * combined with renderOrder keeps these flat decals firmly on top of the sloped
 * road without z-fighting — the standard decal approach. depthWrite/depthTest
 * stay on; DoubleSide so the strip renders regardless of winding.
 */
function makeMarkingMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: MARKING_COLOR,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    depthWrite: true,
    depthTest: true,
  });
}

/**
 * Build solid edge lines along both sides of the road as ONE continuous FLAT
 * QUAD STRIP per side (two edge-line meshes total).
 *
 * WHY NOT A TUBE: an earlier implementation swept a small square cross-section
 * along a `THREE.CatmullRomCurve3` into a `THREE.TubeGeometry`. A tube orients
 * its cross-section with a Frenet frame, which TWISTS/ROLLS wherever the curve
 * bends (the parking-bay ease). The square cross-section then rotates so a flat
 * face turns toward the camera as an extra white triangular sliver. We do not
 * want a rolling 3D tube — we want a flat line painted on the ground.
 *
 * THE FLAT QUAD STRIP (robust fix — flat, horizontal, no roll, no self-cross):
 *   1. Sample the edge centerline densely along Z every EDGE_SAMPLE_STEP m from
 *      z=0 to z=-ROAD_LENGTH, placing each sample at the bulged edge X (cx) and
 *      z (cz).
 *   2. Compute a HORIZONTAL tangent per sample from its XZ neighbours only
 *      (ignore Y): tangent = normalize((cx[i+1]-cx[i-1], cz[i+1]-cz[i-1])); use
 *      the one-sided neighbour at the ends. Because bayOffset is smooth (X moves
 *      at most ~0.6m per 0.5m step, no overshoot) this tangent varies smoothly —
 *      no sudden flips.
 *   3. The horizontal normal is n = (-tangentZ, tangentX). Build two rails at
 *      ±halfWidth along n, both at the SAME surfaceY sampled at the centerline,
 *      so every quad lies flat on the surface.
 *   4. Emit a triangle strip between the left and right rails: two triangles per
 *      consecutive sample pair. All vertex normals point straight up (0,1,0) —
 *      it is flat, and MeshBasicMaterial ignores lighting anyway.
 *
 * The result is a flat ribbon of constant LINE_WIDTH that follows the curve
 * horizontally and lies flat on the surface. It cannot roll (both rails at a
 * sample share the surface Y) and cannot self-cross (smooth centerline + smooth
 * horizontal normal at dense 0.5m sampling). One mesh per side, continuous.
 */
// Dense Z spacing used to sample each edge centerline (metres).
const EDGE_SAMPLE_STEP = 0.5;

function buildEdgeLines(
  streetPath: THREE.CatmullRomCurve3,
  bays: Bay[]
): THREE.Group {
  const group = new THREE.Group();

  const halfWidth = LINE_WIDTH / 2;

  const sides: Array<{ side: -1 | 1; baseX: number }> = [
    { side: -1, baseX: -(ROAD_HALF_WIDTH - LINE_WIDTH / 2) },
    { side: 1, baseX: +(ROAD_HALF_WIDTH - LINE_WIDTH / 2) },
  ];

  for (const { side, baseX } of sides) {
    // 1. Sample the edge centerline densely along Z (z = 0 .. -ROAD_LENGTH).
    // Store centerline (cx, cz) and the flat surface Y at that centerline.
    const cxs: number[] = [];
    const czs: number[] = [];
    const cys: number[] = [];
    const pushSample = (z: number): void => {
      const cx = baseX + side * edgeOffsetForSide(z, side, bays);
      const cy = getGroundY(cx, z, streetPath, bays) + LINE_Y_OFFSET;
      cxs.push(cx);
      czs.push(z);
      cys.push(cy);
    };
    for (let z = 0; z >= -ROAD_LENGTH; z -= EDGE_SAMPLE_STEP) {
      pushSample(z);
    }
    // Ensure the exact far end is included even if the step doesn't divide evenly.
    if (czs[czs.length - 1] > -ROAD_LENGTH + 1e-6) {
      pushSample(-ROAD_LENGTH);
    }

    const n = cxs.length;

    // 2 & 3. Build two rails offset by ±halfWidth along the HORIZONTAL normal.
    // Left rail L[i] and right rail R[i] both share surfaceY (flat quad).
    const leftRail: THREE.Vector3[] = [];
    const rightRail: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      // Horizontal tangent from XZ neighbours only (ignore Y).
      const iPrev = i > 0 ? i - 1 : i;
      const iNext = i < n - 1 ? i + 1 : i;
      let tx = cxs[iNext] - cxs[iPrev];
      let tz = czs[iNext] - czs[iPrev];
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen;
      tz /= tLen;
      // Horizontal normal perpendicular to tangent in the XZ plane.
      const nx = -tz;
      const nz = tx;
      const y = cys[i];
      leftRail.push(
        new THREE.Vector3(cxs[i] + nx * halfWidth, y, czs[i] + nz * halfWidth)
      );
      rightRail.push(
        new THREE.Vector3(cxs[i] - nx * halfWidth, y, czs[i] - nz * halfWidth)
      );
    }

    // 4. Build the triangle strip between the two rails.
    // Per consecutive pair (i, i+1): triangles (L[i], R[i], R[i+1]) and
    // (L[i], R[i+1], L[i+1]).
    const positions: number[] = [];
    const normals: number[] = [];
    const pushVert = (v: THREE.Vector3): void => {
      positions.push(v.x, v.y, v.z);
      normals.push(0, 1, 0);
    };
    for (let i = 0; i < n - 1; i++) {
      const l0 = leftRail[i];
      const r0 = rightRail[i];
      const l1 = leftRail[i + 1];
      const r1 = rightRail[i + 1];
      pushVert(l0);
      pushVert(r0);
      pushVert(r1);
      pushVert(l0);
      pushVert(r1);
      pushVert(l1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3)
    );
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, makeMarkingMaterial());
    mesh.name = `EdgeLine_${side === -1 ? "left" : "right"}`;
    group.add(mesh);
  }

  return group;
}

/**
 * Build dashed center line along the middle of the road.
 * Individual small planes at regular Z intervals. 1m dash / 1m gap.
 */
function buildCenterDashes(
  streetPath: THREE.CatmullRomCurve3,
  bays: Bay[]
): THREE.Group {
  const group = new THREE.Group();
  const material = makeMarkingMaterial();

  // Road spans Z from 0 to -500
  const zStart = -1;
  const zEnd = -499;
  let z = zStart;

  while (z > zEnd) {
    const dashEnd = Math.max(z - CENTER_DASH_LENGTH, zEnd);
    const dashCenter = (z + dashEnd) / 2;
    const dashLen = z - dashEnd;

    // Flat strip (LINE_WIDTH across X, dashLen along Z) laid flat on the road.
    const geometry = new THREE.PlaneGeometry(LINE_WIDTH, dashLen);
    geometry.rotateX(-Math.PI / 2);
    // Center dashes sit at x=0 on the true ground surface height at that (0, z).
    const y = getGroundY(0, dashCenter, streetPath, bays) + LINE_Y_OFFSET;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, y, dashCenter);
    group.add(mesh);

    z -= CENTER_DASH_LENGTH + CENTER_DASH_GAP;
  }

  return group;
}

/**
 * Build parallel parking markings for every bay.
 *
 * Per bay:
 *   - a DASHED road-side boundary line running PARALLEL to the road (along Z) at
 *     the road-side inner edge of the pocket, following the smooth bayOffset edge
 *     (40cm dash / 30cm gap);
 *   - short PERPENDICULAR tick dividers every 6.0m crossing from the outer bulge
 *     edge inward to the dashed boundary line, dividing the parallel spaces
 *     (also dashed 40cm / 30cm).
 */
function buildParkingBays(
  streetPath: THREE.CatmullRomCurve3,
  bays: Bay[]
): THREE.Group {
  const group = new THREE.Group();
  const material = makeMarkingMaterial();

  // The road-side (inner) edge of the parking pocket. The pocket lies between the
  // road-side boundary (near the normal road edge) and the outer bulge edge.
  const innerBaseX = ROAD_HALF_WIDTH - LINE_WIDTH / 2;

  for (const bay of bays) {
    const { side, centerZ, parallelLength } = bay;
    const halfLen = parallelLength / 2;
    const zLo = centerZ - halfLen;
    const zHi = centerZ + halfLen;
    // Full bulged region (flat zone + both ease zones): the dashed road-side
    // boundary line spans this so the entire pocket is marked (no empty tail).
    const zLoFull = centerZ - (halfLen + BAY_EASE_LENGTH);
    const zHiFull = centerZ + (halfLen + BAY_EASE_LENGTH);

    // --- Dashed road-side boundary line (parallel to road, along Z) ---
    // Sits at the road-side edge of the pocket, following the smooth bulge so it
    // eases outward with the pocket. The boundary lies at the base road edge X
    // (the inner side of the pocket) offset outward by the bay contour.
    let bz = zLoFull;
    while (bz < zHiFull) {
      const dashEnd = Math.min(bz + PARKING_DASH_LENGTH, zHiFull);
      const dashLen = dashEnd - bz;
      const dashCenterZ = (bz + dashEnd) / 2;
      // Road-side boundary line: a STRAIGHT dashed line at the normal road edge
      // (no bulge offset). It separates the parking lane (inside the outward
      // bulge) from the through-traffic lane. The solid OUTER edge line does the
      // bulging; this dashed line stays straight on the road side.
      const x = side * innerBaseX;

      // Flat strip (narrow across X, dashLen along Z) laid flat on the surface.
      const geo = new THREE.PlaneGeometry(LINE_WIDTH * 0.67, dashLen);
      geo.rotateX(-Math.PI / 2);
      // True ground surface height at this boundary dash's actual (x, z).
      const y = getGroundY(x, dashCenterZ, streetPath, bays) + LINE_Y_OFFSET;
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, dashCenterZ);
      group.add(m);

      bz += PARKING_DASH_LENGTH + PARKING_DASH_GAP;
    }

    // --- Perpendicular tick dividers every 6.0m ---
    // Each tick crosses from the road-side boundary outward to the outer bulge
    // edge (i.e. across the pocket depth), dashed 40cm / 30cm.
    for (let s = 0; s <= bay.spaces; s++) {
      const tickZ = zLo + s * PARKING_SPACE_LENGTH;
      if (tickZ > zHi + 1e-6) break;
      const offset = bayOffset(tickZ, bay);
      const innerX = side * innerBaseX; // road-side boundary end
      const outerX = side * (innerBaseX + offset); // outer bulge edge

      const xNear = Math.min(innerX, outerX);
      const xFar = Math.max(innerX, outerX);
      let xCursor = xNear;
      while (xCursor < xFar - 1e-6) {
        const segEnd = Math.min(xCursor + PARKING_DASH_LENGTH, xFar);
        const segLen = segEnd - xCursor;
        if (segLen <= 1e-6) break;
        const segCenterX = (xCursor + segEnd) / 2;

        // Flat strip: segLen across X (tick runs along X), narrow along Z.
        const geo = new THREE.PlaneGeometry(segLen, LINE_WIDTH * 0.67);
        geo.rotateX(-Math.PI / 2);
        // True ground surface height at the tick segment's actual (x, z) — ticks
        // extend outward into the bay pocket/ramp region where the surface
        // differs from road Y.
        const y = getGroundY(segCenterX, tickZ, streetPath, bays) + LINE_Y_OFFSET;
        const m = new THREE.Mesh(geo, material);
        m.position.set(segCenterX, y, tickZ);
        group.add(m);

        xCursor += PARKING_DASH_LENGTH + PARKING_DASH_GAP;
      }
    }
  }

  return group;
}

/**
 * Build all road markings: edge lines, center dashes, and parking bays.
 */
export function buildRoadMarkings(
  streetPath: THREE.CatmullRomCurve3
): THREE.Group {
  const group = new THREE.Group();
  group.name = "RoadMarkings";

  const bays = getBays(streetPath);

  group.add(buildEdgeLines(streetPath, bays));
  group.add(buildCenterDashes(streetPath, bays));
  group.add(buildParkingBays(streetPath, bays));

  // Draw all markings AFTER the road so the depth-buffer ordering (together
  // with polygonOffset on the materials) keeps them on top of the sloped road.
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.renderOrder = 1;
  });

  return group;
}
