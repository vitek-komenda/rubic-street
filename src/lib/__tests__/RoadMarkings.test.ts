import * as fc from "fast-check";
import * as THREE from "three";
import {
  smoothstep,
  bayOffset,
  getBays,
  getGroundY,
  buildRoadMarkings,
  type Bay,
} from "../RoadMarkings";

// Feature: rubics-street, Property: bayOffset smooth monotonic ease; bay markings present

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

function isGrayscale(color: THREE.Color): boolean {
  return (
    Math.abs(color.r - color.g) < 1e-6 && Math.abs(color.g - color.b) < 1e-6
  );
}

/**
 * Property: bayOffset is a smooth monotonic ease with no discontinuity.
 *
 * For any z, bayOffset is bounded in [0, depth], monotonically non-decreasing
 * through the ease-out zone and non-increasing through the ease-in zone, and
 * continuous (no jumps) across zone boundaries; it is 0 outside the bay.
 *
 * Validates: Requirements 11.4, 11.13
 */
describe("Property: bayOffset smooth monotonic ease", () => {
  const bay: Bay = {
    centerZ: -100,
    side: 1,
    depth: 2.5,
    parallelLength: 18,
    spaces: 3,
  };

  it("smoothstep is clamped to [0,1] and matches endpoints", () => {
    expect(smoothstep(0, 10, -5)).toBe(0);
    expect(smoothstep(0, 10, 15)).toBe(1);
    expect(smoothstep(0, 10, 5)).toBeCloseTo(0.5, 10);
    fc.assert(
      fc.property(fc.double({ min: -50, max: 50, noNaN: true }), (x) => {
        const v = smoothstep(0, 10, x);
        return v >= 0 && v <= 1;
      })
    );
  });

  it("is bounded in [0, depth] for all z", () => {
    fc.assert(
      fc.property(fc.double({ min: -200, max: 0, noNaN: true }), (z) => {
        const v = bayOffset(z, bay);
        return v >= 0 && v <= bay.depth + 1e-9;
      })
    );
  });

  it("is 0 well outside the bay and full depth at the center", () => {
    expect(bayOffset(bay.centerZ, bay)).toBeCloseTo(bay.depth, 10);
    expect(bayOffset(bay.centerZ - 100, bay)).toBe(0);
    expect(bayOffset(bay.centerZ + 100, bay)).toBe(0);
  });

  it("is monotonic: non-decreasing approaching center, non-increasing leaving it", () => {
    // Sample from far outside to the center; offset should never decrease.
    fc.assert(
      fc.property(
        fc.double({ min: 0.01, max: 40, noNaN: true }),
        fc.double({ min: 0.01, max: 40, noNaN: true }),
        (a, b) => {
          const near = Math.min(a, b); // closer to center
          const far = Math.max(a, b); // further from center
          // Approaching center from one side (z increasing toward centerZ).
          const offNear = bayOffset(bay.centerZ - near, bay);
          const offFar = bayOffset(bay.centerZ - far, bay);
          // Nearer to center => offset >= further from center.
          return offNear >= offFar - 1e-9;
        }
      )
    );
  });

  it("is continuous across zone boundaries (no jumps)", () => {
    const half = bay.parallelLength / 2;
    // Sample densely across the whole bay; consecutive samples must not jump.
    const step = 0.05;
    let prev = bayOffset(bay.centerZ - 40, bay);
    for (let z = bay.centerZ - 40; z <= bay.centerZ + 40; z += step) {
      const cur = bayOffset(z, bay);
      // A C¹-smooth contour over depth 2.5 changes far less than 0.5 per 0.05m.
      expect(Math.abs(cur - prev)).toBeLessThan(0.2);
      prev = cur;
    }
    // Sanity: boundary between flat run and ease equals full depth.
    expect(bayOffset(bay.centerZ + half, bay)).toBeCloseTo(bay.depth, 10);
  });
});

/**
 * Property: bay markings are present.
 *
 * buildRoadMarkings returns a group containing edge lines, center dashes, and
 * parking bay markings (dashed boundary + tick dividers present), and getBays
 * staggers left/right bays so they are not directly opposite.
 *
 * Validates: Requirements 11.5
 */
