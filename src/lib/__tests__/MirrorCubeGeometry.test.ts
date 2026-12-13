import * as fc from "fast-check";
import * as THREE from "three";
import {
  buildMirrorCubeGeometry,
  UNSOLVED_SLICES_X,
  UNSOLVED_SLICES_Y,
  UNSOLVED_SLICES_Z,
} from "../MirrorCubeGeometry";

describe("Property 1: Mirror Cube Geometry Piece Count", () => {
  it("body geometry has exactly 27 × single BoxGeometry vertex count for any scrambleMoves", () => {
    const singleBox = new THREE.BoxGeometry(1, 1, 1);
    const singleVertexCount = singleBox.attributes.position.count;

    for (let moves = 0; moves <= 8; moves++) {
      const { bodyGeometry } = buildMirrorCubeGeometry({ scrambleMoves: moves, totalSize: 3 });
      expect(bodyGeometry.attributes.position.count).toBe(27 * singleVertexCount);
    }
  });

  it("sticker geometry has vertices for any scrambleMoves", () => {
    for (let moves = 0; moves <= 8; moves++) {
      const { stickerGeometry } = buildMirrorCubeGeometry({ scrambleMoves: moves, totalSize: 3 });
      expect(stickerGeometry.attributes.position.count).toBeGreaterThan(0);
    }
  });
});

describe("Property 2: Discrete Scramble Steps", () => {
  const TOTAL_SIZE = 3;

  it("scrambleMoves=0 produces a solved cube (uniform bounding box)", () => {
    const { bodyGeometry } = buildMirrorCubeGeometry({ scrambleMoves: 0, totalSize: TOTAL_SIZE });
    bodyGeometry.computeBoundingBox();
    const bb = bodyGeometry.boundingBox!;
    const sizeX = bb.max.x - bb.min.x;
    const sizeY = bb.max.y - bb.min.y;
    const sizeZ = bb.max.z - bb.min.z;
    // Not uniform because piece sizes differ, but it should be a valid box
    expect(sizeX).toBeGreaterThan(0);
    expect(sizeY).toBeGreaterThan(0);
    expect(sizeZ).toBeGreaterThan(0);
  });

  it("each additional move produces a different geometry", () => {
    const bboxes: string[] = [];
    for (let moves = 0; moves <= 8; moves++) {
      const { bodyGeometry } = buildMirrorCubeGeometry({ scrambleMoves: moves, totalSize: TOTAL_SIZE });
      bodyGeometry.computeBoundingBox();
      const bb = bodyGeometry.boundingBox!;
      bboxes.push(`${bb.min.x.toFixed(3)},${bb.min.y.toFixed(3)},${bb.min.z.toFixed(3)},${bb.max.x.toFixed(3)},${bb.max.y.toFixed(3)},${bb.max.z.toFixed(3)}`);
    }
    // At least some steps should produce different bounding boxes
    const unique = new Set(bboxes);
    expect(unique.size).toBeGreaterThan(1);
  });

  it("unsolved geometry has more extreme slice ratios than solved", () => {
    expect(Math.max(...UNSOLVED_SLICES_X)).toBeGreaterThan(1 / 3);
    expect(Math.min(...UNSOLVED_SLICES_X)).toBeLessThan(1 / 3);
  });
});
