import * as fc from "fast-check";
import * as THREE from "three";
import {
  buildSnakeBench,
  buildSnakeStreetLight,
  buildSnakeFountain,
  selectBenchTypeForGap,
  BENCH_TYPE_COUNT,
  LIGHT_POLE_CUBES,
  LIGHT_HOOK_CUBES,
} from "../StreetFurniture";

// Feature: rubics-street, Property: All seven bench types constructible and used
// Feature: rubics-street, Property: Street light is ~8-9m tall with a 2-prism horizontal hook

/** Returns the world-space bounding-box size of an Object3D. */
function sizeOf(obj: THREE.Object3D): THREE.Vector3 {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  return size;
}

/** Returns true if a THREE.Color is grayscale (R = G = B). */
function isGrayscale(color: THREE.Color): boolean {
  return (
    Math.abs(color.r - color.g) < 1e-6 && Math.abs(color.g - color.b) < 1e-6
  );
}

/** Collect all MeshLambertMaterial / MeshBasicMaterial colors under an object. */
function collectColors(obj: THREE.Object3D): THREE.Color[] {
  const colors: THREE.Color[] = [];
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const c = (m as THREE.MeshLambertMaterial).color;
      if (c) colors.push(c);
    }
  });
  return colors;
}

/**
 * Property: All seven bench types are constructible and used.
 *
 * For any type index 0–6, `buildSnakeBench` returns a valid non-empty group;
 * the gap-length selector covers all seven types across the range of gap
 * lengths; and bench bounding-box height stays within realistic bounds.
 *
 * Validates: Requirements 10.1, 10.3, 11.11
 */
