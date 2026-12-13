import * as THREE from "three";
import { getBays, bayOffset } from "../RoadMarkings";
import { buildTerrainPlatforms } from "../TerrainPlatforms";

// Feature: rubics-street — terrain ground inner edge retreats to the bulged road edge

const ROAD_HALF_WIDTH = 7;
const BAY_DEPTH = 2.5;

/**
 * A representative street path matching SceneBuilder's curve so getBays produces
 * realistic bay centers.
 */
function makeStreetPath(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 16, -166),
    new THREE.Vector3(0, 33, -333),
    new THREE.Vector3(0, 50, -500),
  ]);
}

/**
 * Minimum |X| across all vertices of the given side's ground mesh whose Z lies
 * within `tol` of `targetZ`. This is the mesh's inner (road-side) edge at that Z.
 */
function minAbsXNearZ(
  mesh: THREE.Mesh,
  targetZ: number,
  tol: number
): number {
  const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
  let min = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (Math.abs(z - targetZ) > tol) continue;
    const ax = Math.abs(pos.getX(i));
    if (ax < min) min = ax;
  }
  return min;
}

describe("Terrain ground inner edge follows the bulged road edge", () => {
  it("retreats to ~ROAD_HALF_WIDTH + BAY_DEPTH at a bay center, and stays ~ROAD_HALF_WIDTH on a straight section", () => {
    const path = makeStreetPath();
    const bays = getBays(path);
    const group = buildTerrainPlatforms(path);

    const left = group.children.find((c) => c.name === "Ground_left") as THREE.Mesh;
    const right = group.children.find((c) => c.name === "Ground_right") as THREE.Mesh;
    expect(left.isMesh).toBe(true);
    expect(right.isMesh).toBe(true);

    // Pick a bay and confirm the same-side ground mesh's inner edge has retreated
    // outward to hug the fully-bulged road edge at the bay center.
    const bay = bays[0];
    const mesh = bay.side === -1 ? left : right;
    // Verify the bay is at full depth at its center (sanity on the contour).
    expect(bayOffset(bay.centerZ, bay)).toBeCloseTo(BAY_DEPTH, 6);

    // The Z sampling spacing is 500 / 200 = 2.5m; use a tolerance under half that.
    const innerAtBay = minAbsXNearZ(mesh, bay.centerZ, 1.2);
    // Inner edge should be ~ ROAD_HALF_WIDTH + BAY_DEPTH (minus the 2cm overlap).
    expect(innerAtBay).toBeGreaterThan(ROAD_HALF_WIDTH + BAY_DEPTH - 0.15);
    expect(innerAtBay).toBeLessThan(ROAD_HALF_WIDTH + BAY_DEPTH + 0.05);

    // Find a Z that is straight (no bay on this side): well away from every
    // same-side bay's bulge region.
    const sideBays = bays.filter((b) => b.side === bay.side);
    let straightZ = -5; // near the downhill end, before the first bay
    for (let z = -5; z > -495; z -= 1) {
      const anyBulge = sideBays.some((b) => bayOffset(z, b) > 1e-6);
      if (!anyBulge) {
        straightZ = z;
        break;
      }
    }
    const innerStraight = minAbsXNearZ(mesh, straightZ, 1.2);
    // On a straight section the inner edge stays at ROAD_HALF_WIDTH (minus the
    // tiny overlap epsilon).
    expect(innerStraight).toBeGreaterThan(ROAD_HALF_WIDTH - 0.05);
    expect(innerStraight).toBeLessThan(ROAD_HALF_WIDTH + 0.05);
  });

  it("builds both ground meshes with valid non-empty position + color attributes and an index", () => {
    const path = makeStreetPath();
    const group = buildTerrainPlatforms(path);
    for (const name of ["Ground_left", "Ground_right"]) {
      const mesh = group.children.find((c) => c.name === name) as THREE.Mesh;
      expect(mesh.isMesh).toBe(true);
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const col = mesh.geometry.attributes.color as THREE.BufferAttribute;
      expect(pos).toBeDefined();
      expect(col).toBeDefined();
      expect(pos.count).toBeGreaterThan(0);
      // One color per position vertex.
      expect(col.count).toBe(pos.count);
      // A proper triangulated surface: index present and a multiple of 3.
      const index = mesh.geometry.getIndex();
      expect(index).not.toBeNull();
      expect(index!.count).toBeGreaterThan(0);
      expect(index!.count % 3).toBe(0);
    }
  });

  it("has no NaN positions (watertight-ish grid)", () => {
    const path = makeStreetPath();
    const group = buildTerrainPlatforms(path);
    for (const name of ["Ground_left", "Ground_right"]) {
      const mesh = group.children.find((c) => c.name === name) as THREE.Mesh;
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        expect(Number.isFinite(pos.getX(i))).toBe(true);
        expect(Number.isFinite(pos.getY(i))).toBe(true);
        expect(Number.isFinite(pos.getZ(i))).toBe(true);
      }
    }
  });

  it("inner-edge vertices inside a bay ease ramp trace the bayOffset contour (dense aligned Z sampling)", () => {
    const path = makeStreetPath();
    const bays = getBays(path);
    const group = buildTerrainPlatforms(path);
    const left = group.children.find((c) => c.name === "Ground_left") as THREE.Mesh;
    const right = group.children.find((c) => c.name === "Ground_right") as THREE.Mesh;

    const BAY_EASE_LENGTH = 3;
    const bay = bays[0];
    const mesh = bay.side === -1 ? left : right;
    const half = bay.parallelLength / 2; // 15

    // Pick a Z strictly INSIDE the ease-out ramp (between parallel end and the
    // outer end), where bayOffset is partway between full depth and 0. With the
    // old coarse 2.5m grid, no vertex lands here so the inner edge would NOT
    // match the contour — this assertion fails on the old sampling.
    const easeZ = bay.centerZ - (half + BAY_EASE_LENGTH / 2); // midpoint of ease ramp
    const expectedOffset = bayOffset(easeZ, bay);
    // Sanity: the chosen Z is genuinely partway up the ramp (not full, not zero).
    expect(expectedOffset).toBeGreaterThan(0.1);
    expect(expectedOffset).toBeLessThan(BAY_DEPTH - 0.1);

    // Find the inner-edge (minimum |X|) vertex whose Z is closest to easeZ.
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    let bestDz = Infinity;
    let nearestZ = NaN;
    for (let i = 0; i < pos.count; i++) {
      const dz = Math.abs(pos.getZ(i) - easeZ);
      if (dz < bestDz) {
        bestDz = dz;
        nearestZ = pos.getZ(i);
      }
    }
    // A mesh row should land very close to our ease-midpoint Z (dense sampling).
    expect(bestDz).toBeLessThan(0.3);

    // At that nearest row, the inner edge |X| must equal the exact retreated
    // contour: ROAD_HALF_WIDTH + bayOffset(nearestZ, bay) - EDGE_OVERLAP.
    const innerAbsX = minAbsXNearZ(mesh, nearestZ, 0.05);
    const EDGE_OVERLAP = 0.02;
    const expectedInner =
      ROAD_HALF_WIDTH + bayOffset(nearestZ, bay) - EDGE_OVERLAP;
    expect(innerAbsX).toBeCloseTo(expectedInner, 2);
  });

  it("keeps the outer edge fixed at GROUND_OUTER_X (200) on both sides", () => {
    const path = makeStreetPath();
    const group = buildTerrainPlatforms(path);
    for (const name of ["Ground_left", "Ground_right"]) {
      const mesh = group.children.find((c) => c.name === name) as THREE.Mesh;
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      let maxAbsX = 0;
      for (let i = 0; i < pos.count; i++) {
        maxAbsX = Math.max(maxAbsX, Math.abs(pos.getX(i)));
      }
      expect(maxAbsX).toBeCloseTo(200, 4);
    }
  });
});
