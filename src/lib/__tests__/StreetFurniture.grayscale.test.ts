import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import * as THREE from "three";
import {
  buildSnakeBench,
  buildSnakeStreetLight,
  buildSnakeFountain,
} from "../StreetFurniture";
import { buildSnakeMesh } from "../SnakeGeometry";

/** Collects every material color on meshes under obj as rounded 0-255 triples. */
function collectColors(obj: THREE.Object3D): [number, number, number][] {
  const out: [number, number, number][] = [];
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const c = (m as THREE.MeshBasicMaterial).color;
      if (c) {
        out.push([
          Math.round(c.r * 255),
          Math.round(c.g * 255),
          Math.round(c.b * 255),
        ]);
      }
    }
  });
  return out;
}

function expectGray(obj: THREE.Object3D, requireColors = true) {
  const colors = collectColors(obj);
  if (requireColors) expect(colors.length).toBeGreaterThan(0);
  for (const [r, g, b] of colors) {
    expect(r).toBe(g);
    expect(g).toBe(b);
  }
}

// Feature: rubics-street, Property 6: Grayscale Invariant
// **Validates: Requirements 6.1, 6.3, 10.5**
describe("Property 6: Grayscale Invariant (snake furniture)", () => {
  const benches = Array.from({ length: 7 }, (_, i) => buildSnakeBench(i));

  it("every bench material is grayscale", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), (i) => {
        expectGray(benches[i]);
      }),
      { numRuns: 100 }
    );
  });

  it("every street light material is grayscale", () => {
    const lights = {
      left: buildSnakeStreetLight("left"),
      right: buildSnakeStreetLight("right"),
    };
    fc.assert(
      fc.property(fc.constantFrom<"left" | "right">("left", "right"), (side) => {
        expectGray(lights[side]);
      }),
      { numRuns: 100 }
    );
  });

  it("every fountain material is grayscale", () => {
    expectGray(buildSnakeFountain());
  });

  it("buildSnakeMesh with any gray inputs yields grayscale materials", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 255 }),
        fc.integer({ min: 0, max: 255 }),
        (v1, v2) => {
          const mesh = buildSnakeMesh(
            { edge: 0.45, joints: [0, 0, 0] },
            v1 * 0x010101,
            v2 * 0x010101
          );
          expectGray(mesh);
        }
      ),
      { numRuns: 100 }
    );
  });
});
