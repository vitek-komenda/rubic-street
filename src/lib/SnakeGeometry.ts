import * as THREE from "three";

/**
 * SNAKE_MODULE — the fundamental Snake_Prism_Module scale (in meters).
 *
 * Every piece of snake street furniture (benches, street lights, fountain) is
 * built on this single 0.45m module. A straight run is `count` segments long,
 * each segment `size` (= SNAKE_MODULE) along the run axis.
 */
export const SNAKE_MODULE = 0.45;

/**
 * Rubik's Snake Geometry — AUTHORITATIVE straight-run model (SMOOTH SQUARE BAR
 * with a PAINTED diagonal pattern).
 *
 * A straight run of the Rubik's Snake is a SOLID rectangular bar with a clean
 * straight square silhouette: cross-section `size x size`, length `count*size`
 * along the run axis. The bar edges are STRAIGHT lines — there is NO jagged /
 * stepped / notched outline and NO exposed wedge silhouette sticking in or out.
 *
 * The Rubik's Snake look is a PATTERN PAINTED ON THE FLAT FACES, not geometry
 * that pokes in or out: each `size`-long segment's long-side face is split along
 * a DIAGONAL into a DARK triangle and a LIGHT triangle. The diagonal ALTERNATES
 * direction every segment, so the faces read as a continuous zigzag stripe up
 * the bar. This is a two-material (dark/light) surface split on a flat bar.
 *
 * The split is CONSISTENT across all four long-side faces of a given segment
 * (all four faces use the same diagonal orientation for that segment), so from
 * any viewing side you see ONE clean diagonal per segment face, flipping between
 * consecutive segments. Two triangles per face — never a criss-cross X.
 *
 * Bounding box for a `count`-segment 'y' run: X in [0, size], Y in [0, count*size],
 * Z in [0, size] — a full solid square bar (both cross-section extents == size).
 */

// ─── Geometry Helpers ────────────────────────────────────────────────────────

type V3 = [number, number, number];

function pushTri(
  pos: number[], norm: number[], idx: number[],
  a: V3, b: V3, c: V3, n: V3
): number {
  const base = pos.length / 3;
  pos.push(...a, ...b, ...c);
  norm.push(...n, ...n, ...n);
  idx.push(base, base + 1, base + 2);
  return 3; // index count
}

function pushQuad(
  pos: number[], norm: number[], idx: number[],
  a: V3, b: V3, c: V3, d: V3, n: V3
): number {
  const base = pos.length / 3;
  pos.push(...a, ...b, ...c, ...d);
  norm.push(...n, ...n, ...n, ...n);
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  return 6; // index count
}

// ─── Straight run: smooth square bar with painted diagonal (buildPrismColumn) ──

/**
 * buildPrismColumn — a STRAIGHT run rendered as ONE merged solid square bar with
 * the Rubik's Snake dark/light diagonal PAINTED on its flat faces.
 *
 * Geometry: a solid rectangular box occupying [0, size] on the two perpendicular
 * axes and [0, count*size] on the run axis, min corner re-grounded to the origin.
 * The silhouette is a clean straight square — no stepping, no wedges.
 *
 * Painted pattern: for each segment i (a `size`-long slice along the run axis)
 * and each of the FOUR long side faces, the face rectangle is split along ONE
 * diagonal into two triangles — one assigned to the DARK material group, one to
 * the LIGHT group. The diagonal orientation is CONSISTENT across all four side
 * faces of a segment, and FLIPS by i % 2 between consecutive segments, giving
 * the continuous zigzag stripe. The two end caps are dark quads.
 *
 * @param count - number of segments in the run (>= 1)
 * @param axis - run direction: 'x', 'y', or 'z'
 * @param size - per-segment length along the run axis (defaults to SNAKE_MODULE)
 * @param darkColor - hex color for the dark triangles / end caps
 * @param lightColor - hex color for the light triangles
 * @param apexAxis - retained for signature stability; unused by the painted-bar
 *   model (the diagonal is painted on the faces, not built into geometry).
 * @returns a THREE.Group wrapping a single two-material Mesh (callers use
 *   `.position` and add the group to scene groups, so this stays drop-in).
 */
