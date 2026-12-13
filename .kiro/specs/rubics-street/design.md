# Design Document: Rubic's Street

## Overview

Rubic's Street is a single-page Next.js application that combines a static introductory section with an interactive Three.js 3D scene. The page tells a visual story: buildings shaped like mirror cubes line an uphill street, transitioning from chaotic unsolved geometry at the bottom to clean solved geometry at the top.

The application has two distinct rendering layers:

1. **React/HTML layer** — the introductory section (title, subtitle, sketch image, Erno Rubik text) rendered as standard DOM elements with the e-ink grayscale aesthetic.
2. **Three.js/WebGL layer** — the 3D street scene rendered into a `<canvas>` element, with a React-managed controls panel overlaid on top.

The architecture keeps Three.js entirely client-side. Because Next.js performs server-side rendering, all Three.js initialization is deferred to `useEffect` hooks (or a dynamically imported component with `ssr: false`) to avoid `window`/`document` access during SSR.

### Key Design Decisions

- **No React Three Fiber**: The requirements specify Three.js directly. Using raw Three.js gives full control over the render loop and geometry construction without an additional abstraction layer.
- **Dynamic import for the 3D canvas**: The Three.js component is loaded with `next/dynamic` and `{ ssr: false }` to prevent SSR errors.
- **Geometry merging per building**: Each building's 27 cuboid pieces are merged into two `BufferGeometry` objects (body + stickers) using `BufferGeometryUtils.mergeGeometries`. This reduces draw calls from 27 × 12 × 2 = 648 to 24 (2 per building).
- **Discrete scramble levels, not interpolation**: Each building has an integer Scramble_Level (0 = solved, N = N layer moves applied). Each Layer_Move rotates exactly 9 adjacent pieces by 90° around the cube's central axis as a rigid group. Buildings do not animate; their geometry is fixed at scene initialization. No interpolation between states — every piece is always at an exact 90° multiple.
- **Snake engine kept separate**: `SnakeEngine.ts` is a single dependency-free file so it can be reused elsewhere (for example behind a microservice). Rendering is a thin adapter in `SnakeGeometry.ts`; furniture shapes are recorded joint sequences, not hand-placed meshes.
- **Static export (zero serverless)**: The app is a fully static Next.js export (`output: "export"`), emitted to `out/`. There is no server runtime. `next start` does NOT work with a static export; the local preview is served with a static file server (`npx serve out -l 3000`). `npm run build` (= `next build`) must be run with port 3000 free — the `serve` process locks `out/` and causes EPERM/ENOTEMPTY on rebuild, so `npm run stop` (a script that finds and kills whatever LISTENS on port 3000) is run before every rebuild.
- **Intro sketch asset**: The intro section (`IntroSection.tsx`) shows `/sketch.jpg` — a web-optimized preview (~960px, resized from the original `sketch-v1.png`). Kept under `public/` so it is copied verbatim into the static export.

---

## Architecture

```mermaid
graph TD
    A[Next.js Page - pages/index.tsx] --> B[IntroSection Component]
    A --> C[SceneSection Component]
    C --> D[StreetScene - dynamic import, ssr:false]
    D --> E[ThreeSceneManager]
    D --> F[ControlsPanel Component]
    E --> G[SceneBuilder]
    E --> H[BuildingFactory]
    E --> I[LightingManager]
    E --> J[CameraController]
    F -->|slider values| J
    F -->|slider values| I
    G --> H
    H --> K[MirrorCubeGeometry]
```

### Module Responsibilities

| Module | Responsibility |
|---|---|
| `pages/index.tsx` | Page entry point; composes IntroSection and SceneSection |
| `components/IntroSection.tsx` | Title, subtitle, sketch image, Erno Rubik text |
| `components/SceneSection.tsx` | Wrapper div that hosts the canvas and controls panel |
| `components/StreetScene.tsx` | Dynamically imported; owns the Three.js lifecycle |
| `components/ControlsPanel.tsx` | Six labeled sliders; pure React, no Three.js dependency |
| `lib/ThreeSceneManager.ts` | Initializes renderer, scene, camera; owns the animation loop |
| `lib/SceneBuilder.ts` | Constructs street geometry, places buildings |
| `lib/BuildingFactory.ts` | Creates a single building Group (body + stickers) at a given Scramble_Level |
| `lib/MirrorCubeGeometry.ts` | Generates the merged BufferGeometry for a mirror cube |
| `lib/LightingManager.ts` | Manages ambient + directional lights; exposes sun position API |
| `lib/CameraController.ts` | Translates slider values into camera position/rotation |
| `lib/SnakeEngine.ts` | Standalone Rubik's Snake engine: piece geometry, joint turns, colors, final-pose collision check. No imports. |
| `lib/SnakeGeometry.ts` | Three.js adapter that turns engine output into meshes and groups |
| `lib/SnakeConfigs.ts` | Recorded, validated joint sequences for benches A-G, lamp and fountain |
| `lib/SnakeSearch.ts` | Pure search helper (engine only) used to find the recorded sequences |

---

## Components and Interfaces

### ControlsPanel

```typescript
interface SliderConfig {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

interface ControlsPanelProps {
  onStreetPositionChange: (value: number) => void;      // 0.0 – 1.0
  onCameraHeightChange: (value: number) => void;        // 1.7m – 400m
  onCameraHRotationChange: (value: number) => void;     // 0° – 360°
  onCameraVTiltChange: (value: number) => void;         // -90° – +60°
  onSunAzimuthChange: (value: number) => void;          // 0° – 360°
  onSunElevationChange: (value: number) => void;        // 0° – 90°
}
```

Default values:
- Street Position: `0.0`
- Camera Height: `1.7` (street-level walking view)
- Camera H Rotation: computed from uphill direction (see CameraController)
- Camera V Tilt: `10`
- Sun Azimuth: `135` (southeast, a natural default)
- Sun Elevation: `45`

### ThreeSceneManager

```typescript
interface SceneManagerOptions {
  canvas: HTMLCanvasElement;
  onReady?: () => void;
}

class ThreeSceneManager {
  constructor(options: SceneManagerOptions);
  setStreetPosition(t: number): void;       // 0.0 – 1.0
  setCameraHeight(h: number): void;         // 1.7 – 400
  setCameraHRotation(deg: number): void;    // 0 – 360
  setCameraVTilt(deg: number): void;        // -90 – +60
  setSunAzimuth(deg: number): void;         // 0 – 360
  setSunElevation(deg: number): void;       // 0 – 90
  handleResize(): void;
  dispose(): void;
}
```

### MirrorCubeGeometry

```typescript
interface PieceSize {
  x: number;
  y: number;
  z: number;
}

interface MirrorCubeConfig {
  scrambleMoves: number;   // integer: 0 = solved, N = N layer moves applied
  totalSize: number;       // overall bounding box side length in meters (24 for buildings)
}

function buildMirrorCubeGeometry(config: MirrorCubeConfig): MirrorCubeResult;
```

Where `MirrorCubeResult = { bodyGeometry: THREE.BufferGeometry, stickerGeometry: THREE.BufferGeometry }`

### BuildingFactory

```typescript
interface BuildingOptions {
  scrambleMoves: number;   // integer: 0 = solved, N = N layer moves applied
  side: 'left' | 'right';
  index: number;           // 0 (uphill, solved) – 11 (downhill, most scrambled)
}

function createBuilding(options: BuildingOptions): THREE.Group;
```

### LightingManager

```typescript
class LightingManager {
  constructor(scene: THREE.Scene);
  setAzimuth(deg: number): void;
  setElevation(deg: number): void;
}
```

Sun position is computed from azimuth and elevation using spherical-to-Cartesian conversion:

```
x = cos(elevation) * sin(azimuth)
y = sin(elevation)
z = cos(elevation) * cos(azimuth)
```

The `DirectionalLight.position` is set to this vector (scaled to a large radius), and `DirectionalLight.target` remains at the scene origin.

