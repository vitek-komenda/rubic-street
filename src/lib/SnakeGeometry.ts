import * as THREE from "three";
import {
  buildSnake,
  pieceFaces,
  type SnakePiece,
  type SnakeSpec,
  type Vec3,
} from "./SnakeEngine";

/**
 * Snake_Geometry_Adapter: the only snake-engine module that imports three.
 * Turns engine pieces (plain data) into flat-shaded BufferGeometry.
 */

/** Fundamental Snake_Prism_Module scale (meters): the prism edge A. */
export const SNAKE_MODULE = 0.45;

function centroidOf(pts: Vec3[]): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (const p of pts) {
    c[0] += p[0] / pts.length;
    c[1] += p[1] / pts.length;
    c[2] += p[2] / pts.length;
  }
  return c;
}

/**
 * Builds one non-indexed, flat-shaded geometry per color index (0 and 1).
 * Each piece contributes 8 triangles (2 triangles + 2 squares + 1 rect),
 * wound so the face normal points away from the piece centroid.
 */
export function buildSnakeGeometryGroups(
  pieces: SnakePiece[]
): { geometries: [THREE.BufferGeometry, THREE.BufferGeometry] } {
  const buffers: [number[], number[]] = [[], []];
  const faces = pieceFaces();

  for (const piece of pieces) {
    const out = buffers[piece.color === 0 ? 0 : 1];
    const pc = centroidOf(piece.vertices);
    for (const face of faces) {
      const pts = face.indices.map((i) => piece.vertices[i]);
      const fc = centroidOf(pts);
      const a = new THREE.Vector3(...pts[0]);
      const b = new THREE.Vector3(...pts[1]);
      const c = new THREE.Vector3(...pts[2]);
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      const outward = new THREE.Vector3(fc[0] - pc[0], fc[1] - pc[1], fc[2] - pc[2]);
      const flip = normal.dot(outward) < 0;
      // Fan triangulation of the cyclic polygon.
      for (let k = 1; k < pts.length - 1; k++) {
        const tri = flip ? [pts[0], pts[k + 1], pts[k]] : [pts[0], pts[k], pts[k + 1]];
        for (const p of tri) out.push(p[0], p[1], p[2]);
      }
    }
  }

  const make = (data: number[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(data, 3));
    g.computeVertexNormals(); // non-indexed: normals are per face (flat)
    return g;
  };
  return { geometries: [make(buffers[0]), make(buffers[1])] };
}

/** Builds a snake from a spec as a Group of two meshes (dark, light). */
export function buildSnakeMesh(
  spec: SnakeSpec,
  darkColor: number,
  lightColor: number,
  name?: string
): THREE.Group {
  const pieces = buildSnake(spec);
  const { geometries } = buildSnakeGeometryGroups(pieces);
  const group = new THREE.Group();
  group.name = name ?? "Snake";
  [darkColor, lightColor].forEach((color, i) => {
    const mesh = new THREE.Mesh(
      geometries[i],
      new THREE.MeshLambertMaterial({ color, flatShading: true, side: THREE.FrontSide })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  group.userData.pieces = pieces;
  group.userData.spec = spec;
  return group;
}

/** Shifts the object vertically so its lowest point sits at y = 0. */
export function restOnGround(obj: THREE.Object3D): void {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) obj.position.y -= box.min.y;
}

/**
 * Normalized direction between the centroids of pieces `from` and `to`.
 * Same-parity pieces are expected (they share orientation along a run).
 */
export function snakeRunDirection(
  pieces: SnakePiece[],
  from: number,
  to: number
): [number, number, number] {
  const a = centroidOf(pieces[from].vertices);
  const b = centroidOf(pieces[to].vertices);
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(d[0], d[1], d[2]);
  if (l === 0) return [0, 0, 0];
  return [d[0] / l, d[1] / l, d[2] / l];
}

/** Rotates obj so that direction `from` maps onto direction `to`. */
export function alignRun(
  obj: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3
): void {
  const q = new THREE.Quaternion().setFromUnitVectors(
    from.clone().normalize(),
    to.clone().normalize()
  );
  obj.quaternion.premultiply(q);
  obj.updateMatrixWorld(true);
}
