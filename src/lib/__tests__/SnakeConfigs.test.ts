import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { buildSnake, isValidSnake } from '../SnakeEngine';
import type { SnakePiece, Vec3 } from '../SnakeEngine';
import {
  LAMP_POLE_PIECES,
  LAMP_HOOK_PIECES,
  lampSpec,
  LAMP_POLE_LENGTH,
  BENCH_SPECS,
  BENCH_UP,
  CONFIG_NOTES,
  FOUNTAIN_SPEC,
} from '../SnakeConfigs';

const centroid = (p: SnakePiece): Vec3 => {
  const c: Vec3 = [0, 0, 0];
  for (const v of p.vertices) for (let i = 0; i < 3; i++) c[i] += v[i] / p.vertices.length;
  return c;
};

const extents = (pieces: SnakePiece[]): Vec3 => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of pieces)
    for (const v of p.vertices)
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], v[i]);
        max[i] = Math.max(max[i], v[i]);
      }
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
};

describe('SnakeConfigs', () => {
  const allSpecs: Array<[string, ReturnType<typeof lampSpec>]> = [
    ['lamp default', lampSpec()],
    ['lamp 1-piece hook', lampSpec(1)],
    ...Object.entries(BENCH_SPECS).map(([k, s]) => [`bench ${k}`, s] as [string, typeof s]),
    ['fountain', FOUNTAIN_SPEC],
  ];

  it.each(allSpecs)('%s is valid with edge 0.45', (_name, s) => {
    expect(isValidSnake(s)).toBe(true);
    expect(s.edge).toBe(0.45);
  });

  it('has exactly 7 bench keys A-G, each <= 24 pieces, all distinct', () => {
    expect(Object.keys(BENCH_SPECS).sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(Object.keys(BENCH_UP).sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    for (const s of Object.values(BENCH_SPECS)) expect(s.joints.length + 1).toBeLessThanOrEqual(24);
    const set = new Set(Object.values(BENCH_SPECS).map((s) => JSON.stringify(s.joints)));
    expect(set.size).toBe(7);
  });

  it('lamp has pole + hook pieces, pole 8-9m along X, hook perpendicular', () => {
    const spec = lampSpec();
    const pieces = buildSnake(spec);
    expect(pieces.length).toBe(LAMP_POLE_PIECES + LAMP_HOOK_PIECES);
    expect(lampSpec(1).joints.length + 1).toBe(LAMP_POLE_PIECES + 1);

    const [ex] = extents(pieces.slice(0, LAMP_POLE_PIECES));
    expect(ex).toBeGreaterThanOrEqual(8);
    expect(ex).toBeLessThanOrEqual(9);
    expect(LAMP_POLE_LENGTH).toBeGreaterThanOrEqual(8);
    expect(LAMP_POLE_LENGTH).toBeLessThanOrEqual(9);

    const a = centroid(pieces[LAMP_POLE_PIECES - 1]);
    const b = centroid(pieces[pieces.length - 1]);
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len = Math.hypot(d[0], d[1], d[2]);
    expect(len).toBeGreaterThan(0);
    expect(Math.abs(d[0] / len)).toBeLessThan(0.2);
  });

  it('fountain bounding-box extents are each within 0.9-1.5m', () => {
    for (const e of extents(buildSnake(FOUNTAIN_SPEC))) {
      expect(e).toBeGreaterThanOrEqual(0.9);
      expect(e).toBeLessThanOrEqual(1.5);
    }
  });

  it('CONFIG_NOTES is an array of strings', () => {
    expect(Array.isArray(CONFIG_NOTES)).toBe(true);
    for (const n of CONFIG_NOTES) expect(typeof n).toBe('string');
  });

  it('SnakeConfigs.ts does not import three', () => {
    const src = readFileSync(resolve(__dirname, '../SnakeConfigs.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]three['"]|require\(\s*['"]three/);
  });
});
