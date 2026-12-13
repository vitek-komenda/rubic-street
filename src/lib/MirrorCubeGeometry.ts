import * as THREE from "three";
import * as BufferGeometryUtils from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MirrorCubeConfig } from "@/types";

// Real mirror cube slice ratios (measured, normalized to sum = 1.0)
export const UNSOLVED_SLICES_X: [number, number, number] = [0.5083, 0.3322, 0.1595];
export const UNSOLVED_SLICES_Y: [number, number, number] = [0.4419, 0.3322, 0.2259];
export const UNSOLVED_SLICES_Z: [number, number, number] = [0.3672, 0.3322, 0.3007];

const PIECE_GAP_RATIO = 0.006;
const STICKER_INSET_RATIO = 0.02;
const STICKER_CORNER_RATIO = 0.15;
const STICKER_LIFT = 0.005;
const CORNER_SEGMENTS = 4;
const HALF_PI = Math.PI / 2;

/**
 * Scramble moves — 11 total, one per building transition.
 * Building 0 (downhill, most scrambled) gets all 11 moves.
 * Building 11 (uphill, solved) gets 0 moves.
 * Each building in between gets a unique count: 11, 10, 9, ... 1, 0.
 *
 * COLLISION-FREE SEQUENCE: Uses ONLY middle-layer rotations (sliceIndex=1).
 * The middle layer is always 20mm (the thinnest on every axis), so it can
 * always rotate freely without colliding with adjacent layers.
 * Axes alternate Y→X→Z to satisfy the consecutive-different-axis rule.
 * Y-axis moves only rotate j=1 (middle), never j=0 (bottom), keeping the
 * base flat and stable for all buildings.
 *
 * Format: [axis, sliceIndex, quarterTurns]
 *   axis: 0=X, 1=Y, 2=Z
 *   sliceIndex: always 1 (middle)
 *   quarterTurns: +1 (CW), -1 (CCW), or 2 (180°)
 */
const SCRAMBLE_MOVES: [number, number, number][] = [
  [1, 1, 1],   // Y-mid CW
  [0, 1, -1],  // X-mid CCW
  [2, 1, 1],   // Z-mid CW
  [1, 1, -1],  // Y-mid CCW
  [0, 1, 1],   // X-mid CW
  [2, 1, -1],  // Z-mid CCW
  [1, 1, 2],   // Y-mid 180°
  [0, 1, -1],  // X-mid CCW
  [2, 1, 1],   // Z-mid CW
  [1, 1, 1],   // Y-mid CW
  [0, 1, -1],  // X-mid CCW
];

interface PieceState {
  origI: number; origJ: number; origK: number;
  curI: number; curJ: number; curK: number;
  rotation: THREE.Quaternion;
  worldPos: THREE.Vector3;
}

function applyMove(pieces: PieceState[], axis: number, sliceIndex: number, quarterTurns: number): void {
  const axisVec = new THREE.Vector3(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0);
  const angle = quarterTurns * HALF_PI;
  const moveQuat = new THREE.Quaternion().setFromAxisAngle(axisVec, angle);
  const turns = ((quarterTurns % 4) + 4) % 4;

  for (const piece of pieces) {
    const cur = [piece.curI, piece.curJ, piece.curK];
    if (cur[axis] !== sliceIndex) continue;

    piece.rotation.premultiply(moveQuat);
    piece.worldPos.applyQuaternion(moveQuat);

    let a: number, b: number;
    if (axis === 0) { a = piece.curJ; b = piece.curK; }
    else if (axis === 1) { a = piece.curI; b = piece.curK; }
    else { a = piece.curI; b = piece.curJ; }

    for (let t = 0; t < turns; t++) { const na = 2 - b; b = a; a = na; }

    if (axis === 0) { piece.curJ = a; piece.curK = b; }
    else if (axis === 1) { piece.curI = a; piece.curK = b; }
    else { piece.curI = a; piece.curJ = b; }
  }
}

function computeSliceWidths(
  unsolvedRatios: [number, number, number], totalSize: number
): [number, number, number] {
  return [
    unsolvedRatios[0] * totalSize,
    unsolvedRatios[1] * totalSize,
    unsolvedRatios[2] * totalSize,
  ];
}