export function buildPrismColumn(
  count: number,
  axis: "x" | "y" | "z",
  size: number = SNAKE_MODULE,
  darkColor: number,
  lightColor: number,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  apexAxis?: "x" | "y" | "z"
): THREE.Group {
  const s = size;
  const n = Math.max(1, Math.floor(count));

  // Canonical build: run along +Y. Cross-section spans [0, s] on the two
  // perpendicular axes; the run spans [0, n*s]. We build in canonical space and
  // map coordinates onto the requested run axis (a pure axis permutation, so the
  // bounding box stays a clean square bar).
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];
  let darkCount = 0;
  let lightCount = 0;

  // Map canonical (cross0, run, cross1) onto world coords for `axis`.
  //   axis 'y': run stays Y, cross axes X and Z  -> (c0, run, c1)
  //   axis 'x': run becomes X, cross axes Y and Z -> (run, c0, c1)
  //   axis 'z': run becomes Z, cross axes X and Y -> (c0, c1, run)
  const map = (cross0: number, run: number, cross1: number): V3 => {
    if (axis === "y") return [cross0, run, cross1];
    if (axis === "x") return [run, cross0, cross1];
    return [cross0, cross1, run]; // axis === 'z'
  };

  // Accumulate dark and light triangle indices separately so the geometry has
  // two contiguous material groups (dark = group 0, light = group 1).
  const darkIdx: number[] = [];
  const lightIdx: number[] = [];

  const pushTriTo = (target: number[], a: V3, b: V3, c: V3, nrm: V3) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    norm.push(...nrm, ...nrm, ...nrm);
    target.push(base, base + 1, base + 2);
  };
  const pushQuadTo = (target: number[], a: V3, b: V3, c: V3, d: V3, nrm: V3) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    norm.push(...nrm, ...nrm, ...nrm, ...nrm);
    target.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const addSplit = (
    LL: V3, LR: V3, UR: V3, UL: V3, faceNorm: V3, flip: boolean
  ) => {
    if (!flip) {
      pushTriTo(darkIdx, LL, LR, UR, faceNorm);
      pushTriTo(lightIdx, LL, UR, UL, faceNorm);
    } else {
      pushTriTo(darkIdx, LR, UR, UL, faceNorm);
      pushTriTo(lightIdx, LR, UL, LL, faceNorm);
    }
  };

  // Four long side faces of the bar (canonical cross-section square [0,s]^2 in
  // (cross0, cross1); run along +Y). For each segment i, run spans [lo, hi].
  //
  // The four faces and their outward normals (in canonical cross coords):
  //   face at cross0 = 0  (normal -cross0)
  //   face at cross0 = s  (normal +cross0)
  //   face at cross1 = 0  (normal -cross1)
  //   face at cross1 = s  (normal +cross1)
  // Their world normals are obtained via map on a direction (with run comp 0).
  const dirCross0Neg = map(-1, 0, 0);
  const dirCross0Pos = map(1, 0, 0);
  const dirCross1Neg = map(0, 0, -1);
  const dirCross1Pos = map(0, 0, 1);

  for (let i = 0; i < n; i++) {
    const lo = i * s;
    const hi = (i + 1) * s;
    const flip = i % 2 === 1;

    // Face cross0 = 0. Rectangle corners as run advances (lo→hi) and cross1 0→s.
    addSplit(
      map(0, lo, 0), // LL
      map(0, hi, 0), // LR
      map(0, hi, s), // UR
      map(0, lo, s), // UL
      dirCross0Neg,
      flip
    );
    // Face cross0 = s.
    addSplit(
      map(s, lo, 0),
      map(s, hi, 0),
      map(s, hi, s),
      map(s, lo, s),
      dirCross0Pos,
      flip
    );
    // Face cross1 = 0.
    addSplit(
      map(0, lo, 0),
      map(0, hi, 0),
      map(s, hi, 0),
      map(s, lo, 0),
      dirCross1Neg,
      flip
    );
    // Face cross1 = s.
    addSplit(
      map(0, lo, s),
      map(0, hi, s),
      map(s, hi, s),
      map(s, lo, s),
      dirCross1Pos,
      flip
    );
  }

  // End caps (dark) at run = 0 and run = n*s.
  const runLen = n * s;
  const capNegDir = map(0, -1, 0);
  const capPosDir = map(0, 1, 0);
  pushQuadTo(
    darkIdx,
    map(0, 0, 0),
    map(s, 0, 0),
    map(s, 0, s),
    map(0, 0, s),
    capNegDir
  );
  pushQuadTo(
    darkIdx,
    map(0, runLen, 0),
    map(0, runLen, s),
    map(s, runLen, s),
    map(s, runLen, 0),
    capPosDir
  );

  // Concatenate: dark group first, then light group.
  darkCount = darkIdx.length;
  lightCount = lightIdx.length;
  for (const v of darkIdx) idx.push(v);
  for (const v of lightIdx) idx.push(v);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geo.setIndex(idx);
  geo.addGroup(0, darkCount, 0);
  geo.addGroup(darkCount, lightCount, 1);

  const darkMat = new THREE.MeshLambertMaterial({
    color: darkColor,
    side: THREE.DoubleSide,
  });
  const lightMat = new THREE.MeshLambertMaterial({
    color: lightColor,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, [darkMat, lightMat]);

  // Re-ground the min corner to the origin (it already is by construction, but
  // keep this explicit so callers can rely on a [0..] bounding box).
  const group = new THREE.Group();
  group.add(mesh);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  group.position.sub(box.min);

  return group;
}

// ─── Single-segment bar (retained export; some callers/tests import it) ───────

