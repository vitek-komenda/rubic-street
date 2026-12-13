import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { buildSnake, pieceFaces, type Vec3, type JointTurn } from "../SnakeEngine";

const A = 0.45;
const R2 = Math.SQRT2;
const TOL = 1e-9;

const P0: Vec3 = [0, 0, 0];
const P1: Vec3 = [A * R2, 0, 0];
const P2: Vec3 = [A * R2, A, 0];
const P3: Vec3 = [0, A, 0];
const P4: Vec3 = [0.5 * A * R2, 0, A / R2];
const P5: Vec3 = [0.5 * A * R2, A, A / R2];
const P8: Vec3 = [A * R2 + A / R2, 0, A / R2];
const P9: Vec3 = [A * R2 + A / R2, A, A / R2];

const close = (a: Vec3, b: Vec3) =>
  Math.abs(a[0] - b[0]) < TOL && Math.abs(a[1] - b[1]) < TOL && Math.abs(a[2] - b[2]) < TOL;

const hasPoint = (set: Vec3[], p: Vec3) => set.some((q) => close(q, p));

function centroid(vs: Vec3[]): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (const v of vs) for (let i = 0; i < 3; i++) c[i] += v[i] / vs.length;
  return c;
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function unit(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

describe("SnakeEngine", () => {
  it("piece 0 vertices equal the owner's P0..P5", () => {
    const [p0] = buildSnake({ edge: A, joints: [0] });
    [P0, P1, P2, P3, P4, P5].forEach((p, i) => expect(close(p0.vertices[i], p)).toBe(true));
  });

  it("piece 1 (joints [0]) has vertex set {P4,P5,P1,P2,P8,P9} and shares 4 with piece 0", () => {
    const [p0, p1] = buildSnake({ edge: A, joints: [0] });
    const expected = [P4, P5, P1, P2, P8, P9];
    expect(p1.vertices).toHaveLength(6);
    for (const e of expected) expect(hasPoint(p1.vertices, e)).toBe(true);
    for (const v of p1.vertices) expect(hasPoint(expected, v)).toBe(true);
    const shared = p1.vertices.filter((v) => hasPoint(p0.vertices, v));
    expect(shared).toHaveLength(4);
    for (const s of [P1, P4, P5, P2]) expect(hasPoint(shared, s)).toBe(true);
  });

  it("joint turn 1 rotates piece 1 vertices P4->P1->P2->P5->P4", () => {
    const q0 = buildSnake({ edge: A, joints: [0] })[1].vertices;
    const q1 = buildSnake({ edge: A, joints: [1] })[1].vertices;
    const idx = (p: Vec3) => q0.findIndex((v) => close(v, p));
    const pairs: [Vec3, Vec3][] = [[P4, P1], [P1, P2], [P2, P5], [P5, P4]];
    for (const [from, to] of pairs) {
      const i = idx(from);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(close(q1[i], to)).toBe(true);
    }
  });

  it("half-turn bend turns the run direction by 90 degrees (X to Z)", () => {
    const N = 8;
    const straight = buildSnake({ edge: A, joints: new Array(N - 1).fill(0) as JointTurn[] });
    expect(straight).toHaveLength(N);
    const dir = unit(sub(centroid(straight[7].vertices), centroid(straight[0].vertices)));
    expect(Math.abs(dir[0])).toBeGreaterThan(0.9);
    expect(dir[0]).toBeGreaterThan(0);
    // Pieces alternate apex up/down (zigzag), so pieces 0 and 7 differ in z by a fixed offset.
    expect(Math.abs(dir[2])).toBeLessThan(0.5 * Math.abs(dir[0]));

    const all = straight.flatMap((p) => p.vertices.map((v) => v[0]));
    expect(Math.max(...all) - Math.min(...all)).toBeCloseTo(((N + 1) * A) / R2, 9);

    const joints = new Array(N - 1).fill(0) as JointTurn[];
    joints[3] = 2;
    const bent = buildSnake({ edge: A, joints });
    const sd = unit(sub(centroid(straight[7].vertices), centroid(straight[5].vertices)));
    const bd = unit(sub(centroid(bent[7].vertices), centroid(bent[5].vertices)));
    const dot = sd[0] * bd[0] + sd[1] * bd[1] + sd[2] * bd[2];
    expect(Math.abs(dot)).toBeLessThan(1e-6);
    expect(Math.abs(bd[2])).toBeGreaterThan(0.99);
    expect(Math.abs(bd[0])).toBeLessThan(1e-6);
  });

  it("pieceFaces has 1 rect, 2 square, 2 triangle faces with indices in 0..5", () => {
    const faces = pieceFaces();
    expect(faces).toHaveLength(5);
    expect(faces.filter((f) => f.kind === "rect")).toHaveLength(1);
    expect(faces.filter((f) => f.kind === "square")).toHaveLength(2);
    expect(faces.filter((f) => f.kind === "triangle")).toHaveLength(2);
    for (const f of faces) for (const i of f.indices) {
      expect(Number.isInteger(i)).toBe(true);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThanOrEqual(5);
    }
  });

  it("colors alternate i % 2; 24-piece straight snake has 12 of each", () => {
    const snake = buildSnake({ edge: A, joints: new Array(23).fill(0) as JointTurn[] });
    expect(snake).toHaveLength(24);
    snake.forEach((p, i) => expect(p.color).toBe(i % 2));
    expect(snake.filter((p) => p.color === 0)).toHaveLength(12);
    expect(snake.filter((p) => p.color === 1)).toHaveLength(12);
  });

  it("SnakeEngine.ts source has no imports or requires", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../SnakeEngine.ts"), "utf8");
    for (const line of src.split(/\r?\n/)) {
      expect(line).not.toMatch(/^\s*import\s/);
      expect(line).not.toMatch(/require\(/);
    }
  });
});
