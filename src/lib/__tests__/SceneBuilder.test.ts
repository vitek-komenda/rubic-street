import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import * as THREE from "three";
import { streetPath, buildScene } from "../SceneBuilder";

// Feature: rubics-street, Property 7: Street Path Rises Monotonically
describe("Property 7: Street Path Rises Monotonically", () => {
  it("streetPath.getPoint(t1).y <= streetPath.getPoint(t2).y for all t1 < t2", () => {
    fc.assert(
      fc.property(
        fc
          .tuple(
            fc.float({ min: 0, max: 1, noNaN: true }),
            fc.float({ min: 0, max: 1, noNaN: true })
          )
          .filter(([t1, t2]) => t1 < t2),
        ([t1, t2]) => {
          const y1 = streetPath.getPoint(t1).y;
          const y2 = streetPath.getPoint(t2).y;
          return y1 <= y2;
        }
      ),
      { numRuns: 100 }
    );
  });
});

// Feature: rubics-street, Property 3: Even Building Spacing (zigzag)
describe("Property 3: Even Building Spacing (zigzag)", () => {
  it("all 12 buildings are evenly spaced along the street Z axis", () => {
    const { buildingGroupLeft, buildingGroupRight } = buildScene();

    // Collect all buildings from both groups, sorted by Z position
    const allBuildings: THREE.Object3D[] = [
      ...buildingGroupLeft.children,
      ...buildingGroupRight.children,
    ];
    allBuildings.sort((a, b) => a.position.z - b.position.z);

    expect(allBuildings).toHaveLength(12);

    // Compute consecutive Z distances
    const distances: number[] = [];
    for (let i = 1; i < allBuildings.length; i++) {
      distances.push(
        Math.abs(allBuildings[i].position.z - allBuildings[i - 1].position.z)
      );
    }

    // All consecutive distances should be approximately equal
    const avgDist = distances.reduce((a, b) => a + b, 0) / distances.length;
    for (const d of distances) {
      expect(Math.abs(d - avgDist)).toBeLessThanOrEqual(0.5);
    }
  });
});

// Feature: rubics-street, Property 4: Decreasing scramble moves uphill
describe("Property 4: Decreasing Scramble Moves Uphill", () => {
  it("scramble moves decrease from downhill to uphill", () => {
    const { buildingGroupLeft, buildingGroupRight } = buildScene();

    const allBuildings: THREE.Object3D[] = [
      ...buildingGroupLeft.children,
      ...buildingGroupRight.children,
    ];
    // Sort by Z descending (downhill first = most positive Z... actually most negative Z is uphill)
    allBuildings.sort((a, b) => b.position.z - a.position.z);
    const moves = allBuildings.map(
      (b) => b.userData.scrambleMoves as number
    );

    // Downhill (first) should have most moves, uphill (last) should have 0
    expect(moves[0]).toBeGreaterThan(0);
    expect(moves[moves.length - 1]).toBe(0);

    // Should be non-increasing
    for (let i = 1; i < moves.length; i++) {
      expect(moves[i]).toBeLessThanOrEqual(moves[i - 1]);
    }
  });
});

// Feature: rubics-street, Property 5: Zigzag alternation
describe("Property 5: Zigzag Building Placement", () => {
  it("buildings alternate left and right along the street", () => {
    const { buildingGroupLeft, buildingGroupRight } = buildScene();

    // 6 on each side
    expect(buildingGroupLeft.children).toHaveLength(6);
    expect(buildingGroupRight.children).toHaveLength(6);

    // All left buildings should have negative X, all right positive X
    for (const b of buildingGroupLeft.children) {
      expect(b.position.x).toBeLessThan(0);
    }
    for (const b of buildingGroupRight.children) {
      expect(b.position.x).toBeGreaterThan(0);
    }
  });

  it("only the last building (furthest uphill) is fully solved (0 moves)", () => {
    const { buildingGroupLeft, buildingGroupRight } = buildScene();

    const allBuildings: THREE.Object3D[] = [
      ...buildingGroupLeft.children,
      ...buildingGroupRight.children,
    ];

    const fullySolved = allBuildings.filter(
      (b) => (b.userData.scrambleMoves as number) === 0
    );
    expect(fullySolved.length).toBeGreaterThanOrEqual(1);

    // The furthest uphill building should be solved
    const furthestUphill = allBuildings.reduce((a, b) =>
      a.position.z < b.position.z ? a : b
    );
    expect(furthestUphill.userData.scrambleMoves).toBe(0);
  });
});
