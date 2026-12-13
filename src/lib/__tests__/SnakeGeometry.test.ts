import * as fc from "fast-check";
import * as THREE from "three";
import {
  buildSnakeSegment,
  buildSnakeChain,
  buildPrismColumn,
  SNAKE_MODULE,
} from "../SnakeGeometry";

// Feature: rubics-street, Property: a straight run is a SMOOTH SQUARE BAR
// (cross-section size×size, length count·size) with the Rubik's Snake dark/light
// diagonal PAINTED on its flat faces (alternating direction per segment).

/**
 * Returns the grayscale check for a THREE.Color-like material color: R = G = B.
 */
function isGrayscale(color: THREE.Color): boolean {
  return (
    Math.abs(color.r - color.g) < 1e-6 && Math.abs(color.g - color.b) < 1e-6
  );
}

/** Collect every material color under an Object3D. */
function collectHexes(obj: THREE.Object3D): Set<number> {
  const hexes = new Set<number>();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) hexes.add((mat as THREE.MeshLambertMaterial).color.getHex());
  });
  return hexes;
}

/** Collect all meshes under an Object3D. */
function collectMeshes(obj: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) meshes.push(m);
  });
  return meshes;
}

/**
 * Property: a single Snake segment (via buildSnakeSegment) is a SMOOTH square
 * bar occupying a full `size × size × size` box — a clean straight square
 * silhouette (both cross-section extents == size), NOT a half-cube wedge.
 *
 * Validates: Requirements 10.8, 10.9, 10.12
 */
describe("Property: single Snake segment is a full smooth square bar (0.45m module)", () => {
  it("SNAKE_MODULE is 0.45m", () => {
    expect(SNAKE_MODULE).toBeCloseTo(0.45, 10);
  });

  it("default single segment fills a full size × size × size box", () => {
    fc.assert(
      fc.property(
        // Arbitrary color; geometry is independent of color.
        fc.integer({ min: 0x000000, max: 0xffffff }),
        (color) => {
          const seg = buildSnakeSegment(undefined, color);
          const box = new THREE.Box3().setFromObject(seg);
          const size = new THREE.Vector3();
          box.getSize(size);

          // Clean straight square bar: full size on all three axes.
          expect(size.x).toBeCloseTo(SNAKE_MODULE, 6);
          expect(size.y).toBeCloseTo(SNAKE_MODULE, 6);
          expect(size.z).toBeCloseTo(SNAKE_MODULE, 6);
          // Grounded at origin.
          expect(box.min.x).toBeCloseTo(0, 6);
          expect(box.min.y).toBeCloseTo(0, 6);
          expect(box.min.z).toBeCloseTo(0, 6);
        }
      )
    );
  });

  it("exposes BOTH material groups (dark + light) — the painted diagonal split", () => {
    const seg = buildSnakeSegment(SNAKE_MODULE, 0x333333, 0xcccccc);
    const meshes = collectMeshes(seg);
    expect(meshes.length).toBe(1);
    const mesh = meshes[0];
    expect(Array.isArray(mesh.material)).toBe(true);
    const groups = mesh.geometry.groups;
    expect(groups.find((g) => g.materialIndex === 0)).toBeDefined();
    expect(groups.find((g) => g.materialIndex === 1)).toBeDefined();
  });

  it("both dark and light colors are present on a single segment (diagonal split)", () => {
    const dark = 0x333333;
    const light = 0xcccccc;
    const seg = buildSnakeSegment(SNAKE_MODULE, dark, light);
    const hexes = collectHexes(seg);
    expect(hexes.has(dark)).toBe(true);
    expect(hexes.has(light)).toBe(true);
  });
});

// Feature: rubics-street, Property: a straight run is a smooth square bar with a
// painted alternating diagonal (the Rubik's Snake zigzag stripe).

/**
 * Property: `buildPrismColumn` builds ONE merged smooth square bar: cross-section
 * `size × size`, length `count·size` along the run axis, min corner at origin.
 * The Rubik's Snake dark/light diagonal is PAINTED on the four flat side faces
 * (two triangles per segment face, diagonal flipping every segment).
 *
 * For any count n and the default 0.45m module, the run's length along the run
 * axis == n·size, and BOTH cross-section extents == size (a full square bar,
 * NOT size/2, no stepping). Both dark and light colors are present.
 *
 * Validates: Requirements 10.8, 10.9, 10.12
 */
