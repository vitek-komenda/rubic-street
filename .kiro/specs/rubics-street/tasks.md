# Implementation Plan: Rubic's Street — Snake Engine Rework

## Overview

The buildings, camera, lighting, sliders, terrain, ground cutout and road markings are implemented and are not touched here. This plan replaces the snake geometry used by all street furniture (benches, street lights, fountains) with the owner's coordinate model:

- A standalone, dependency-free **Snake_Engine** (`src/lib/SnakeEngine.ts`) that builds a chain of triangular prisms from an edge length `A` and a list of joint turns (0–3 quarter turns about the shared square face), alternates two colors by piece index, and checks collisions only in the final pose (Requirement 13).
- A thin Three.js **adapter** (`src/lib/SnakeGeometry.ts`) that turns engine output into meshes. The old `buildPrismColumn`, `buildSnakeChain`, `buildSnakeSegment` and legacy builders are removed.
- **Recorded joint sequences** (`src/lib/SnakeConfigs.ts`) for benches A–G (at most 24 pieces), the street light (about 26-piece pole, half-turn joint, 2-piece hook) and the fountain ball (more than 24 pieces allowed), found with a pure search helper (`src/lib/SnakeSearch.ts`).
- `StreetFurniture.ts` rewired to build furniture from those sequences, keeping the existing placement offsets and bench selection.

Two points to confirm with the owner when the related tasks run: a straight snake run is a flat zigzag strip (A thick, 0.32m tall), not a square bar, and the 90° lamp hook comes from one half-turn joint. If a bench type or the fountain cannot be reached with a collision-free sequence, task 5.2 records the nearest valid one and reports it instead of relaxing the engine rules.

The previous plan (furniture and parking rework, all tasks complete) is superseded by this one.

## Tasks

- [ ] 1. Build the standalone Snake_Engine
  - [ ] 1.1 Create `src/lib/SnakeEngine.ts` with types, canonical piece, face table and `buildSnake`
    - File has NO imports. Export `Vec3`, `JointTurn`, `SnakeSpec { edge, joints }`, `SnakePiece { index, color, vertices }`, `PieceFace`, `buildSnake`, `pieceFaces`
    - Canonical vertices P0..P5 exactly as in design (`P4 = [0.5·A·√2, 0, A/√2]`, etc.)
    - Place piece `k+1` with `T_{k+1} = T_k · Rot(n, C, q_k·90°) · Rot(Y-axis through C, 180°)`, where `C = [3·A·√2/4, A/2, A·√2/4]` and `n = [1, 0, 1]/√2`; a quarter turn is right-handed about `n`
    - Color index of piece `i` is `i mod 2`; any chain length of at least 1 piece
    - Use only plain arrays and numbers so specs and pieces are JSON-serializable
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.6, 13.7, 13.10, 13.11_

  - [ ] 1.2 Write example tests for the engine geometry in `src/lib/__tests__/SnakeEngine.test.ts`
    - Canonical vertices equal the owner's P0..P5 for `A = 0.45`
    - Straight second piece has vertex set `{P4, P5, P1, P2, P8, P9}` (set comparison, tolerance 1e-9)
    - One quarter turn at the first joint of a straight chain maps `P4→P1`, `P1→P2`, `P2→P5`, `P5→P4`
    - A half-turn joint on an otherwise straight run turns the run axis by 90°; a straight run of `n` pieces spans `(n+1)·A/√2`
    - `SnakeEngine.ts` source contains no `import` statements
    - _Requirements: 13.1, 13.2, 13.5, 13.10_

  - [ ]* 1.3 Write property test for piece congruence
    - **Property 11: Snake Piece Congruence**
    - **Validates: Requirements 13.1, 13.7**

  - [ ]* 1.4 Write property test for joint face continuity
    - **Property 12: Joint Face Continuity**
    - **Validates: Requirements 13.4**

  - [ ]* 1.5 Write property test for joint turn round trip
    - **Property 13: Joint Turn Round Trip**
    - **Validates: Requirements 13.3**

  - [ ]* 1.6 Write property test for rigid motion of later pieces
    - **Property 14: Turn Moves Later Pieces Rigidly**
    - **Validates: Requirements 13.4**

  - [ ]* 1.7 Write property test for color alternation
    - **Property 15: Color Alternation**
    - **Validates: Requirements 13.6**

  - [ ]* 1.8 Write property test for the JSON round trip
    - **Property 18: JSON Round Trip**
    - **Validates: Requirements 13.11**

- [ ] 2. Add final-pose collision detection and safe joint turns
  - [ ] 2.1 Implement `findCollisions` in `SnakeEngine.ts`
    - Separating-axis test on two convex prisms (face normals plus edge cross products), bounding-sphere early-out, default tolerance `1e-6·A`
    - Skip adjacent pieces (they always share a face); contact within tolerance is not a collision; evaluate only the final pose
    - _Requirements: 13.8_

  - [ ] 2.2 Implement `isValidSnake` and `tryTurnJoint`
    - `tryTurnJoint(spec, jointIndex, quarterTurns)` adds the turns modulo 4, checks only the final pose, and on a collision returns `ok: false` with the original spec and the collision list
    - _Requirements: 13.9_

  - [ ] 2.3 Write edge-case tests for collision handling
    - Face-touching copies of a prism do not collide; interpenetrating prisms do
    - A known folded configuration collides and a known valid fold does not
    - A turn into a colliding final pose is rejected and leaves the spec unchanged
    - _Requirements: 13.8, 13.9_

  - [ ]* 2.4 Write property test for collision symmetry and contact tolerance
    - **Property 16: Collision Test Symmetry and Contact Tolerance**
    - **Validates: Requirements 13.8**

  - [ ]* 2.5 Write property test for rejected turns
    - **Property 17: Rejected Turns Leave the Snake Unchanged**
    - **Validates: Requirements 13.9**