describe("Property: All seven bench types constructible and used", () => {
  it("there are exactly 7 bench types", () => {
    expect(BENCH_TYPE_COUNT).toBe(7);
  });

  it("every type index 0-6 builds a non-empty group of a realistic height", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), (typeIndex) => {
        const bench = buildSnakeBench(typeIndex);

        // Non-empty group.
        expect(bench).toBeInstanceOf(THREE.Group);
        expect(bench.children.length).toBeGreaterThan(0);

        // Named SnakeBench_<A..G>.
        expect(bench.name).toMatch(/^SnakeBench_[A-G]$/);

        // Realistic proportions: seat ≈ 0.45m; backrest/trough types reach
        // ~0.9–1.35m. Overall height stays well under 1.5m and grounded at y≈0.
        const box = new THREE.Box3().setFromObject(bench);
        const size = new THREE.Vector3();
        box.getSize(size);
        expect(size.y).toBeGreaterThan(0.4); // at least one module tall
        expect(size.y).toBeLessThanOrEqual(1.5);
        expect(box.min.y).toBeGreaterThanOrEqual(-1e-6); // rests on the ground

        // Longest horizontal axis runs along Z (parallel to the street).
        expect(size.z).toBeGreaterThanOrEqual(size.x - 1e-6);
      })
    );
  });

  it("index wraps so callers can cycle across all types", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1000 }), (i) => {
        const wrapped = buildSnakeBench(i);
        const direct = buildSnakeBench(i % BENCH_TYPE_COUNT);
        expect(wrapped.name).toBe(direct.name);
      })
    );
  });

  it("gap selector returns an index in [0,6] and stays banded", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 60, noNaN: true }), (gap) => {
        const idx = selectBenchTypeForGap(gap);
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(idx).toBeLessThanOrEqual(6);
        // Long gaps favour the seatable types (A–D = 0–3); short gaps favour
        // the compact types (E–G = 4–6).
        if (gap >= 8) {
          expect(idx).toBeLessThanOrEqual(3);
        } else {
          expect(idx).toBeGreaterThanOrEqual(4);
        }
      })
    );
  });

  it("gap selector covers all seven types across a range of gap lengths", () => {
    const seen = new Set<number>();
    for (let g = 0; g <= 40; g++) seen.add(selectBenchTypeForGap(g));
    expect([...seen].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

/**
 * Property: Street light is ~8–9m tall with a 2-prism horizontal hook.
 *
 * For any side, the built light's vertical extent ≈ 8–9m, built on the true
 * 0.45m module with NO group scaling using the alternating-apex triangular-
 * prism chain (a straight vertical run of ~18–20 prisms base-to-base along Y)
 * with a 2-prism horizontal hook head, the arm points toward road center, and
 * every material along the pole is grayscale.
 *
 * Validates: Requirements 10.2, 10.4, 10.7, 10.9, 10.11
 */
describe("Property: Street light is ~8-9m tall with a 2-prism horizontal hook", () => {
  it("uses an honest 0.45m prism chain (~18-20 prisms, 2-prism hook)", () => {
    // Built on the TRUE 0.45m module with NO group scaling, the pole is a
    // straight vertical CHAIN of triangular prisms base-to-base along Y
    // (design.md → Snake_Street_Light). A prism advances a full 0.45m (its base
    // edge), so ~18–20 prisms reach ~8–9m.
    expect(LIGHT_POLE_CUBES).toBeGreaterThanOrEqual(18);
    expect(LIGHT_POLE_CUBES).toBeLessThanOrEqual(20);
    // The hook head is a short horizontal run: its inner prism sits on the pole
    // top and the rest cantilevers out, forming a connected ⌐ cane head.
    expect(LIGHT_HOOK_CUBES).toBe(2);
    // ~19 prisms × 0.45m lands the pole height inside [8, 9]m.
    expect(LIGHT_POLE_CUBES * 0.45).toBeGreaterThanOrEqual(8);
    expect(LIGHT_POLE_CUBES * 0.45).toBeLessThanOrEqual(9);
  });

  it("stands ~8-9m tall with a horizontal arm reaching toward road center", () => {
    for (const side of ["left", "right"] as const) {
      const light = buildSnakeStreetLight(side);

      // Non-empty and correctly named.
      expect(light.name).toBe("SnakeStreetLight");
      expect(light.children.length).toBeGreaterThan(0);

      const box = new THREE.Box3().setFromObject(light);
      const size = new THREE.Vector3();
      box.getSize(size);

      // Vertical extent ≈ 8–9m, base at ground.
      expect(size.y).toBeGreaterThanOrEqual(8);
      expect(size.y).toBeLessThanOrEqual(9);
      expect(box.min.y).toBeGreaterThanOrEqual(-1e-3);

      // The pole is far taller than it is wide (a slender column with a short
      // cantilever arm, not a bushy blob).
      expect(size.y).toBeGreaterThan(size.x * 2);
      expect(size.y).toBeGreaterThan(size.z * 2);

      // The horizontal arm reaches toward road center: left-side lights extend
      // toward +X, right-side lights toward −X.
      if (side === "left") {
        expect(box.max.x).toBeGreaterThan(0.5);
      } else {
        expect(box.min.x).toBeLessThan(-0.5);
      }
    }
  });

  it("FIX A: the hook is CONNECTED to the pole top (no floating gap)", () => {
    // Regression guard for the previously floating hook. The street light is a
    // wrapper → inner → [pole group, hook group]. Each group is an
    // alternating-apex prism chain (many prism meshes). Build on the LEFT side
    // so no mirroring rotation reorients the parts, then compute each group's
    // world-space bounding box and confirm the hook rests flush on the pole top
    // and its inner end touches the pole rather than floating in a gap.
    const light = buildSnakeStreetLight("left");

    // Collect the two prism-chain groups (pole + hook) that hold prism meshes.
    const groups: THREE.Object3D[] = [];
    light.traverse((o) => {
      const hasMeshChild = o.children.some((c) => (c as THREE.Mesh).isMesh);
      if (o.type === "Group" && hasMeshChild) groups.push(o);
    });
    expect(groups.length).toBe(2);

    const boxes = groups.map((g) => new THREE.Box3().setFromObject(g));
    // The taller box is the pole; the other is the hook.
    const pole =
      boxes[0].max.y - boxes[0].min.y >= boxes[1].max.y - boxes[1].min.y
        ? boxes[0]
        : boxes[1];
    const hook = pole === boxes[0] ? boxes[1] : boxes[0];

    // 1) No vertical gap: the hook's BOTTOM meets the pole's TOP (distance ~0).
    const verticalGap = Math.abs(hook.min.y - pole.max.y);
    expect(verticalGap).toBeLessThan(1e-6);

    // 2) The inner end of the hook is adjacent to the pole (shared/overlapping
    //    footprint in X) — NOT separated by a gap. The hook's inner face sits at
    //    or inside the pole's X span, so the distance from the hook's inner edge
    //    to the pole is ~0.
    const innerGapX = Math.max(0, hook.min.x - pole.max.x);
    expect(innerGapX).toBeLessThan(1e-6);
    // The hook actually cantilevers outward past the pole (a real hook, not just
    // a taller pole).
    expect(hook.max.x).toBeGreaterThan(pole.max.x + 1e-6);

    // 3) The Z footprints coincide (the hook sits squarely on the pole top).
    expect(Math.abs(hook.min.z - pole.min.z)).toBeLessThan(1e-6);
    expect(Math.abs(hook.max.z - pole.max.z)).toBeLessThan(1e-6);
  });

  it("renders every pole material in grayscale (visible dark/light seam)", () => {
    const light = buildSnakeStreetLight("left");
    const colors = collectColors(light);
    expect(colors.length).toBeGreaterThan(0);
    for (const c of colors) {
      expect(isGrayscale(c)).toBe(true);
    }
    // At least two distinct luminance levels (the dark/light diamond seam).
    const hexes = new Set(colors.map((c) => c.getHex()));
    expect(hexes.size).toBeGreaterThanOrEqual(2);
  });
});

/**
 * Fountain sanity: the 24-segment ball is scaled to a realistic ~0.9m globe on
 * a pedestal with four grayscale water streams.
 */
describe("Fountain uses the ball config at a realistic scale", () => {
  it("builds a realistic-sized fountain with grayscale materials", () => {
    const fountain = buildSnakeFountain();
    expect(fountain.name).toBe("SnakeFountain");

    const size = sizeOf(fountain);
    // Sensible fountain footprint/height (~1.3–1.8m tall, ≤ ~1.6m wide).
    expect(size.y).toBeGreaterThan(1);
    expect(size.y).toBeLessThanOrEqual(2);
    expect(size.x).toBeLessThanOrEqual(1.8);

    // Four water streams present (transparent basic material).
    let streams = 0;
    fountain.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const m of mats) {
          if ((m as THREE.Material).transparent) streams++;
        }
      }
    });
    expect(streams).toBe(4);
  });
});
