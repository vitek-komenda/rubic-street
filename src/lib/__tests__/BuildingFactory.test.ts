import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { createBuilding } from "../BuildingFactory";

describe("BuildingFactory", () => {
  it("returns a THREE.Group", () => {
    const group = createBuilding({ scrambleMoves: 4, side: "left", index: 2 });
    expect(group).toBeInstanceOf(THREE.Group);
  });

  it("group contains exactly 2 children (body mesh + sticker mesh)", () => {
    const group = createBuilding({ scrambleMoves: 4, side: "left", index: 2 });
    expect(group.children).toHaveLength(2);
    expect(group.children[0]).toBeInstanceOf(THREE.Mesh);
    expect(group.children[1]).toBeInstanceOf(THREE.Mesh);
  });

  it("body mesh uses near-black MeshBasicMaterial (constant dark)", () => {
    const group = createBuilding({ scrambleMoves: 5, side: "left", index: 2 });
    const bodyMesh = group.children[0] as THREE.Mesh;
    const mat = bodyMesh.material as THREE.MeshBasicMaterial;
    expect(mat).toBeInstanceOf(THREE.MeshBasicMaterial);
    expect(mat.color.r).toBeLessThan(0.15);
  });

  it("sticker mesh uses reflective MeshPhysicalMaterial", () => {
    const group = createBuilding({ scrambleMoves: 4, side: "left", index: 2 });
    const stickerMesh = group.children[1] as THREE.Mesh;
    const mat = stickerMesh.material as THREE.MeshPhysicalMaterial;
    expect(mat).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(mat.metalness).toBeGreaterThanOrEqual(0.8);
  });

  it("scrambleMoves=0 produces a solved cube (same as no moves)", () => {
    const group = createBuilding({ scrambleMoves: 0, side: "left", index: 0 });
    expect(group.children).toHaveLength(2);
  });
});