- [ ] 3. Checkpoint — Snake_Engine verified
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Replace the Three.js snake geometry with an engine adapter
  - [ ] 4.1 Rewrite `src/lib/SnakeGeometry.ts` as the adapter
    - Export `SNAKE_MODULE = 0.45` and a builder that takes a `SnakeSpec`, calls `buildSnake`, and creates flat-shaded geometry for each piece (5 faces: 2 triangles, 2 squares, 1 rectangle using `pieceFaces`), merged into one mesh per color index with grayscale `MeshLambertMaterial`s
    - Add helpers to align a run axis to a world axis and to rest an object on y = 0
    - Remove `buildPrismColumn`, `buildSnakeChain`, `buildSnakeSegment` and the legacy builder; this file is the only snake module that imports `three`
    - _Requirements: 10.5, 10.8, 10.9, 13.12_

  - [ ] 4.2 Update `src/lib/__tests__/SnakeGeometry.test.ts` for the adapter
    - Two meshes with grayscale colors (R = G = B); square-face edge measures 0.45m; piece vertex count and face count match the engine
    - Only `SnakeGeometry.ts` imports `three` among `SnakeEngine.ts`, `SnakeGeometry.ts`, `SnakeConfigs.ts`, `SnakeSearch.ts`
    - _Requirements: 10.5, 10.8, 10.9, 13.12_

- [ ] 5. Find and record the furniture joint sequences
  - [ ] 5.1 Create `src/lib/SnakeSearch.ts`, a pure search helper that imports only the engine
    - Explore joint turns by depth-first or beam search, prune colliding poses with `findCollisions`, and score candidates with a caller-supplied function (target extents, axis directions, end-face direction)
    - _Requirements: 10.16, 13.9_

  - [ ] 5.2 Derive and record sequences in `src/lib/SnakeConfigs.ts`
    - Street light: straight run of `LAMP_POLE_PIECES` (about 26, height 8–9m), one half-turn joint, then `LAMP_HOOK_PIECES = 2`; recorded for use on both sides (mirroring is a placement transform)
    - Benches A–G: each at most 24 pieces with the silhouettes in the design table; types that would collapse to the same sequence get different valid sequences
    - Fountain ball: about 0.9–1.5m across, more than 24 pieces allowed
    - If a target cannot be reached collision-free, record the nearest valid sequence and list the gap in the task summary for the owner
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.13, 10.15_

  - [ ] 5.3 Write configuration tests in `src/lib/__tests__/SnakeConfigs.test.ts`
    - Every recorded sequence passes `isValidSnake`; each bench has at most 24 pieces; seven bench types are all distinct
    - Lamp pole extent is 8–9m with a 2-piece hook whose end face points toward the road side; fountain extent is 0.9–1.5m
    - _Requirements: 10.2, 10.3, 10.4, 10.13, 10.15, 10.16_

- [ ] 6. Rewire street furniture to the engine
  - [ ] 6.1 Rebuild benches, street light and fountain in `src/lib/StreetFurniture.ts`
    - Build each object from `SnakeConfigs` through the adapter; remove uses of the old builders and replace `LIGHT_POLE_CUBES` / `LIGHT_HOOK_CUBES` with `LAMP_POLE_PIECES` / `LAMP_HOOK_PIECES`
    - Orientation: bench longest axis along Z with the seat toward the road; pole upright with the triangular side faces toward the road and the hook bending toward the road center (mirrored for left and right); everything rests on the ground
    - Keep the existing placement (`LAMP_UPHILL_OFFSET_T`, `BENCH_DOWNHILL_OFFSET_T`), `selectBenchTypeForGap` and `BENCH_TYPE_COUNT = 7`, and the fountain pedestal and water streams
    - _Requirements: 10.1, 10.2, 10.6, 10.7, 10.10, 10.11, 10.13, 10.14_

  - [ ] 6.2 Update `StreetFurniture.test.ts` and any SceneBuilder or ThreeSceneManager test that references removed builders or constants
    - Assert on the new piece-based structure: bench count of types, lamp height and hook direction per side, fountain size, grounding at y = 0
    - _Requirements: 10.1, 10.2, 10.4, 10.7, 10.11_

  - [ ]* 6.3 Write grayscale invariant test for all snake materials
    - **Property 6: Grayscale Invariant**
    - **Validates: Requirements 6.1, 6.3, 10.5**

- [ ] 7. Final checkpoint — run the full suite and the static build
  - Run `npm run test` and confirm all tests pass.
  - Run `npm run stop`, then `npm run build`, and confirm the static export (`output: 'export'`) succeeds.
  - Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional property tests and can be skipped for a faster pass; the engine, adapter, configuration and rewiring tasks are not optional.
- `SnakeEngine.ts` must stay import-free and JSON-in/JSON-out so it can be reused in another project or behind a microservice.
- Only the final pose is checked for collisions; the turning motion is deliberately not checked.
- Property tests use fast-check with at least 100 iterations and a tag comment `// Feature: rubics-street, Property N: ...`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3", "2.4", "2.5", "4.1"] },
    { "id": 4, "tasks": ["3", "4.2", "5.1"] },
    { "id": 5, "tasks": ["5.2"] },
    { "id": 6, "tasks": ["5.3"] },
    { "id": 7, "tasks": ["6.1"] },
    { "id": 8, "tasks": ["6.2", "6.3"] },
    { "id": 9, "tasks": ["7"] }
  ]
}
```