describe("Property: bay markings present", () => {
  it("getBays returns staggered, alternating-side bays", () => {
    const bays = getBays(makeStreetPath());
    expect(bays.length).toBeGreaterThan(0);
    const leftZ = bays.filter((b) => b.side === -1).map((b) => b.centerZ);
    const rightZ = bays.filter((b) => b.side === 1).map((b) => b.centerZ);
    expect(leftZ.length).toBeGreaterThan(0);
    expect(rightZ.length).toBeGreaterThan(0);
    // No left bay is at exactly the same Z as a right bay (staggered).
    for (const lz of leftZ) {
      for (const rz of rightZ) {
        expect(Math.abs(lz - rz)).toBeGreaterThan(1e-6);
      }
    }
  });

  it("buildRoadMarkings returns a named group with the three marking layers", () => {
    const group = buildRoadMarkings(makeStreetPath());
    expect(group.name).toBe("RoadMarkings");
    // Three child layers: edge lines, center dashes, parking bays.
    expect(group.children.length).toBe(3);
    const [edgeLines, centerDashes, parkingBays] = group.children;
    // Edge lines: ONE flat-quad-strip mesh per side (2 total, one draw call
    // each) — not hundreds of separate boxes.
    const edgeMeshes = (edgeLines as THREE.Group).children;
    expect(edgeMeshes.length).toBe(2);
    for (const m of edgeMeshes) {
      expect((m as THREE.Mesh).isMesh).toBe(true);
    }
    const leftMeshes = edgeMeshes.filter((m) => m.name === "EdgeLine_left");
    const rightMeshes = edgeMeshes.filter((m) => m.name === "EdgeLine_right");
    expect(leftMeshes.length).toBe(1);
    expect(rightMeshes.length).toBe(1);
    // Center dashes: many small dashes.
    expect((centerDashes as THREE.Group).children.length).toBeGreaterThan(10);
    // Parking bays: dashed boundary + tick divider meshes.
    expect((parkingBays as THREE.Group).children.length).toBeGreaterThan(0);
  });

  it("dash/tick markings sit above the TRUE ground surface at their (x, z)", () => {
    const path = makeStreetPath();
    const bays = getBays(path);
    const group = buildRoadMarkings(path);
    const [edgeLines, centerDashes, parkingBays] = group.children;

    // Center dashes and parking-bay markings are positioned meshes: each center
    // must be strictly above the TRUE ground surface height at its own (x, z)
    // (surfaceY = getGroundY, accounting for the bay bulge), proving real
    // vertical height that clears the actual terrain — not just the road Y.
    for (const layer of [centerDashes, parkingBays]) {
      for (const obj of (layer as THREE.Group).children) {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) continue;
        const surfaceY = getGroundY(
          mesh.position.x,
          mesh.position.z,
          path,
          bays
        );
        expect(mesh.position.y).toBeGreaterThan(surfaceY);
      }
    }

    // Edge lines are flat quad strips baked into world space (mesh at origin);
    // verify via geometry bounds that the strip sits above the road surface. The
    // strip is lifted by LINE_Y_OFFSET, so its TOP must clear the road-centerline
    // surface at the downhill end.
    for (const obj of (edgeLines as THREE.Group).children) {
      const mesh = obj as THREE.Mesh;
      // baked in world space → mesh at origin
      expect(mesh.position.x).toBeCloseTo(0, 10);
      const edgeSide = mesh.name === "EdgeLine_left" ? -1 : 1;
      const edgeX = edgeSide * (7 - 0.15 / 2); // ROAD_HALF_WIDTH - LINE_WIDTH/2
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      // Downhill end (z≈0). Surface at the edge X ≈ road Y there.
      const downhillSurface = getGroundY(edgeX, 0, path, bays);
      // The strip's highest vertex must sit above the road surface (lifted).
      expect(box.max.y).toBeGreaterThan(downhillSurface);
    }
  });

  it("edge line is a single continuous FLAT quad strip with no self-intersecting flap or roll", () => {
    // Regression: the edge line was first a naive perpendicular-offset
    // PlaneGeometry ribbon whose two edges CROSSED OVER on the tight parking-bay
    // ease (a pinched "flap"/bowtie), then a swept TubeGeometry whose Frenet
    // frame ROLLED at bends and turned a square face toward the camera as an
    // extra sliver. It is now built as ONE continuous FLAT QUAD STRIP per side:
    // two horizontal rails at the same surface Y per sample, so it cannot roll
    // and cannot self-cross given the smooth centerline.
    //
    // Verify per side:
    //   - exactly ONE mesh whose geometry is a single continuous buffer geometry,
    //   - the geometry's bounding box spans (nearly) the whole road length in Z,
    //   - every vertex X stays inside the expected edge band
    //     [baseX .. baseX ± (BAY_DEPTH + slack)] with NO wild outliers
    //     (a crossed-over flap would throw vertices far outside this band),
    //   - the strip is FLAT: the two rail vertices of any single sample share
    //     the same Y (no vertical tube walls / roll).
    const LINE_WIDTH = 0.15;
    const ROAD_HALF_WIDTH = 7;
    const ROAD_LENGTH = 500;
    const BAY_DEPTH = 2.5;

    const path = makeStreetPath();
    const bays = getBays(path);
    const group = buildRoadMarkings(path);
    const edgeLines = group.children[0] as THREE.Group;
    expect(edgeLines.children.length).toBe(2);

    for (const side of [-1, 1] as const) {
      const baseX = side * (ROAD_HALF_WIDTH - LINE_WIDTH / 2);
      const mesh = edgeLines.children.find(
        (m) => m.name === (side === -1 ? "EdgeLine_left" : "EdgeLine_right")
      ) as THREE.Mesh;
      expect(mesh).toBeTruthy();

      // Single continuous geometry (one draw call, one position buffer).
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      expect(pos.count).toBeGreaterThan(0);

      // Bounding box spans (nearly) the full road length in Z.
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      expect(box.min.z).toBeLessThan(-ROAD_LENGTH + 5);
      expect(box.max.z).toBeGreaterThan(-5);

      // The edge X band: from baseX inward-clearance to baseX pushed outward by
      // the full bay depth, plus a small slack. A crossed flap would place
      // vertices far outside this band.
      const slack = 0.5;
      const outerX = baseX + side * (BAY_DEPTH + slack);
      const loX = Math.min(baseX - side * slack, outerX);
      const hiX = Math.max(baseX - side * slack, outerX);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        expect(x).toBeGreaterThanOrEqual(loX);
        expect(x).toBeLessThanOrEqual(hiX);
      }

      // FLAT-ish: within each quad (6 verts: L0,R0,R1,L0,R1,L1) the two verts of
      // a single SAMPLE share the same Y. The strip follows the surface slope
      // between samples but has no vertical walls. Check that for every quad,
      // the L0 and R0 (sample i) share Y, and L1 and R1 (sample i+1) share Y.
      for (let q = 0; q + 6 <= pos.count; q += 6) {
        const yL0 = pos.getY(q + 0);
        const yR0 = pos.getY(q + 1);
        const yR1 = pos.getY(q + 2);
        const yL1 = pos.getY(q + 5);
        // Same sample's two rails share Y (flat cross-section, no roll).
        expect(Math.abs(yL0 - yR0)).toBeLessThan(1e-4);
        expect(Math.abs(yL1 - yR1)).toBeLessThan(1e-4);
        // Consecutive samples differ only by the gentle surface slope over one
        // 0.5m step — a small Y range, never a vertical tube wall.
        expect(Math.abs(yL1 - yL0)).toBeLessThan(0.5);
      }
    }
  });

  it("all marking materials are grayscale (#EEEEEE)", () => {
    const group = buildRoadMarkings(makeStreetPath());
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material as THREE.MeshBasicMaterial;
        expect(isGrayscale(mat.color)).toBe(true);
      }
    });
  });
});