### CameraController

```typescript
class CameraController {
  constructor(camera: THREE.PerspectiveCamera, streetPath: THREE.CatmullRomCurve3);
  setStreetPosition(t: number): void;
  setCameraHeight(h: number): void;
  setHRotation(deg: number): void;
  setVTilt(deg: number): void;
}
```

The camera's world position is derived from `streetPath.getPoint(t)`. The base look direction is the street tangent at `t`. H rotation is applied as a yaw offset around the world Y axis; V tilt is applied as a pitch offset.

---

## Data Models

### Mirror Cube Piece Layout

A mirror cube is a 3×3×3 arrangement of 27 cuboid pieces. Unlike a standard Rubik's cube, each piece has a **permanently distinct, non-uniform size** — the dimensions never change regardless of solved or scrambled state. In the **solved state**, all pieces are aligned in their home positions, producing a compact rectangular prism. In the **scrambled state**, Layer_Moves displace pieces to different grid positions and rotate them, creating an irregular, spiky silhouette because the non-uniform pieces no longer fill each slot seamlessly.

#### Piece Size Definition

The 3×3×3 grid is indexed `(i, j, k)` where each index is 0, 1, or 2 along the X, Y, Z axes respectively.

For each axis, three "slice widths" define the piece dimensions (measured from a real mirror cube, normalized to sum = 1.0):
- X axis: `[0.5083, 0.3322, 0.1595]` (from 30.6mm, 20mm, 9.6mm)
- Y axis: `[0.4419, 0.3322, 0.2259]` (from 26.6mm, 20mm, 13.6mm)
- Z axis: `[0.3672, 0.3322, 0.3007]` (from 22.1mm, 20mm, 18.1mm)

These are the canonical values from the Mirror_Cube_Dimensions requirement. All buildings use these exact proportions. The middle slice (index 1) is always 20mm on each axis — the rotation axis passes through its center.

A piece at grid position `(i, j, k)` has dimensions:
- width = sliceX[i] × totalSize
- height = sliceY[j] × totalSize
- depth = sliceZ[k] × totalSize

#### Scramble Simulation

Buildings do NOT use interpolation. Instead, a deterministic scramble sequence of Layer_Moves is partially replayed:

- `scrambleMoves = 0`: no moves applied → solved cube (perfect rectangular prism)
- `scrambleMoves = N`: the first N moves from the scramble sequence are applied

Each Layer_Move selects a layer (9 pieces sharing the same index along one axis) and rotates them all together by 90° around the cube's central axis. Consecutive moves always use a different axis (e.g. Y, X, Z, Y, X, Z...).

The rotation axis passes through the center of the middle slice element (index 1) on each axis — NOT through the geometric center of the bounding box.

#### Piece Position

Each piece's center position is computed from the cumulative sum of slice widths along each axis, offset so the center of the middle slice (index 1) is at the origin:

```
originOffset = sliceX[0] + sliceX[1] / 2
centerX(0) = sliceX[0] / 2 - originOffset
centerX(1) = 0  (middle slice center = origin)
centerX(2) = sliceX[0] + sliceX[1] + sliceX[2] / 2 - originOffset
```

#### Geometry Construction

For each of the 27 pieces:
1. Create a `THREE.BoxGeometry(w, h, d)` with the piece's dimensions.
2. Create sticker `ShapeGeometry` on exposed faces (rounded rectangles inset 5% from edge).
3. Apply rotation quaternion (from accumulated Layer_Moves) and translate to grid position.
4. Merge all 27 body geometries into one; merge all sticker geometries into one.

The result is a `MirrorCubeResult` containing `bodyGeometry` and `stickerGeometry`.

### Scale Convention

1 world unit = 1 meter. All dimensions in this document are in meters unless stated otherwise.

- Street length: ~500m
- Building height: ~24m (8 floors × 3m per floor)
- Building footprint: derived from Mirror_Cube_Dimensions scaled to 24m total side length

### Street Path

The street is defined as a `THREE.CatmullRomCurve3` with control points that rise in Y from the camera end to the far end, creating the uphill slope over 500 meters:

```typescript
const streetPath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),            // downhill end (camera start)
  new THREE.Vector3(0, 16, -166),        // lower quarter
  new THREE.Vector3(0, 33, -333),        // upper quarter
  new THREE.Vector3(0, 50, -500),        // uphill end
]);
```

The total elevation change is ~50m over 500m (a ~10% grade — steep but walkable, matching a hilly urban street). The exact elevation values may be tuned for visual impact.

The road surface mesh is a `PlaneGeometry` subdivided along the Z axis and displaced in Y to follow the curve. The road width is approximately 7m (two standard lanes at 3.5m each), widening at parking bay locations.

### Road Surface and Markings

