import * as fs from "fs";
import * as path from "path";
import * as THREE from "three";
import {
  SNAKE_MODULE,
  buildSnakeMesh,
  restOnGround,
  snakeRunDirection,
  alignRun,
} from "../SnakeGeometry";
import type { SnakePiece, SnakeSpec } from "../SnakeEngine";

// Feature: rubics-street, Snake_Geometry_Adapter (engine pieces -> flat-shaded three meshes)

const EDGE = 0.45;
const spec: SnakeSpec = { edge: EDGE, joints: Array(23).fill(0) };

function isGrayscale(c: THREE.Color): boolean {
  return Math.abs(c.r - c.g) < 1e-6 && Math.abs(c.g - c.b) < 1e-6;
}

function meshesOf(g: THREE.Group): THREE.Mesh[] {
  return g.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
}

function centroid(pts: [number, number, number][]): THREE.Vector3 {
  const c = new THREE.Vector3();
  for (const p of pts) c.add(new THREE.Vector3(...p));
  return c.divideScalar(pts.length);
}

describe("buildSnakeMesh", () => {
  const group = buildSnakeMesh(spec, 0x333333, 0xcccccc);
  const meshes = meshesOf(group);
  const pieces = group.userData.pieces as SnakePiece[];

  it("SNAKE_MODULE is 0.45", () => {
    expect(SNAKE_MODULE).toBeCloseTo(0.45, 10);
  });

  it("has exactly two Mesh children with grayscale flat-shaded Lambert materials", () => {
    expect(group.children.length).toBe(2);
    expect(meshes.length).toBe(2);
    for (const m of meshes) {
      const mat = m.material as THREE.MeshLambertMaterial;
      expect(mat).toBeInstanceOf(THREE.MeshLambertMaterial);
      expect(isGrayscale(mat.color)).toBe(true);
      expect(mat.flatShading).toBe(true);
    }
  });

  it("each geometry has 12 pieces * 8 triangles * 3 vertices", () => {
    for (const m of meshes) {
      expect(m.geometry.getAttribute("position").count).toBe(12 * 8 * 3);
    }
  });

  it("stores 24 pieces and the input spec in userData", () => {
    expect(pieces.length).toBe(24);
    expect(group.userData.spec).toEqual(spec);
  });

  it("square-face edge measures 0.45", () => {
    const v = pieces[0].vertices;
    expect(new THREE.Vector3(...v[0]).distanceTo(new THREE.Vector3(...v[3]))).toBeCloseTo(
      EDGE,
      6
    );
  });

  it("x-extent of a straight snake is 25*0.45/sqrt(2)", () => {
    group.updateMatrixWorld(true);
    const size = new THREE.Vector3();
    new THREE.Box3().setFromObject(group).getSize(size);
    expect(size.x).toBeCloseTo((25 * EDGE) / Math.SQRT2, 4);
  });

  it("triangle normals point away from their piece centroid", () => {
    meshes.forEach((m, colorIdx) => {
      const own = pieces.filter((p) => (p.color === 0 ? 0 : 1) === colorIdx);
      expect(own.length).toBe(12);
      const pos = m.geometry.getAttribute("position");
      own.forEach((piece, pi) => {
        const pc = centroid(piece.vertices);
        for (let t = 0; t < 8; t++) {
          const base = (pi * 8 + t) * 3;
          const a = new THREE.Vector3().fromBufferAttribute(pos, base);
          const b = new THREE.Vector3().fromBufferAttribute(pos, base + 1);
          const c = new THREE.Vector3().fromBufferAttribute(pos, base + 2);
          const n = b.clone().sub(a).cross(c.clone().sub(a));
          const tc = a.clone().add(b).add(c).divideScalar(3);
          expect(n.dot(tc.sub(pc))).toBeGreaterThan(0);
        }
      });
    });
  });

  it("restOnGround puts min y at 0", () => {
    const g = buildSnakeMesh(spec, 0x333333, 0xcccccc);
    g.position.y = 5;
    restOnGround(g);
    expect(new THREE.Box3().setFromObject(g).min.y).toBeCloseTo(0, 6);
  });

  it("snakeRunDirection on a straight run is ~[1,0,0]", () => {
    const d = snakeRunDirection(pieces, 0, 2);
    expect(d[0]).toBeCloseTo(1, 4);
    expect(d[1]).toBeCloseTo(0, 4);
    expect(d[2]).toBeCloseTo(0, 4);
  });

  it("alignRun maps the run direction to +Y", () => {
    const g = buildSnakeMesh(spec, 0x333333, 0xcccccc);
    const d = snakeRunDirection(g.userData.pieces, 0, 2);
    alignRun(g, new THREE.Vector3(...d), new THREE.Vector3(0, 1, 0));
    const size = new THREE.Vector3();
    new THREE.Box3().setFromObject(g).getSize(size);
    expect(size.y).toBeGreaterThan(size.x);
    expect(size.y).toBeGreaterThan(size.z);
    expect(size.y).toBeCloseTo((25 * EDGE) / Math.SQRT2, 4);
  });
});

describe("static import boundaries", () => {
  const dir = path.resolve(__dirname, "..");
  const read = (f: string) => fs.readFileSync(path.join(dir, f), "utf8");
  const importsThree = (s: string) => /^\s*import[^;]*from\s+['"]three['"]/m.test(s);

  it("engine, search and configs do not import three", () => {
    for (const f of ["SnakeEngine.ts", "SnakeSearch.ts", "SnakeConfigs.ts"]) {
      if (!fs.existsSync(path.join(dir, f))) continue;
      expect(importsThree(read(f))).toBe(false);
    }
  });

  it("SnakeGeometry imports three", () => {
    expect(importsThree(read("SnakeGeometry.ts"))).toBe(true);
  });

  it("SnakeEngine.ts has no import line", () => {
    expect(/^\s*import\b/m.test(read("SnakeEngine.ts"))).toBe(false);
  });
});
