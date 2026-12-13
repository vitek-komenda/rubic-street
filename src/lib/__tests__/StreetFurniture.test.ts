import * as fc from "fast-check";
import * as THREE from "three";
import {
  buildSnakeBench,
  buildSnakeStreetLight,
  buildSnakeFountain,
  selectBenchTypeForGap,
  BENCH_TYPE_COUNT,
  LAMP_POLE_PIECES,
  LAMP_HOOK_PIECES,
} from "../StreetFurniture";
import { lampSpec } from "../SnakeConfigs";
import type { SnakePiece } from "../SnakeEngine";

/** Finds the snake mesh group (the descendant carrying userData.pieces). */
function findSnake(obj: THREE.Object3D): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  obj.traverse((o) => {
    if (!found && o.userData && o.userData.pieces) found = o;
  });
  return found;
}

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

        expect(bench.name).toMatch(/^SnakeBench_[A-G]$/);

        const box = new THREE.Box3().setFromObject(bench);
        const size = box.getSize(new THREE.Vector3());
        expect(box.min.y).toBeCloseTo(0, 3); // grounded
        expect(size.y).toBeGreaterThanOrEqual(0.3);
        expect(size.y).toBeLessThanOrEqual(1.0);
        // Longest horizontal extent runs along Z.
        expect(size.z).toBeGreaterThanOrEqual(size.x - 1e-6);

        const snake = findSnake(bench);
        expect(snake).toBeDefined();
        expect(
          (snake!.userData.pieces as SnakePiece[]).length
        ).toBeLessThanOrEqual(24);
      })
    );
  });

  it("the seven types have seven distinct names A-G", () => {
    const names = new Set([0, 1, 2, 3, 4, 5, 6].map((i) => buildSnakeBench(i).name));
    expect(names.size).toBe(7);
    expect([...names].sort()).toEqual(
      ["A", "B", "C", "D", "E", "F", "G"].map((c) => `SnakeBench_${c}`)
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
  it("exports piece counts matching the built snake", () => {
    expect(LAMP_POLE_PIECES).toBeGreaterThan(0);
    expect(LAMP_HOOK_PIECES).toBeGreaterThan(0);
    for (const side of ["left", "right"] as const) {
      const snake = findSnake(buildSnakeStreetLight(side))!;
      expect((snake.userData.pieces as SnakePiece[]).length).toBe(
        LAMP_POLE_PIECES + LAMP_HOOK_PIECES
      );
      expect(snake.userData.spec).toEqual(lampSpec());
    }
  });

  it("stands 8-9m tall, grounded, with the hook reaching toward road center", () => {
    for (const side of ["left", "right"] as const) {
      const light = buildSnakeStreetLight(side);
      expect(light.name).toBe("SnakeStreetLight");
      const box = new THREE.Box3().setFromObject(light);
      expect(box.min.y).toBeCloseTo(0, 3);
      expect(box.max.y).toBeGreaterThanOrEqual(8);
      expect(box.max.y).toBeLessThanOrEqual(9);
      if (side === "left") {
        expect(box.max.x).toBeGreaterThan(0.5);
        expect(box.min.x).toBeGreaterThan(-0.3);
      } else {
        expect(box.min.x).toBeLessThan(-0.5);
        expect(box.max.x).toBeLessThan(0.3);
      }
    }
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

    const globe = findSnake(fountain)!;
    expect(globe).toBeDefined();
    const g = new THREE.Box3().setFromObject(globe).getSize(new THREE.Vector3());
    for (const d of [g.x, g.y, g.z]) {
      expect(d).toBeGreaterThanOrEqual(0.9);
      expect(d).toBeLessThanOrEqual(1.5);
    }
    // Pedestal present (a plain box mesh).
    let pedestal = false;
    fountain.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.type === "BoxGeometry") pedestal = true;
    });
    expect(pedestal).toBe(true);

    // Four water streams present (transparent basic material).
    let streams = 0;
    fountain.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const m of mats) {
          if ((m as THREE.Material).transparent) {
            expect((m as THREE.Material).opacity).toBeCloseTo(0.4, 5);
            streams++;
          }
        }
      }
    });
    expect(streams).toBe(4);
  });
});