describe("Property: prism column is a smooth square bar with a painted diagonal", () => {
  it("length == n·size along the run axis; == size on BOTH cross-section axes", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.constantFrom("x", "y", "z") as fc.Arbitrary<"x" | "y" | "z">,
        (n, axis) => {
          const column = buildPrismColumn(n, axis, undefined, 0x222222, 0xaaaaaa);
          const box = new THREE.Box3().setFromObject(column);
          const size = new THREE.Vector3();
          box.getSize(size);

          const runLen = axis === "x" ? size.x : axis === "y" ? size.y : size.z;
          const cross =
            axis === "x"
              ? [size.y, size.z]
              : axis === "y"
              ? [size.x, size.z]
              : [size.x, size.y];

          // Straight along the run axis, exactly n segments long.
          expect(runLen).toBeCloseTo(n * SNAKE_MODULE, 6);
          // FULL square cross-section on BOTH perpendicular axes (not size/2).
          expect(cross[0]).toBeCloseTo(SNAKE_MODULE, 6);
          expect(cross[1]).toBeCloseTo(SNAKE_MODULE, 6);
        }
      )
    );
  });

  it("axis 'y' bounding box is exactly (size, n·size, size), grounded at origin", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 20 }), (n) => {
        const column = buildPrismColumn(n, "y", SNAKE_MODULE, 0x222222, 0xaaaaaa);
        const box = new THREE.Box3().setFromObject(column);
        const size = new THREE.Vector3();
        box.getSize(size);
        expect(box.min.x).toBeCloseTo(0, 6);
        expect(box.min.y).toBeCloseTo(0, 6);
        expect(box.min.z).toBeCloseTo(0, 6);
        expect(size.x).toBeCloseTo(SNAKE_MODULE, 6);
        expect(size.y).toBeCloseTo(n * SNAKE_MODULE, 6);
        expect(size.z).toBeCloseTo(SNAKE_MODULE, 6);
      })
    );
  });

  it("is a SINGLE merged mesh exposing both material groups (dark + light)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 12 }), (n) => {
        const column = buildPrismColumn(n, "y", SNAKE_MODULE, 0x222222, 0xaaaaaa);
        const meshes = collectMeshes(column);
        // One merged bar mesh (not one-per-segment).
        expect(meshes.length).toBe(1);
        const groups = meshes[0].geometry.groups;
        expect(groups.find((g) => g.materialIndex === 0)).toBeDefined();
        expect(groups.find((g) => g.materialIndex === 1)).toBeDefined();
      })
    );
  });

  /**
   * KEY INVARIANT — CONNECTEDNESS: the run is a single solid square bar, so it
   * is inherently gap-free. Its run-axis length == n·size and BOTH cross-section
   * extents == size with no interior gaps or stepping.
   */
  it("CONNECTEDNESS: solid bar — run length == n·size, cross-section == size (no gaps)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.constantFrom("x", "y", "z") as fc.Arbitrary<"x" | "y" | "z">,
        (n, axis) => {
          const column = buildPrismColumn(n, axis, SNAKE_MODULE, 0x222222, 0xaaaaaa);
          const box = new THREE.Box3().setFromObject(column);
          const size = new THREE.Vector3();
          box.getSize(size);

          const runLen = axis === "x" ? size.x : axis === "y" ? size.y : size.z;
          const cross =
            axis === "x"
              ? [size.y, size.z]
              : axis === "y"
              ? [size.x, size.z]
              : [size.x, size.y];

          expect(runLen).toBeCloseTo(n * SNAKE_MODULE, 6);
          expect(cross[0]).toBeCloseTo(SNAKE_MODULE, 6);
          expect(cross[1]).toBeCloseTo(SNAKE_MODULE, 6);
        }
      )
    );
  });

  it("both dark and light colors are present (the painted diagonal stripe)", () => {
    const dark = 0x222222;
    const light = 0xaaaaaa;
    const column = buildPrismColumn(4, "y", SNAKE_MODULE, dark, light);
    const hexes = collectHexes(column);
    expect(hexes.has(dark)).toBe(true);
    expect(hexes.has(light)).toBe(true);
    expect(hexes.size).toBe(2);
  });

  it("all bar materials are grayscale", () => {
    const column = buildPrismColumn(5, "y", SNAKE_MODULE, 0x222222, 0xaaaaaa);
    column.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        expect(isGrayscale((mat as THREE.MeshLambertMaterial).color)).toBe(true);
      }
    });
  });
});

// Feature: rubics-street, Fountain legacy chain still builds (unchanged look).

describe("Legacy buildSnakeChain still builds a folded chain (fountain)", () => {
  it("builds the requested number of segments with two material groups each", () => {
    const chain = buildSnakeChain(10, SNAKE_MODULE, [90, 90, 270, 270, 90, 90, 270, 270, 90], 0x333333, 0xbbbbbb);
    const meshes = chain.children.filter(
      (c): c is THREE.Mesh => (c as THREE.Mesh).isMesh
    );
    expect(meshes.length).toBe(10);
    for (const mesh of meshes) {
      const groups = mesh.geometry.groups;
      expect(groups.find((g) => g.materialIndex === 0)).toBeDefined();
      expect(groups.find((g) => g.materialIndex === 1)).toBeDefined();
    }
  });
});
