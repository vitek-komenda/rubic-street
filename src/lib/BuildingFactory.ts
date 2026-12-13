import * as THREE from "three";
import { buildMirrorCubeGeometry } from "./MirrorCubeGeometry";
import type { BuildingOptions } from "@/types";

/** Total bounding box side length for buildings in world units (8 floors × 3m = 24m). */
const TOTAL_SIZE = 24;

/**
 * Near-black material for the piece body (the dark plastic underneath the stickers).
 * MeshBasicMaterial ensures constant dark appearance regardless of lighting.
 */
function createBodyMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: 0x1a1a1a,  // near-black, unaffected by lighting
  });
}

/**
 * Mirror/chrome material for the sticker faces.
 * High metalness, low roughness — the reflective mirror surface.
 */
function createStickerMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xcccccc,
    metalness: 0.95,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
    envMapIntensity: 1.2,
  });
}

/**
 * Create a single building as a Group containing two meshes:
 * 1. The dark body (sharp-edged cuboids — the plastic underneath)
 * 2. The reflective stickers (rounded-rectangle faces on each piece)
 */
export function createBuilding(options: BuildingOptions): THREE.Group {
  const { scrambleMoves } = options;

  const { bodyGeometry, stickerGeometry } = buildMirrorCubeGeometry({
    scrambleMoves,
    totalSize: TOTAL_SIZE,
  });

  const bodyMesh = new THREE.Mesh(bodyGeometry, createBodyMaterial());
  const stickerMesh = new THREE.Mesh(stickerGeometry, createStickerMaterial());

  const group = new THREE.Group();
  group.add(bodyMesh);
  group.add(stickerMesh);

  return group;
}