The road is dark asphalt (#333333) rendered with `MeshLambertMaterial`. Its geometry follows the street path curve and includes widenings at parking bay locations.

#### Edge Lines

Two solid white (#EEEEEE) edge lines run the full length of the road. These are not simple straight lines — they follow the SMOOTH INTERPOLATED contour of the parking-bay outer bulges:
- Where a bay bulges the road edge outward, the solid edge line eases outward along the same smooth interpolated curve, runs parallel through the parking zone, then eases back inward — no angular corners, no wobble
- Between bays, the edge line returns to the normal road width
- The outer-bulge contour is a lateral X-offset function of Z built with a smoothstep / cubic-ease (or spline) ease-in and ease-out (see Parking Bays); the edge-line path uses the exact same offset function as the road mesh edge so the two coincide
- Geometry (as built): a single `THREE.BufferGeometry` **flat quad strip** per side. The edge centerline is sampled densely along Z (every `EDGE_SAMPLE_STEP = 0.5m`) at the bulged edge X (`baseX + side * edgeOffsetForSide(z)`) and the true ground height (`getGroundY + LINE_Y_OFFSET`). Two rails are offset by `+/-LINE_WIDTH/2` along the HORIZONTAL normal (perpendicular to the XZ tangent, ignoring Y) and triangulated into a flat ribbon. This is intentional: earlier attempts using `THREE.TubeGeometry` along a CatmullRom path rolled (Frenet-frame twist) on tight bay curves and turned a face of the square cross-section toward the camera, producing an extra white sliver. The flat quad strip has no roll and no self-crossing.
- Line width: `LINE_WIDTH = 0.15m` (15cm real-world road marking width)
- Position: `LINE_Y_OFFSET = 0.02m` above the road surface, plus a strong negative `polygonOffset` (factor -4, units -8) and `renderOrder` on the shared marking material so the flat decals stay on top of the sloped road without z-fighting (the standard decal approach; depthWrite/depthTest stay on, DoubleSide).

Note: only the OUTER edge line (the bulge contour) is solid. The road-side lane-separating boundary line inside each bay is DASHED (see Parking Bay Markings).

#### Center Dashes

A dashed white center line divides the road into two lanes:
- Dash length: 1m
- Gap length: 1m
- Line width: ~0.15m
- Color: #EEEEEE (near-white)
- Position: centered on road, Y + 0.01 above surface

#### Parking Bay Markings

Each parking bay holds on-street **parallel** parking spaces running ALONG the street direction (not perpendicular). Markings inside a bay consist of two kinds of lines:

- **Road-side boundary line (DASHED)**: a single dashed line running PARALLEL to the road along the road-side edge of the pocket. It separates the parking lane inside the bulge from the through-traffic lane. This boundary is DASHED (not solid).
- **Perpendicular tick dividers (DASHED)**: short tick lines crossing from the outer bulge edge inward to the dashed boundary line, dividing the bay into individual parallel spaces.

Space dimensions (parallel parking):
- Space width: 2.4–2.5m (lateral extent of the pocket)
- Space length: 6.0m (along the road direction)

Dash pattern (both the dashed boundary line and the tick dividers):
- Dash length: 0.4m (40cm)
- Gap length: 0.3m (30cm)
- Line width: ~0.10m

The dashed boundary line follows the smooth interpolated road-side edge of the pocket; the perpendicular tick dividers are spaced every 6.0m along it to delineate each parallel space.

All road markings use `MeshBasicMaterial` color `#EEEEEE` — no shading needed for thin flat paint geometry.

### Parking Bays

Parking bays are SMOOTH INTERPOLATED outward bulges of the road edge on one side, alternating between left and right along the street:

- **Shape**: The road edge eases outward to create the bay, runs approximately parallel through the parking zone, then eases back inward — a smooth outward bump-out, not a separate rectangle. The bay is an integral part of the road mesh. The rendered outline MUST be a clean smooth curve with NO angular corners and NO wobbly or jagged segments.
- **Smooth geometry approach**: Model the bay as a lateral X-offset function of Z, `bayOffset(z)`. The ease-in and ease-out transitions use `smoothstep` (or a cubic ease / spline) so the outline is C¹-smooth:

  ```typescript
  function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  // z0..z1 = ease-out zone, z1..z2 = parallel zone, z2..z3 = ease-in zone
  function bayOffset(z: number, depth: number): number {
    if (z < z0 || z > z3) return 0;
    if (z < z1) return depth * smoothstep(z0, z1, z);      // ease outward
    if (z < z2) return depth;                               // parallel run
    return depth * (1 - smoothstep(z2, z3, z));             // ease back in
  }
  ```

  This same `bayOffset` is applied to the road mesh edge vertices AND to the solid edge-line path so they coincide exactly.
- **Alternation & staggering (as built)**: Bays sit in the gaps between consecutive same-side buildings (left indices [0,2,4,6,8,10], right [1,3,5,7,9,11]). Bays alternate sides AND are STAGGERED along Z by `STAGGER = PARKING_SPACE_LENGTH = 6m` (left bays shifted -3m, right bays +3m from their gap midpoint) so no left bay is directly opposite a right bay.
- **Parking type & dimensions (as built)**: On-street PARALLEL parking spaces running ALONG the street. Each bay holds `spaces = 5` cars (`PARKING_SPACE_LENGTH = 6.0m` each), giving a flat parallel run `parallelLength = spaces * 6.0 = 30m`, plus a `BAY_EASE_LENGTH = 3m` smoothstep ease-out and ease-in on each end. Pocket depth `BAY_DEPTH = 2.5m`. The single source of truth is `getBays(streetPath)` in `RoadMarkings.ts`, consumed by both the road mesh (SceneBuilder) and the markings so asphalt bulge and painted lines coincide exactly.
- **Material**: Same dark asphalt (#333333) as the road.
- **Edge line behavior**: The solid edge line follows the smooth interpolated outer-bulge contour (`bayOffset`), easing outward, running parallel, and easing back in. The road-side lane-separating boundary line is DASHED (see Parking Bay Markings).

### Sidewalk

The sidewalk occupies the space between the road edge (or parking bay edge) and the building platforms:

- **Minimum walking width**: 3m clear of obstacles at all points
- **Material**: Lighter gray than the road (~#666666 or similar) to distinguish from asphalt
- **Tree pits**: Circular openings (~1.5m diameter) at regular intervals along the sidewalk where there are no parking bays. Positioned on the same lateral line as the center of the parking bays (same distance from road centerline as the middle of a bay).
- **Bench placement**: Snake_Bench objects are paired with tree pits — each tree has an adjacent bench.
- **Geometry**: Flat plane segments following the road contour, at the same elevation as the road (or slightly raised ~0.15m like a real curb).

### Street Furniture

All street furniture is built from one reusable **Snake_Engine** (`src/lib/SnakeEngine.ts`) that models a real Rubik's Snake: a chain of identical triangular prisms where every pair of neighbours is joined at a **square face** that can be turned in 90° steps. **Benches** use at most 24 pieces (a standard snake has exactly 24, 12 of one color alternating with 12 of the other). **Street lights and fountains** use the same pieces and the same joint rules but MAY use more than 24 pieces, so the piece count can follow the natural height or diameter of the object. No group scaling is applied; size comes only from the piece edge `A = SNAKE_MODULE = 0.45m` and the piece count.

> **Supersedes earlier models.** This section replaces the previous "base-to-base, alternating-apex chain" description and the earlier half-cube, painted-diagonal and `buildPrismColumn` descriptions. The definitions below come directly from the owner's coordinate specification and are authoritative.

#### Snake Engine (standalone, reusable)

**File and purity rules.** The engine is ONE self-contained TypeScript file, `src/lib/SnakeEngine.ts`, with **no imports at all** (no `three`, no React, no Next.js, no DOM, no Node APIs). It takes and returns plain JSON-serializable data (numbers, arrays, plain objects), so it can be copied into another project or wrapped by a microservice without changes. All rendering lives in a separate adapter (see "Snake_Geometry_Adapter").

**The piece.** Let `A` be the length of a square-face edge. One piece is a triangular prism with two square faces (A × A), one rectangular face (A × A·√2), and two triangular faces (right isosceles, legs A, hypotenuse A·√2). Canonical vertices `[x, y, z]`:

| Vertex | Coordinates |
|---|---|
| P0 | `[0, 0, 0]` |
| P1 | `[A·√2, 0, 0]` |
| P2 | `[A·√2, A, 0]` |
| P3 | `[0, A, 0]` |
| P4 | `[0.5·A·√2, 0, A/√2]` |
| P5 | `[0.5·A·√2, A, A/√2]` |

Faces by vertex index: rectangular `P0 P1 P2 P3`; left square `P0 P4 P5 P3`; right square `P1 P4 P5 P2`; triangles `P0 P1 P4` (y = 0) and `P3 P2 P5` (y = A). The edge `P4–P5` is the right-angle ridge. With `A = 0.45m` the rectangular face is 0.45 × 0.64m and the piece is 0.32m tall.

**The straight neighbour.** At Joint_Turn 0 the next piece shares the right square face of the previous piece. In the owner's labels: `P6 = P4`, `P7 = P5`, `P11 = P1`, `P10 = P2`, `P8 = [A·√2 + A/√2, 0, A/√2]`, `P9 = [A·√2 + A/√2, A, A/√2]`. Its right angle sits on the shared edge `P1–P2` and its rectangular face is `P4 P8 P9 P5`, so consecutive pieces form an alternating up/down triangle zigzag.

**Placement rule (derived, verified by test against the table above).** The joint face alternates with piece parity, because after the 180° flip the face shared with the previous piece is the new piece's own right face, so its free face is its left face. Even pieces use the right square face (indices 1,4,5,2): center `C = [3·A·√2/4, A/2, A·√2/4]`, outward normal `n = [1, 0, 1]/√2`. Odd pieces use the left square face (indices 0,4,5,3): center `C' = [A·√2/4, A/2, A·√2/4]`, outward normal `n' = [-1, 0, 1]/√2`. The straight neighbour is the piece rotated 180° about the axis through that face center parallel to Y. A Joint_Turn of `q` quarter turns then rotates that piece (and everything after it) right-handed about the outward normal through the face center by `q·90°`. In matrix form, with `T_0 = identity`, `(C_k, n_k) = (C, n)` for even `k` and `(C', n')` for odd `k`:

```
T_{k+1} = T_k · Rot(n_k, C_k, q_k · 90°) · Rot(Y-axis through C_k, 180°)
vertices of piece k = T_k applied to P0..P5
```

Because every piece is placed from the same canonical vertices, vertex index `i` of any piece plays the same role (indices 0–3 are its rectangular face, 4–5 its ridge). The owner's labels P6–P11 describe the same vertex SET as the engine's piece 1, not the same order.

**Joint turn.** A joint is an integer `q ∈ {0, 1, 2, 3}` (quarter turns). One quarter turn (`q = 1`) is the right-handed rotation about `n` that moves, on the first joint of a straight chain, `P4 → P1 → P2 → P5 → P4` (the owner's example: `P5 = P10`, `P2 = P11`, `P1 = P6`, `P4 = P7`). All later pieces move rigidly with the turn. The four vertices of the shared square face stay shared for every `q`.

**Colors.** Piece `i` has color index `i mod 2`, so a 24-piece snake has 12 pieces of each color alternating along the chain. The engine only returns the index (0 or 1); the adapter maps it to a grayscale color.

**Collision rule.** Only the FINAL pose is checked. The turning motion is not checked, because a real snake has slack between the square faces and tolerates corner contact while turning. In the final pose, two non-adjacent pieces collide when their solid interiors overlap by more than a tolerance (default `1e-6·A`). Face, edge or point contact is not a collision. Adjacent pieces always share a face and are never compared. The test is a separating-axis test on the two convex prisms (face normals plus edge cross products) with a bounding-sphere early-out.

**Public interface.**

```typescript
// src/lib/SnakeEngine.ts  (no imports)
export type Vec3 = [number, number, number];
export type JointTurn = 0 | 1 | 2 | 3;               // quarter turns about the shared square face

export interface SnakeSpec {
  edge: number;                                       // A, square-face edge length (meters)
  joints: JointTurn[];                                // pieceCount - 1 entries; pieceCount >= 1
}
export interface SnakePiece {
  index: number;
  color: 0 | 1;                                       // index mod 2
  vertices: Vec3[];                                   // 6 entries, canonical P0..P5 order
}
export interface PieceFace { kind: "rect" | "square" | "triangle"; indices: number[] }

export function buildSnake(spec: SnakeSpec): SnakePiece[];
export function pieceFaces(): PieceFace[];            // face table by vertex index (same for all pieces)
export function findCollisions(pieces: SnakePiece[], tolerance?: number): Array<[number, number]>;
export function isValidSnake(spec: SnakeSpec, tolerance?: number): boolean;
export function tryTurnJoint(
  spec: SnakeSpec, jointIndex: number, quarterTurns: number, tolerance?: number
): { ok: true; spec: SnakeSpec } | { ok: false; spec: SnakeSpec; collisions: Array<[number, number]> };
```

`tryTurnJoint` adds `quarterTurns` (mod 4) to the joint, evaluates only the final pose, and on a collision returns `ok: false` with the original spec unchanged.

**Derived facts the tests must confirm.**
- A straight run of `n` pieces spans `(n + 1)·A/√2` along its axis (X) and is a flat strip A thick (Y) and A/√2 tall (Z). With `A = 0.45m`, 26 pieces span about 8.6m.
- On an otherwise straight run, a joint with `q = 2` redirects every later piece's run axis by 90° from X to Z (to -Z when the joint index is even, +Z when odd). `q = 1` and `q = 3` tilt the run to `(0.5, ∓0.707, ±0.5)`-type diagonals (45° out of the X axis, not axis-aligned). This is the bend used for the lamp hook and the L-shaped bench.

**Snake_Geometry_Adapter.** `src/lib/SnakeGeometry.ts` is the only snake module that imports `three`. It takes `SnakePiece[]` from the engine and builds flat-shaded `BufferGeometry` (5 faces per piece: 2 triangles, 2 squares, 1 rectangle), merged into two meshes (one per color index) with grayscale `MeshLambertMaterial`s. It exports `SNAKE_MODULE = 0.45` and the helpers furniture builders need (create a Group from a spec, align a run axis to a world axis, rest the object on y = 0). The old `buildPrismColumn`, `buildSnakeChain` and `buildSnakeSegment` builders are removed.

**Furniture configurations.** Each object is a recorded `SnakeSpec` (a constant joint sequence) in `src/lib/SnakeConfigs.ts`, plus a placement transform. Sequences are found once with a search helper (`src/lib/SnakeSearch.ts`, pure, uses only the engine) that explores joint turns, prunes colliding poses and scores shapes against the target (straight pole plus 90° hook, bench silhouette, ball). Every recorded sequence is re-validated by `isValidSnake` in a test. If no collision-free sequence reaches a target silhouette, the nearest valid one is recorded and reported to the owner instead of relaxing the engine rules.

**Visual pattern (hard design requirement).** Pieces alternate between two grayscale colors along the chain, so the triangular side faces read as an alternating light/dark zigzag of triangles. Furniture MUST NEVER render as a plain solid block or smooth surface, and the pattern must be visible along the whole length of a lamp pole from street level. Furniture is oriented so the triangular side faces (the engine's ±Y faces) look toward the road.

#### Snake_Bench (7 varieties)

Benches are built on the 0.45m edge with at most 24 pieces each (a valid Rubik's Snake budget). Material: alternating dark (`#333333`) and light (`#CCCCCC`) pieces. Realistic proportions: seat height ≈ 0.45m, seat width ≈ 0.45m, depth ≈ 0.55m, length ≈ 1.4–1.8m for the long types (a straight run of 4–5 pieces spans 1.6–1.9m), overall height ≈ 0.9m for types with a raised backrest. The longest axis lies parallel to the street (Z) and the seat faces the road.

Each type is a target silhouette realized by a recorded, collision-free joint sequence. Where two types would otherwise collapse to the same sequence (for example A and B), the search selects different valid sequences so the two stay visually distinct.

| Type | Pieces | Target silhouette | Approximate size |
|---|---|---|---|
| A — Straight bar bench | ≤ 24 | Straight run (all joints 0) laid flat, backless | ~1.4–1.9m long × 0.45m |
| B — Flat zigzag bar bench | ≤ 24 | Flat run whose joint turns give a visibly different zigzag from A, backless | ~1.4–1.8m long × 0.45m |
| C — Sofa/lounger bench | ≤ 24 | Straight seat run with a half-turn joint (q = 2) near one end that raises the last pieces as a backrest or armrest | ~1.4–1.8m long, ~0.9m tall at back end |
| D — Trough bench | ≤ 24 | Straight seat run with half-turn joints near BOTH ends raising two armrests | ~1.4–1.8m long, ~0.9m tall at ends |
| E — Peaked/sawtooth ridge bench | ≤ 24 | Run whose joint turns lift pieces into a row of triangular peaks, backless | ~1.2–1.6m long × ~0.45–0.9m tall |
| F — L-shaped corner bench | ≤ 24 | Straight run with one half-turn joint in the middle, giving a 90° corner | ~0.9–1.2m per arm × 0.45m |
| G — Compact folded stool/accent piece | ≤ 24 | Tightly folded cluster for narrow spots | ~0.45–0.7m footprint |

Bench type selection: based on available gap length between tree pits. Longer gaps → Types A, B, C, D (backrest types ≈ 0.9m tall). Shorter gaps → Types E, F, G.

#### Snake_Street_Light
- Built with the Snake_Engine on the true 0.45m edge with **no group scaling**. The pole reaches its real height by using more pieces than 24 (allowed for lights).
- **Pole**: a straight run (all joints 0) of `LAMP_POLE_PIECES` pieces (about 26, spanning ≈ 8.6m), stood upright along world Y. The alternating light/dark pieces form a zigzag of triangles along the whole pole, with the triangular side faces toward the road.
- **Hook**: one half-turn joint (`q = 2`) at the top turns the run axis by 90° from vertical to horizontal, followed by `LAMP_HOOK_PIECES = 2` pieces that extend toward the road center. This gives the walking-cane / numeral-"1" profile.
- **Light-emitting source**: the open triangular end face of the last piece at the tip of the hook, pointing outward and downward at the road.
- Valid, non-self-intersecting (checked by `isValidSnake`), typically about 28 pieces in total.
- Material: alternating dark (`#222222`) and light (`#AAAAAA`) pieces.
- **Orientation**: pole vertical; the hook bends toward the road center (perpendicular to the street direction), mirrored for left and right sides.

**Visibility note (hard design requirement)**: The alternating dark/light triangle pattern MUST be clearly visible along the ENTIRE pole from street level. The pole must NEVER render as a plain smooth column.

#### Snake_Fountain (Water Refreshment Point)
- A snake-style ball / globe built with the Snake_Engine on the true 0.45m edge with **no group scaling**. The fold sequence is found by the search helper and recorded; the piece count is chosen so the folded cluster is about **0.9–1.5m in diameter** and MAY exceed 24 pieces.
- The recorded sequence must be collision-free according to `isValidSnake`.
- Mounted on a short pedestal (~0.8m high) so the globe sits at a comfortable drinking height (~1.2m center).
- Material: alternating dark (`#333333`) and light (`#BBBBBB`) pieces.
- Water springs: 4 streams emerging from the center of each of the 4 side faces adjacent to the top of the globe, each flowing outward and downward symmetrically.
- Water geometry: thin transparent/translucent cylinders or curved tube geometry, one per stream.
- Water material: `MeshBasicMaterial` with `opacity: 0.4`, `transparent: true`, color `#AAAAAA`.
- Placement: one fountain at the corner of each access road intersection with the main street (corner closest to intersection).

#### Placement Rules
- Spacing: approximately 30m intervals along the street (real-world scale)
- Benches are placed on the sidewalk in the gaps between buildings, offset ~22m DOWNHILL of the gap midpoint (`BENCH_DOWNHILL_OFFSET_T = 22/500`) so they clear the 30m parking bay. Bench type is selected by gap length via `selectBenchTypeForGap` (there are `BENCH_TYPE_COUNT = 7` types A-G): gaps >= 8m -> Types A-D, shorter gaps -> Types E-G.
- Street lights are placed at the road edge in the gaps between buildings, offset ~24m UPHILL of the gap midpoint (`LAMP_UPHILL_OFFSET_T = 24/500`) so they sit before the parking bay (uphill direction) and clear of the 30m (5-car) bay. The pole is `LAMP_POLE_PIECES` engine pieces (about 26, ~8.6m) followed by a half-turn joint and `LAMP_HOOK_PIECES = 2` pieces bent toward road center.
- Fountains are placed at every access road / main street corner (12 fountains total, one per building)
- Both benches and lights alternate with building positions — they fill the gaps
- All furniture is generated by the Snake_Engine from recorded joint sequences (`SnakeConfigs.ts`). Benches use at most 24 pieces; lights and fountains may use more. Pieces alternate between two grayscale colors along the chain, which produces the characteristic Rubik's Snake zigzag of triangles.

### Building Placement

12 buildings are placed in a zigzag pattern along the street, alternating left and right:

```typescript
const BUILDING_COUNT = 12;
const BUILDING_SIZE = 24; // meters (8 floors × 3m)
// Each building at t = (i + 0.5) / BUILDING_COUNT along the street path
// Even indices → left side, odd indices → right side
```

For each building at index `i` (0 = downhill, 11 = uphill):
- Position: evenly spaced along the street path using arc-length parameterization (~40m between buildings)
- Scramble level: `scrambleMoves = (BUILDING_COUNT - 1) - i`
- Lateral placement: buildings sit at the back of their platform (away from the road), with a short access road connecting them to the main street

```typescript
// Building 0 (downhill) = 11 moves, Building 11 (uphill) = 0 moves
const scrambleMoves = 11 - i;
```

Every building has a unique scramble level. No two buildings share the same state.

Buildings are 24m tall (representing 8 floors at 3m each). Their footprint is derived from the Mirror_Cube_Dimensions scaled proportionally to 24m total side length.

### Terrain: Stepped Building Platforms

The terrain beneath buildings forms a staircase-like hillside:

- Each building sits on its own flat rectangular platform (step)
- Platforms are arranged in ascending order following the uphill slope
- The road is a smooth diagonal slope, but the building ground is discrete horizontal steps
- Each step has:
  - A flat top surface (where the building sits)
  - A vertical riser face (visible between steps)
  - Material: `MeshLambertMaterial` color `#444444` (dark gray, lighter than road but darker than background)
- Platform dimensions: extend from road edge (7m) to 20m beyond building far edge (~60m from center), depth along Z matching building spacing (~40m)
- Step height increment: `(totalElevationChange / BUILDING_COUNT)` — evenly divided (~4.2m per step)
- **Building position on platform**: NOT centered. Buildings are placed at the back of the platform (away from the main road), leaving a gap for the access road.

#### Grass Fill (Extended Ground Surface)

Beyond the platforms, a lighter gray "grass" surface extends outward to 200m from road center on each side (400m total width):
- Material: `MeshLambertMaterial` color `#777777` (lighter gray, distinct from platform #444444 and road #333333)
- Covers all remaining ground area not occupied by road, sidewalk, parking, or platform
- Same elevation as adjacent platform step at each Z position
- Implementation: extend the existing ground mesh `GROUND_OUTER_X` to 200m. Vertices beyond the platform zone (~60m) use the lighter grass color via vertex colors, or create a separate mesh beyond the platform zone.
- Simpler approach: set `GROUND_OUTER_X = 200` and use a single ground mesh per side, but transition the material color from platform gray (#444444) near the building to grass gray (#777777) beyond the building footprint.

#### Access Roads

Each building platform is connected to the main road by a short perpendicular access road:
- Material: same dark asphalt (#333333) as the main road
- Runs perpendicular from the main street edge to the building's platform
- Bridges the elevation difference between the sloped main road and the flat platform level

#### Interpolation Geometry (Slope-to-Flat Transitions)

The main street surface is a continuous slope, but the access roads and platforms are flat horizontal surfaces. The transition between them requires interpolation geometry:
- A smooth ramp or curved surface connects the sloped main street to each flat access road
- This prevents sharp discontinuities at the junction
- Implementation: a subdivided `PlaneGeometry` with vertices interpolated between the slope elevation at the junction point and the flat platform elevation
- The transition length is ~3–5m to produce a gentle grade change

#### Continuous Ground Surface (No Gaps)

The entire ground area — from the road center to the building base on each side — must be a single continuous surface with no holes or voids. This is achieved by treating the ground as one 3D height function:

- **Main road**: follows the street path curve (smooth slope)
- **Sidewalk**: same Y as road at that Z position
- **Access road ramp**: smoothly interpolates from road Y to platform Y over 3–5m laterally
- **Platform**: flat at its designated step height

Implementation approach: Rather than separate disconnected meshes, create a single wide `PlaneGeometry` per side of the road that spans from road edge to building edge. Subdivide it in both X and Z, then set each vertex Y based on:
1. If X is near the road edge: Y = road surface Y at that Z (from streetPath)
2. If X is at the platform: Y = platform step height for that building
3. If X is in between (ramp zone): lerp between road Y and platform Y

This produces a single continuous mesh with no gaps — a 3D heightmap that smoothly transitions from the sloped road to the flat platforms.

#### Ground Cutout at Parking Bays (as built)

The `getGroundY(x, z, streetPath, bays)` height function is the authoritative ground-surface height and lives in `RoadMarkings.ts` (exported), NOT in `TerrainPlatforms.ts`. It depends on the bay contour (`bayOffset`/`getBays`) which `RoadMarkings` owns; keeping it there and importing it into `TerrainPlatforms` shares one identical implementation between the terrain mesh and the road markings while avoiding a circular import.

So the grass does not cover the flat parking pocket (which would occlude / z-fight the road-edge markings), the ground mesh inner (road-side) edge RETREATS outward to `ROAD_HALF_WIDTH + bayOffset(z) - EDGE_OVERLAP` (`EDGE_OVERLAP = 0.02m`, a hair under the road edge to avoid a hairline seam). The pocket therefore stays flat at road level and the ground ramps up to the platform only beyond the bulged edge.

The cutout must trace the SAME smooth `bayOffset(z)` curve the parking-bay edge line uses. A uniform Z grid faceted the cutout (a ~2.5m row spacing under-samples the 3m ease ramp and never lands on the bay breakpoints). The ground mesh (`buildSideGroundMesh`) therefore uses ADAPTIVE, breakpoint-aligned Z sampling (`buildZRows`): a coarse uniform baseline (`SEGMENTS_Z = 200`, ~2.5m rows) for straights, PLUS, for every same-side bay, the exact Z breakpoints (ease-out outer end `centerZ-(half+3)`, parallel start `centerZ-half`, parallel end `centerZ+half`, ease-in outer end `centerZ+(half+3)`, where `half = parallelLength/2 = 15`) and dense samples through both 3m ease ramps (`EASE_SAMPLE_STEP = 0.25m`) plus `PARALLEL_SAMPLE_STEP = 2.5m` across the flat run. All Z values are merged, sorted, deduped, and clamped to `[-ROAD_LENGTH, 0]`.


### Scene Graph Summary

```
Scene
├── AmbientLight (grayscale, low intensity)
├── DirectionalLight (grayscale, casts shadows)
├── RoadMesh (PlaneGeometry following curve, dark asphalt #333333)
│   └── ParkingBays (smooth interpolated outward bulges, staggered L/R, parallel parking, same material as road)
├── SidewalkMesh (lighter gray, min 3m width)
│   └── TreePits (circular openings, ~1.5m diameter)
├── RoadMarkings
│   ├── EdgeLine_Left (solid white, follows bay contours)
│   ├── EdgeLine_Right (solid white, follows bay contours)
│   ├── CenterDashes (series of short white planes, 1m dash / 1m gap)
│   └── ParkingBayMarkings (parallel spaces 2.4–2.5m × 6.0m: dashed road-side boundary + perpendicular tick dividers)
├── StreetFurniture
│   ├── Snake_Benches (7 types, paired with tree pits, parallel to street, gap-sized)
│   ├── Snake_StreetLights (at road edge, ~26-piece pole with 2-piece hook toward road, ~30m spacing)
│   └── Snake_Fountains (globe shape at each access road corner, with water springs)
├── TerrainPlatforms
│   ├── Platform_0 through Platform_11 (flat steps, #444444)
│   ├── AccessRoads (perpendicular to main street, #333333)
│   └── InterpolationRamps (slope-to-flat transitions)
├── BuildingGroup_Left (6 buildings, zigzag even indices)
│   ├── Building_0  (scrambleMoves=11, most scrambled, downhill)
│   ├── Building_2  (scrambleMoves=9)
│   ├── Building_4  (scrambleMoves=7)
│   ├── Building_6  (scrambleMoves=5)
│   ├── Building_8  (scrambleMoves=3)
│   └── Building_10 (scrambleMoves=1)
└── BuildingGroup_Right (6 buildings, zigzag odd indices)
    ├── Building_1  (scrambleMoves=10)
    ├── Building_3  (scrambleMoves=8)
    ├── Building_5  (scrambleMoves=6)
    ├── Building_7  (scrambleMoves=4)
    ├── Building_9  (scrambleMoves=2)
    └── Building_11 (scrambleMoves=0, fully solved, uphill)
```

Each Building is a `THREE.Group` containing:
- Body mesh (27 cuboid pieces merged, MeshBasicMaterial near-black — constant dark, lighting-independent)
- Sticker mesh (exposed-face rounded rectangles merged, reflective MeshPhysicalMaterial)

### Material Strategy

Each building is a `THREE.Group` containing two merged meshes:

1. **Body mesh** — all 27 cuboid pieces merged into one `BufferGeometry`, representing the dark plastic body of the cube (including the sticker frame borders).
2. **Sticker mesh** — all exposed-face stickers merged into one `BufferGeometry`, representing the reflective glass inner surfaces.

| Element | Material | Properties |
|---|---|---|
| Body (dark plastic + frame) | `THREE.MeshBasicMaterial` | color: `#1a1a1a` (near-black), completely unaffected by lighting — always renders as constant dark regardless of sun position. MeshBasicMaterial is used specifically because it ignores scene lighting, ensuring the body never appears lighter or shiny when illuminated. |
| Sticker (glass/mirror surface) | `THREE.MeshPhysicalMaterial` | color: `#cccccc`, metalness: 0.95, roughness: 0.05, clearcoat: 1.0, reflectivity: 1.0, envMapIntensity: 1.2 |
| Road surface | `THREE.MeshLambertMaterial` | color: `#333333` (dark asphalt) |
| Road markings | `THREE.MeshBasicMaterial` | color: `#EEEEEE` (near-white), no shading needed |
| Sidewalk | `THREE.MeshLambertMaterial` | color: `#666666` (lighter than road, distinct from asphalt) |
| Terrain platforms | `THREE.MeshLambertMaterial` | color: `#444444` (dark gray, lighter than road, darker than background) |
| Access roads | `THREE.MeshLambertMaterial` | color: `#333333` (same as main road) |
| Tree pits | `THREE.MeshBasicMaterial` | color: `#222222` (dark circle on sidewalk) |
| Ambient light | — | color: `#FFFFFF`, intensity: 0.4 |
| Directional light | — | color: `#FFFFFF`, intensity: 0.8 |

**Design rationale for MeshBasicMaterial on body**: The requirements specify that the dark plastic body must "maintain a constant dark appearance regardless of lighting angle or sun position." `MeshBasicMaterial` renders at a constant color independent of scene lights — it does not respond to ambient or directional light. This is the correct material choice for achieving lighting-independent constant darkness.

#### Sticker Geometry (per exposed face)

Each Sticker is a `THREE.ShapeGeometry` created from a rounded-rectangle shape:
- **Inset**: 2% of face dimension from each edge (the dark border is just the thin edge of the black body visible at the margins)
- **Corner radius**: 15% of the smaller sticker dimension
- **Lift**: positioned 0.005 units above the piece face surface
- The sticker only exists on outer (exposed) faces: corners get 3 stickers, edges get 2, face centers get 1, core gets 0
- The sticker covers nearly the entire face — the dark "frame" is just the thin plastic edge, not a separate visual element

#### Layer Position Model

When a Layer_Move rotates a layer, all 9 pieces in that layer maintain their relative positions (as if glued together in a flat slab). After rotation:
- The layer's 9 pieces share a common face plane on the rotation-axis side
- Pieces protrude where a thick piece (e.g. 30.6mm) now occupies a position where a thin piece (e.g. 9.6mm) used to be — the overhang equals the difference in slice widths
- The position of each piece is determined by:
  1. Its position within the layer (preserved from solved state, just rotated)
  2. The layer's offset along the rotation axis (determined by which slot the center piece of the layer now occupies)
- This produces the characteristic jagged silhouette of a scrambled mirror cube

#### Collision Validation

Not all Layer_Moves are physically possible at every cube state. A move is valid only if the rotating layer's pieces do not collide with pieces in adjacent (non-rotating) layers during the 90° sweep. The collision check considers:

1. **Protrusion check**: After previous moves, some pieces protrude beyond their layer boundary. A new move rotating an adjacent layer must not sweep through these protrusions.
2. **Clearance rule**: A layer can rotate if and only if the maximum height of its pieces (along the rotation axis) does not exceed the available space between adjacent layer boundaries.
3. **Scramble sequence selection**: The hardcoded scramble sequence must be pre-validated against the Mirror_Cube_Dimensions to ensure every move in the sequence is physically possible given the state produced by all preceding moves. If a move would cause collision, it must be replaced with a valid alternative.

For the current Mirror_Cube_Dimensions (X: 30.6/20/9.6, Y: 26.6/20/13.6, Z: 22.1/20/18.1), the middle layer (index 1, always 20mm) is the thinnest on X and Y axes, meaning it can always rotate freely. The outer layers (indices 0 and 2) have the largest size differences and are most likely to cause collisions after a few moves.

#### Stability Constraint

Each building must appear stable — as if it could sit on the ground without toppling. The scramble sequence must satisfy:
- The bottom-most horizontal layer (Y-axis layer at the lowest position) should have 3 or more pieces sharing a common flat base, OR
- The cube's center of gravity (approximately at the geometric center) projects vertically onto the convex hull of the bottom contact points

In practice: avoid scramble sequences that produce a "narrow point" at the bottom (e.g. a single thin piece supporting the entire cube). Prefer sequences where the Y-axis bottom layer is not rotated, or where the bottom row maintains a broad base after rotation.

#### Environment Map

A procedural grayscale environment is generated via `THREE.PMREMGenerator` to provide reflections for the glass/mirror sticker material. The renderer uses `ACESFilmicToneMapping` for natural contrast.

Two draw calls per building (body + stickers). 12 buildings = 24 draw calls total.

### Page Layout and Styling

The page uses a CSS custom property for the grayscale palette:

```css
:root {
  --bg: #F5F5F5;
  --text: #111111;
  --accent: #555555;
  --canvas-bg: #E8E8E8;
}
```

The `IntroSection` is a standard HTML flow layout. The `SceneSection` is a `position: relative` container; the canvas fills it absolutely, and the `ControlsPanel` is positioned as an overlay (e.g., bottom-left or right side).

The "Caveat" font is loaded via a `<link>` in `_document.tsx` (or `app/layout.tsx` for the App Router):

```html
<link
  href="https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&display=swap"
  rel="stylesheet"
/>
```

Font fallback in CSS:

```css
.title {
  font-family: 'Caveat', cursive;
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Mirror Cube Geometry Piece Count

*For any* `scrambleMoves` value in [0, 11], `buildMirrorCubeGeometry` shall produce a merged `BufferGeometry` whose vertex count equals exactly 27 times the vertex count of a single `BoxGeometry` (i.e., the geometry is always composed of exactly 27 cuboid pieces).

**Validates: Requirements 4.2**

---

### Property 2: Layer Move Correctness

*For any* Layer_Move applied to the cube state, exactly 9 pieces whose current grid index along the move's axis matches the layer index shall be affected. Each affected piece shall have its orientation rotated by exactly 90° (one quarter turn) around the move's axis, and its grid position permuted according to the standard Rubik's cube face rotation rule. No piece shall overlap with any other piece after the move. Consecutive moves in the scramble sequence shall always rotate around different axes (no two adjacent moves share the same axis).

**Validates: Requirements 4.4, 4.5, 4.6**

---

### Property 3: Even Building Spacing

*For any* side of the street (left or right), the distances between consecutive building positions along the street path shall all be equal within floating-point tolerance. That is, for buildings at positions `p[0]` through `p[5]`, `|p[1]-p[0]| ≈ |p[2]-p[1]| ≈ ... ≈ |p[5]-p[4]|`.

**Validates: Requirements 3.3**

---

### Property 4: Monotonically Increasing Scramble Level

*For any* sequence of buildings ordered from uphill (index 11) to downhill (index 0), the `scrambleMoves` values shall form a strictly monotonically increasing sequence. The uphill building shall have `scrambleMoves = 0` and the downhill building shall have `scrambleMoves = 11`.

**Validates: Requirements 5.1, 5.2, 5.3**

---

### Property 5: Unique Scramble Levels

*For any* pair of buildings in the scene, their `scrambleMoves` values shall be distinct — no two buildings share the same Scramble_Level.

**Validates: Requirements 5.5**

---

### Property 6: Grayscale Invariant

*For any* color value used in the application — whether a Three.js material color, a CSS color property on any page element, or a slider/control color — the red, green, and blue components shall be equal (R = G = B), confirming the value is a pure grayscale with no hue.

**Validates: Requirements 6.1, 6.3, 9.3**

---

### Property 7: Street Path Rises Monotonically

*For any* two parameter values `t1 < t2` in [0.0, 1.0], the Y coordinate of `streetPath.getPoint(t1)` shall be less than or equal to the Y coordinate of `streetPath.getPoint(t2)`. The street never dips downward as it progresses from the camera toward the uphill end.

**Validates: Requirements 7.2**

---

### Property 8: Camera Position Follows Street Path

*For any* `streetPosition` value `t` in [0.0, 1.0], after calling `cameraController.setStreetPosition(t)`, the camera's world position shall equal `streetPath.getPoint(t)` plus an eye-height offset (1.7 units above the road surface) within floating-point tolerance.

**Validates: Requirements 9.4**

---

### Property 9: Camera Orientation Matches Slider Values

*For any* horizontal rotation angle `h` in [0°, 360°] and vertical tilt angle `v` in [−90°, +60°], after calling `setCameraHRotation(h)` and `setCameraVTilt(v)`, the camera's look direction shall correspond to a yaw of `h` degrees and a pitch of `v` degrees from the base street-tangent direction, within floating-point tolerance.

**Validates: Requirements 9.5, 9.7**

---

### Property 10: Sun Position Matches Azimuth and Elevation

*For any* azimuth `az` in [0°, 360°] and elevation `el` in [0°, 90°], after calling `lightingManager.setAzimuth(az)` and `lightingManager.setElevation(el)`, the directional light's position vector shall equal the spherical-to-Cartesian result:
- `x = cos(el_rad) * sin(az_rad)`
- `y = sin(el_rad)`
- `z = cos(el_rad) * cos(az_rad)`

within floating-point tolerance (where `az_rad = az * π/180` and `el_rad = el * π/180`).

**Validates: Requirements 9.9, 9.10**

---

### Property 11: Snake Piece Congruence

*For any* edge `A > 0` and any joint sequence of 0 to 59 joints (1 to 60 pieces), every piece returned by `buildSnake` shall have exactly 6 vertices whose pairwise distances match the canonical piece: square-face edges `A`, prism depth `A`, hypotenuse edges `A·√2`, and `n` pieces for `n - 1` joints.

**Validates: Requirements 13.1, 13.7**

---

### Property 12: Joint Face Continuity

*For any* snake specification and any joint index `k`, pieces `k` and `k + 1` shall share the four vertices of the square face between them (as a set, within floating-point tolerance), whatever the Joint_Turn value is.

**Validates: Requirements 13.4**

---

### Property 13: Joint Turn Round Trip

*For any* snake specification, any joint index `k` and any quarter-turn count `q`, adding `q` and then `(4 - q) mod 4` quarter turns to joint `k` shall return exactly the original piece vertices (within floating-point tolerance), and four consecutive quarter turns shall be the identity.

**Validates: Requirements 13.3**

---

### Property 14: Turn Moves Later Pieces Rigidly

*For any* snake specification, joint index `k` and quarter-turn count, changing joint `k` shall leave the vertices of pieces `0..k` unchanged, and shall preserve all pairwise vertex distances among pieces `k + 1..n - 1` and between each later piece and the shared face.

**Validates: Requirements 13.4**

---

### Property 15: Color Alternation

*For any* piece count `n >= 1`, piece `i` shall have color index `i mod 2`, and for `n = 24` exactly 12 pieces shall have color 0 and 12 shall have color 1.

**Validates: Requirements 13.6**

---

### Property 16: Collision Test Symmetry and Contact Tolerance

*For any* two congruent prisms in arbitrary rigid poses, `overlaps(a, b)` shall equal `overlaps(b, a)`; a prism shall overlap itself; two prisms whose bounding spheres are separated shall never overlap; and a prism shall not overlap a copy of itself that shares exactly one face with it (pure contact).

**Validates: Requirements 13.8**

---

### Property 17: Rejected Turns Leave the Snake Unchanged

*For any* snake specification, joint index and quarter-turn count, `tryTurnJoint` shall either return `ok: true` with a specification whose final pose has no colliding pieces, or return `ok: false` with a specification identical to the input and a non-empty collision list.

**Validates: Requirements 13.9**

---

### Property 18: JSON Round Trip

*For any* snake specification, serializing it with `JSON.stringify` and parsing it back shall build exactly the same pieces as the original, and the built pieces shall equal themselves after the same JSON round trip.

**Validates: Requirements 13.11**

---

## Error Handling

### WebGL Unavailable

When `THREE.WebGLRenderer` throws during initialization (browser lacks WebGL support), the `StreetScene` component catches the error and renders a fallback `<div>` with the message: *"This experience requires a WebGL-capable browser. Please try Chrome, Firefox, Safari, or Edge."*

Implementation pattern:

```typescript
useEffect(() => {
  try {
    const manager = new ThreeSceneManager({ canvas: canvasRef.current! });
    sceneManagerRef.current = manager;
  } catch (e) {
    setWebGLError(true);
  }
}, []);
```

### Font Load Failure

The CSS `font-family` declaration always includes `cursive` as a fallback after `'Caveat'`. If the Google Fonts CDN is unreachable, the browser automatically uses the system cursive font. No JavaScript error handling is needed.

### Image Load Failure

The `<img>` element for the sketch image includes a descriptive `alt` attribute. If the image fails to load, the browser renders the alt text. Optionally, an `onError` handler can swap in a styled placeholder `<div>`.

### Resize Handling

The `ThreeSceneManager` attaches a `ResizeObserver` to the canvas container (not `window.resize`) for more reliable size tracking. On resize:

```typescript
resizeObserver = new ResizeObserver(() => {
  const { width, height } = container.getBoundingClientRect();
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
});
```

### Cleanup / Memory Leaks

On component unmount, `ThreeSceneManager.dispose()` cancels the animation frame, disposes all geometries and materials, and disconnects the `ResizeObserver`. This prevents memory leaks during Next.js hot module replacement in development.

---

## Testing Strategy

### Dual Testing Approach

The testing strategy combines unit/example-based tests for specific behaviors with property-based tests for universal invariants.

**Property-Based Testing Library**: [fast-check](https://github.com/dubzzz/fast-check) (TypeScript-native, well-maintained, works in Jest/Vitest environments).

**Test Runner**: Vitest (compatible with Next.js, fast, TypeScript-native).

### Property-Based Tests

Each property test runs a minimum of **100 iterations** with randomly generated inputs. Each test is tagged with a comment referencing the design property.

| Property | Test Description | Generators |
|---|---|---|
| Property 1 | Mirror cube has 27 body pieces for any scrambleMoves | `fc.integer({ min: 0, max: 11 })` |
| Property 2 | Layer moves affect exactly 9 pieces, rotate 90°, no overlaps, alternate axes | Fixed scramble sequence verification |
| Property 3 | Building spacing is even | Fixed scene; verify spacing array |
| Property 4 | Scramble level increases monotonically from uphill to downhill | Fixed scene; verify sequence |
| Property 5 | All scramble levels are unique | Fixed scene; verify no duplicates |
| Property 6 | All colors are grayscale | `fc.integer({ min: 0, max: 255 })` for material color inputs |
| Property 7 | Street path rises monotonically | `fc.float({ min: 0, max: 1 })` pairs |
| Property 8 | Camera position follows street path + eye height | `fc.float({ min: 0, max: 1 })` |
| Property 9 | Camera orientation matches sliders | `fc.float({ min: -180, max: 180 })`, `fc.float({ min: -90, max: 60 })` |
| Property 10 | Sun position matches azimuth/elevation | `fc.float({ min: 0, max: 360 })`, `fc.float({ min: 0, max: 90 })` |
| Property 11 | Every snake piece is congruent to the canonical piece | `fc.integer({ min: 1, max: 60 })` pieces, `fc.array(fc.integer({ min: 0, max: 3 }))` joints, `fc.double({ min: 0.05, max: 2 })` edge |
| Property 12 | Neighbouring pieces share their square face for every joint turn | Random joint arrays and joint index |
| Property 13 | Turning a joint by q then 4-q quarter turns restores the pose | Random joint arrays, index, q in 0..3 |
| Property 14 | Turning a joint keeps earlier pieces fixed and later pieces rigid | Random joint arrays, index, q |
| Property 15 | Piece colors alternate by index (12 + 12 at 24 pieces) | `fc.integer({ min: 1, max: 60 })` |
| Property 16 | Collision test is symmetric and treats pure contact as no collision | Random rigid poses of two canonical prisms |
| Property 17 | A rejected turn leaves the specification unchanged; an accepted turn is collision-free | Random joint arrays, index, q |
| Property 18 | A snake specification survives a JSON round trip | Random joint arrays |

Tag format for each test:
```typescript
// Feature: rubics-street, Property N: <property_text>
```

### Unit / Example-Based Tests

| Requirement | Test |
|---|---|
| 1.1 | IntroSection renders before SceneSection in DOM |
| 1.2 | Title text is "Rubic's Street Idea" with Caveat font-family |
| 1.3 | Subtitle text is "by Vit Komenda" with smaller font size |
| 1.4 | Sketch image element is present with correct src |
| 1.5 | Intro paragraph contains key phrases about Erno Rubik |
| 1.8 | Sketch image has non-empty alt attribute |
| 2.3 | Resize handler updates canvas size and camera aspect ratio |
| 2.4 | WebGL unavailable → fallback message rendered |
| 6.2 | Background color ≤ #DDDDDD; text color ≥ #222222 |
| 6.4 | Building body material is near-black; sticker material is reflective |
| 6.5 | Road material color differs from building body material |
| 9.1 | ControlsPanel is present in SceneSection, not IntroSection |
| 9.2 | ControlsPanel contains exactly 6 slider inputs |
| 9.6 | H rotation slider initializes at uphill-facing value |
| 9.8 | V tilt slider initializes at 10° |
| 9.11 | Sun elevation slider initializes at 45° |
| 9.12 | Each slider has an adjacent label element |
| 9.13 | Slider onChange calls scene update synchronously |
| 13.1 | Canonical piece vertices equal P0..P5 for A = 0.45 |
| 13.2 | Straight second piece vertex set equals {P4, P5, P1, P2, P8, P9} |
| 13.5 | One quarter turn at joint 0 maps P4 to P1, P1 to P2, P2 to P5, P5 to P4 |
| 13.8 | Face-touching prisms do not collide; a known overlapping fold does |
| 13.9 | A turn into a known colliding pose is rejected |
| 13.10 | `SnakeEngine.ts` contains no import statements |
| 13.12 | Only `SnakeGeometry.ts` imports `three` among the snake modules |
| 10.x | Half-turn joint on a straight run turns the run axis by 90° |
| 10.x | Every recorded furniture sequence passes `isValidSnake`; benches have at most 24 pieces |

### Smoke Tests

| Requirement | Test |
|---|---|
| 1.6 | Document head contains Google Fonts link for Caveat |
| 1.7 | Title CSS font-family includes 'cursive' fallback |
| 2.1 | Canvas element exists and is sized to viewport |
| 2.2 | Renderer is WebGLRenderer with correct pixel ratio |
| 3.1 | Road mesh exists in scene graph after initialization |
| 3.2 | Scene contains exactly 12 building meshes |
| 3.4 | Camera initial position matches downhill end of street path |
| 4.1 | Each building is a THREE.Mesh with non-null geometry |
| 6.6 | Scene contains AmbientLight and DirectionalLight with positive intensity |
| 7.1 | Camera FOV is between 45 and 75 degrees |
| 7.3 | Camera is a PerspectiveCamera (not OrthographicCamera) |
| 8.1 | Next.js build succeeds with no server-side dependencies |

### Testing Notes

- Three.js objects are tested in a Node.js environment using `jsdom` for DOM APIs and a mock WebGL context (e.g., `jest-canvas-mock` or `vitest-canvas-mock`).
- `MirrorCubeGeometry`, `LightingManager`, and `CameraController` are pure TypeScript modules with no DOM dependency — they can be tested directly without mocking.
- React components (`IntroSection`, `ControlsPanel`) are tested with `@testing-library/react`.
- The `ThreeSceneManager` integration tests require a mock canvas and WebGL context.