function computeCenters(widths: [number, number, number]): [number, number, number] {
  const originOffset = widths[0] + widths[1] / 2;
  return [
    widths[0] / 2 - originOffset,
    0,
    widths[0] + widths[1] + widths[2] / 2 - originOffset,
  ];
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2, hh = h / 2, cr = Math.min(r, hw, hh);
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

interface FaceDef { sw: number; sh: number; pos: [number, number, number]; rot: [number, number, number]; }

function createStickerGeometries(
  w: number, h: number, d: number, origI: number, origJ: number, origK: number
): THREE.BufferGeometry[] {
  const stickers: THREE.BufferGeometry[] = [];
  const allFaces: { condition: boolean; face: FaceDef }[] = [
    { condition: origI === 2, face: { sw: d, sh: h, pos: [w/2+STICKER_LIFT,0,0], rot: [0,Math.PI/2,0] } },
    { condition: origI === 0, face: { sw: d, sh: h, pos: [-w/2-STICKER_LIFT,0,0], rot: [0,-Math.PI/2,0] } },
    { condition: origJ === 2, face: { sw: w, sh: d, pos: [0,h/2+STICKER_LIFT,0], rot: [-Math.PI/2,0,0] } },
    { condition: origJ === 0, face: { sw: w, sh: d, pos: [0,-h/2-STICKER_LIFT,0], rot: [Math.PI/2,0,0] } },
    { condition: origK === 2, face: { sw: w, sh: h, pos: [0,0,d/2+STICKER_LIFT], rot: [0,0,0] } },
    { condition: origK === 0, face: { sw: w, sh: h, pos: [0,0,-d/2-STICKER_LIFT], rot: [0,Math.PI,0] } },
  ];
  for (const { condition, face } of allFaces) {
    if (!condition) continue;
    const insetW = face.sw * (1 - STICKER_INSET_RATIO * 2);
    const insetH = face.sh * (1 - STICKER_INSET_RATIO * 2);
    const cornerR = Math.min(insetW, insetH) * STICKER_CORNER_RATIO;
    const shape = createRoundedRectShape(insetW, insetH, cornerR);
    const geo = new THREE.ShapeGeometry(shape, CORNER_SEGMENTS);
    const matrix = new THREE.Matrix4();
    matrix.makeRotationFromEuler(new THREE.Euler(face.rot[0], face.rot[1], face.rot[2], "XYZ"));
    matrix.setPosition(face.pos[0], face.pos[1], face.pos[2]);
    geo.applyMatrix4(matrix);
    stickers.push(geo);
  }
  return stickers;
}

/**
 * Simulate a partial scramble: apply `numMoves` out of the total SCRAMBLE_MOVES.
 * Each move is always applied fully (90° rotation of all 9 pieces in the layer).
 * Returns the piece states after the partial scramble.
 */
function simulatePartialScramble(numMoves: number): PieceState[] {
  const widthsX: [number, number, number] = [...UNSOLVED_SLICES_X];
  const widthsY: [number, number, number] = [...UNSOLVED_SLICES_Y];
  const widthsZ: [number, number, number] = [...UNSOLVED_SLICES_Z];
  const centersX = computeCenters(widthsX);
  const centersY = computeCenters(widthsY);
  const centersZ = computeCenters(widthsZ);

  const pieces: PieceState[] = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) {
        pieces.push({
          origI: i, origJ: j, origK: k,
          curI: i, curJ: j, curK: k,
          rotation: new THREE.Quaternion(),
          worldPos: new THREE.Vector3(centersX[i], centersY[j], centersZ[k]),
        });
      }
    }
  }

  const movesToApply = Math.min(numMoves, SCRAMBLE_MOVES.length);
  for (let m = 0; m < movesToApply; m++) {
    const [axis, sliceIndex, quarterTurns] = SCRAMBLE_MOVES[m];
    applyMove(pieces, axis, sliceIndex, quarterTurns);
  }

  return pieces;
}

export interface MirrorCubeResult {
  bodyGeometry: THREE.BufferGeometry;
  stickerGeometry: THREE.BufferGeometry;
}

/**
 * Build the mirror cube geometry with a given number of scramble moves applied.
 *
 * scrambleMoves=0 → solved cube (no moves)
 * scrambleMoves=1 → one 90° layer rotation applied
 * scrambleMoves=N → N moves applied, each a full 90° rotation of 9 pieces
 *
 * Every move is always complete — no interpolation, no intermediate angles.
 */
export function buildMirrorCubeGeometry(config: MirrorCubeConfig): MirrorCubeResult {
  const { scrambleMoves, totalSize } = config;

  const pieces = simulatePartialScramble(scrambleMoves);

  // Use unsolved slice widths (the physical piece dimensions don't change)
  const widthsX = computeSliceWidths(UNSOLVED_SLICES_X, totalSize);
  const widthsY = computeSliceWidths(UNSOLVED_SLICES_Y, totalSize);
  const widthsZ = computeSliceWidths(UNSOLVED_SLICES_Z, totalSize);

  const gap = totalSize * PIECE_GAP_RATIO;
  const centersX = computeCenters(widthsX);
  const centersY = computeCenters(widthsY);
  const centersZ = computeCenters(widthsZ);
  const bodyGeometries: THREE.BufferGeometry[] = [];
  const stickerGeometries: THREE.BufferGeometry[] = [];

  for (const piece of pieces) {
    const { origI, origJ, origK, rotation } = piece;

    const w = Math.max(widthsX[origI] - gap, 0.01);
    const h = Math.max(widthsY[origJ] - gap, 0.01);
    const d = Math.max(widthsZ[origK] - gap, 0.01);

    const bodyGeo = new THREE.BoxGeometry(w, h, d);
    const stickers = createStickerGeometries(w, h, d, origI, origJ, origK);

    // Position: take the piece's SOLVED position and rotate it around the cube center
    // by the piece's accumulated rotation. This correctly models the "glued layer" behavior:
    // when a layer rotates, all 9 pieces orbit together, maintaining their relative positions.
    // A thick piece that rotates into a thin piece's slot will protrude because its solved
    // position (far from center) swings to a new location.
    const solvedPos = new THREE.Vector3(centersX[origI], centersY[origJ], centersZ[origK]);
    const pos = solvedPos.applyQuaternion(rotation);

    const rotMatrix = new THREE.Matrix4().makeRotationFromQuaternion(rotation);
    const translateMatrix = new THREE.Matrix4().makeTranslation(pos.x, pos.y, pos.z);

    const finalMatrix = new THREE.Matrix4();
    finalMatrix.multiply(translateMatrix);
    finalMatrix.multiply(rotMatrix);

    bodyGeo.applyMatrix4(finalMatrix);
    bodyGeometries.push(bodyGeo);

    for (const sticker of stickers) {
      sticker.applyMatrix4(finalMatrix);
      stickerGeometries.push(sticker);
    }
  }

  const bodyMerged = BufferGeometryUtils.mergeGeometries(bodyGeometries);
  const stickerMerged = BufferGeometryUtils.mergeGeometries(stickerGeometries);

  if (!bodyMerged || !stickerMerged) {
    throw new Error("BufferGeometryUtils.mergeGeometries returned null");
  }

  return { bodyGeometry: bodyMerged, stickerGeometry: stickerMerged };
}