/**
 * buildSnakeSegment — a single-segment straight bar (a `size`-long slice of the
 * painted square bar). Kept for API stability; delegates to buildPrismColumn.
 *
 * Returns a THREE.Group wrapping the two-material mesh, bounding box
 * [0, size]^3 for the default 'y' orientation.
 *
 * @param size - segment size (defaults to SNAKE_MODULE)
 * @param darkColor - hex dark color
 * @param lightColor - hex light color (defaults to darkColor if omitted)
 */
export function buildSnakeSegment(
  size: number = SNAKE_MODULE,
  darkColor: number,
  lightColor: number = darkColor
): THREE.Group {
  return buildPrismColumn(1, "y", size, darkColor, lightColor);
}

// ─── Legacy chain builder (retained for the fountain) ─────────────────────────
//
// `buildSnakeChain` builds a FOLDED chain of legacy wedge segments connected
// flush at their square faces. The fountain globe relies on this fold behavior,
// so it is kept intact (it is NOT the straight-run model — straight runs use
// `buildPrismColumn` above). Do not use it for straight furniture.

/**
 * buildLegacySegment — a single right isosceles triangular prism (half a `size`
 * cube) with its two square LEG faces split diagonally into a dark and a light
 * half, used only by the legacy `buildSnakeChain` fold (the fountain globe).
 */
function buildLegacySegment(
  size: number,
  darkColor: number,
  lightColor: number
): THREE.Mesh {
  const s = size;
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];
  let darkCount = 0;

  const hn = 1 / Math.SQRT2;

  // DARK group (group 0).
  darkCount += pushTri(pos, norm, idx, [0, 0, 0], [0, 0, s], [s, 0, 0], [0, -1, 0]);
  darkCount += pushTri(pos, norm, idx, [0, s, 0], [s, s, 0], [0, s, s], [0, 1, 0]);
  darkCount += pushTri(pos, norm, idx, [0, 0, 0], [s, 0, 0], [s, s, 0], [0, 0, -1]);
  darkCount += pushTri(pos, norm, idx, [0, 0, 0], [0, s, 0], [0, s, s], [-1, 0, 0]);

  // LIGHT group (group 1).
  let lightCount = pushTri(pos, norm, idx, [0, 0, 0], [s, s, 0], [0, s, 0], [0, 0, -1]);
  lightCount += pushTri(pos, norm, idx, [0, 0, 0], [0, s, s], [0, 0, s], [-1, 0, 0]);
  lightCount += pushQuad(pos, norm, idx, [s, 0, 0], [s, s, 0], [0, s, s], [0, 0, s], [hn, 0, hn]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geo.setIndex(idx);
  geo.addGroup(0, darkCount, 0);
  geo.addGroup(darkCount, lightCount, 1);

  const darkMat = new THREE.MeshLambertMaterial({ color: darkColor, side: THREE.DoubleSide });
  const lightMat = new THREE.MeshLambertMaterial({ color: lightColor, side: THREE.DoubleSide });
  return new THREE.Mesh(geo, [darkMat, lightMat]);
}

/**
 * buildSnakeChain — LEGACY folded chain (used by the fountain globe only).
 *
 * Builds a chain of `numSegments` legacy wedge segments connected flush at their
 * square faces, applying the per-joint `angles` (0/90/180/270°) to fold the
 * chain. Kept intact so the fountain retains its current look.
 *
 * @param numSegments - number of segments
 * @param segmentSize - segment edge size (defaults to SNAKE_MODULE)
 * @param angles - joint angles in degrees (length numSegments-1)
 * @param darkColor - hex color for dark faces
 * @param lightColor - hex color for the light faces
 */
export function buildSnakeChain(
  numSegments: number,
  segmentSize: number = SNAKE_MODULE,
  angles: number[],
  darkColor: number,
  lightColor: number
): THREE.Group {
  const group = new THREE.Group();
  const s = segmentSize;

  const entryLocal = new THREE.Matrix4().set(
    1, 0, 0, s / 2,
    0, 1, 0, s / 2,
    0, 0, 1, 0,
    0, 0, 0, 1
  );
  const entryLocalInv = entryLocal.clone().invert();

  const exitLocal = new THREE.Matrix4().set(
    0, 0, -1, 0,
    0, 1, 0, s / 2,
    1, 0, 0, s / 2,
    0, 0, 0, 1
  );

  let jointFrame = entryLocal.clone();

  for (let i = 0; i < numSegments; i++) {
    const seg = buildLegacySegment(s, darkColor, lightColor);

    const segWorld = new THREE.Matrix4().multiplyMatrices(jointFrame, entryLocalInv);
    seg.applyMatrix4(segWorld);
    group.add(seg);

    if (i >= numSegments - 1) break;

    const exitWorld = new THREE.Matrix4().multiplyMatrices(segWorld, exitLocal);
    const angle = i < angles.length ? angles[i] : 0;
    if (angle !== 0) {
      const rotZ = new THREE.Matrix4().makeRotationZ((angle * Math.PI) / 180);
      exitWorld.multiply(rotZ);
    }
    jointFrame = exitWorld;
  }

  return group;
}
