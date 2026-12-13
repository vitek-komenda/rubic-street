# Requirements Document

## Introduction

Rubic's Street is an interactive 3D website built with Next.js and Three.js, deployed on Vercel. The page opens with an introductory section dedicated to Erno Rubik, the inventor of the Rubik's Cube, featuring a handwritten-style title, a sketch/paper drawing image, and a short biographical text. Below the introduction, the main experience presents a street viewed in perspective, lined on both sides with buildings shaped like mirror cubes (the Rubik's Cube variant where pieces have non-uniform sizes). The street runs uphill, and the buildings along it tell a visual story: at the bottom of the street, buildings resemble unsolved mirror cubes — irregular, complex, asymmetric shapes. As the viewer looks uphill, the buildings progressively become more "solved," transitioning toward simple, uniform, symmetric cube shapes at the top. Approximately 6 buildings line each side of the street, creating a gradient from complexity to simplicity.

### Page Layout (top to bottom)

1. Title: "Rubic's Street Idea" — handwritten font
2. Subtitle: "by Vit Komenda" — small font
3. Sketch/paper drawing image (placeholder PNG until final asset is provided)
4. Introduction text dedicated to Erno Rubik
5. 3D visualization — the Three.js street scene

## Glossary

- **Website**: The Next.js web application deployed on Vercel.
- **Intro_Section**: The introductory section at the top of the page, containing the title, subtitle, sketch image, and Erno Rubik introduction text.
- **Handwritten_Font**: The "Caveat" typeface loaded from Google Fonts CDN, used for the page title to produce a handwritten appearance.
- **Google_Fonts_CDN**: The Google Fonts content delivery network, used to load web fonts via a `<link>` element in the page `<head>`.
- **Sketch_Image**: A placeholder PNG image representing a paper/sketch drawing, displayed in the Intro_Section.
- **Scene**: The Three.js 3D environment rendered in the browser.
- **Street**: The central perspective corridor flanked by buildings on both sides. Approximately 500 meters long in real-world scale (12 buildings × ~40m spacing = ~480m). The 3D scene uses 1 unit = 1 meter.
- **Building**: A 3D structure shaped like a mirror cube, placed along the Street. Each building represents an 8-floor structure at real-world scale (~24 meters tall, calculated as 8 floors × 3 meters per floor). The 3D scene uses 1 world unit = 1 meter.
- **Mirror_Cube**: A Rubik's Cube variant where each piece has a distinct, non-uniform size, making an unsolved state visually irregular and asymmetric, while a solved state forms a perfect rectangular prism.
- **Mirror_Cube_Dimensions**: The measured slice widths (in mm) of the real mirror cube that define all cuboid proportions. These values are the reference for the 3D geometry:
  - X axis: 30.6, 20, 9.6 (total: 60.2mm)
  - Y axis: 26.6, 20, 13.6 (total: 60.2mm)
  - Z axis: 22.1, 20, 18.1 (total: 60.2mm)
  - The middle slice on each axis is always 20mm (the rotation axis passes through its center).
- **Sticker**: The visible face element on each exposed side of a cuboid piece. Covers nearly the entire face surface with a brushed silver/chrome reflective finish, leaving only a very thin (~2%) border gap at the edges that reveals the dark plastic body beneath. Similar in appearance to real mirror cube stickers.
- **E_Ink_Aesthetic**: A visual style that evokes an e-ink display: grayscale-only palette, high contrast, slightly cool/neutral tones, minimal gradients, near-white or light-gray background, and near-black text.
- **Grayscale_Palette**: A color scheme restricted to shades of gray (no hue), ranging from near-white (#F5F5F5 or equivalent) to near-black (#111111 or equivalent).
- **Solved_State**: A Mirror_Cube configuration where all pieces are aligned, producing a uniform rectangular prism shape. Scramble_Level = 0.
- **Unsolved_State**: A Mirror_Cube configuration where pieces are rotated out of alignment, producing an irregular, asymmetric shape. Scramble_Level > 0.
- **Scramble_Level**: An integer value representing the number of layer moves applied to a Building starting from the Solved_State. 0 = fully solved. Each increment of 1 represents exactly one Layer_Move applied.
- **Layer_Move**: A single 90° rotation of one layer (9 adjacent cuboid pieces) around the cube's central axis. All 9 pieces in the layer move as a rigid group. The rotation axis always passes through the center of the middle slice element.
- **Uphill_Direction**: The direction along the Street toward the top, where buildings have lower Scramble_Level values (more solved).
- **Downhill_Direction**: The direction along the Street toward the bottom, where buildings have higher Scramble_Level values (more scrambled).
- **Renderer**: The Three.js WebGL renderer responsible for drawing the Scene.
- **Camera**: The Three.js perspective camera through which the user views the Scene.
- **Controls_Panel**: The overlay UI panel containing all interactive sliders for scene control, rendered within or adjacent to the 3D visualization section.
- **Camera_Position**: A normalized value from 0.0 to 1.0 representing the Camera's location along the Street, where 0.0 is the Downhill_Direction end and 1.0 is the Uphill_Direction end.
- **Camera_Height**: The Camera's elevation above the road surface, measured in meters. Ranges from 1.7m (eye level, walking) to 400m (aerial/bird's eye view).
- **Camera_H_Rotation**: The horizontal rotation angle of the Camera around the vertical axis, measured in degrees from 0° to 360°.
- **Camera_V_Tilt**: The vertical tilt angle of the Camera above or below the horizon, measured in degrees, where positive values tilt upward and negative values tilt downward. Range: −90° (looking straight down) to +60° (looking up).
- **Sun_Azimuth**: The horizontal angle of the directional light (sun) around the Scene, measured in degrees from 0° to 360°, determining the direction shadows fall.
- **Sun_Elevation**: The vertical angle of the directional light (sun) above the horizon, measured in degrees from 0° (horizon) to 90° (zenith).
- **Rubiks_Snake**: A mechanical puzzle invented by Erno Rubik: a chain of 24 identical triangular prism pieces, 12 of one color alternating with 12 of another. Two neighbouring pieces are joined at a square face, and that joint can be turned in steps of 90° (0°, 90°, 180°, 270°). A configuration is physically valid only if, in its final position, no two pieces overlap; pieces may touch, and corners may brush during the turning motion because a real snake has slack between the square faces. Snake_Bench pieces SHALL be valid configurations of at most 24 pieces. Snake_Street_Light and Snake_Fountain use the same pieces and joint rules but MAY use more than 24 pieces so the object can reach its natural height or diameter.
- **Snake_Prism_Module**: The single Rubiks_Snake piece (also called a piece): a triangular prism with two square faces (A × A), one rectangular face (A × A·√2) and two right-isosceles triangular faces. A is the square-face edge length and equals SNAKE_MODULE = 0.45m. Canonical vertices [x, y, z]: P0 = [0, 0, 0], P1 = [A·√2, 0, 0], P2 = [A·√2, A, 0], P3 = [0, A, 0], P4 = [0.5·A·√2, 0, A/√2], P5 = [0.5·A·√2, A, A/√2]. This coordinate definition supersedes every earlier description of the piece (half-cube, base-2/height-1 prism, base-to-base alternating-apex chain).
- **Snake_Bench**: A street bench formed from a Rubik's Snake of at most 24 Snake_Prism_Modules, built with the Snake_Engine on the 0.45m piece edge (seat height ≈ 0.45m, seat width ≈ 0.45m). Realistic bench proportions follow real street benches: seat height ≈ 0.45m, overall height with a backrest ≈ 0.9m, depth ≈ 0.55m, and length ≈ 1.4m to ≈ 1.9m (a straight run of 4–5 pieces). Seven distinct bench types exist: Straight bar, Flat zigzag bar, Sofa/lounger, Trough, Peaked/sawtooth ridge, L-shaped corner, and Compact folded stool. Each type is a valid, collision-free Rubik's Snake configuration whose alternating light and dark pieces show a zigzag of triangles.
- **Snake_Street_Light**: A street light built with the Snake_Engine on the TRUE 0.45m piece edge (no group scaling), as a straight vertical run of about 26 pieces (about 8.6 meters, matching real main-road street lights of 7–10m on a ~14m-wide street) topped by a lamp head: a half-turn joint (180°) that turns the run by 90° followed by EXACTLY 2 pieces forming a short cantilever arm toward the road. This gives a hook / walking-cane / numeral-1 profile at the top of an otherwise straight pole. The light source is the OPEN TRIANGULAR END FACE at the tip of the arm, pointing outward and downward at the road surface. The chain MAY use more than 24 pieces and SHALL be valid and collision-free. The alternating light and dark pieces MUST be clearly visible along the ENTIRE pole from street level; the pole must never render as a plain smooth column.
- **Snake_Fountain**: A water fountain/refreshment point built with the Snake_Engine on the TRUE 0.45m piece edge (no artificial scaling), folded into a spherical/globe shape about 0.9–1.5m in diameter, with water springs emerging from the upper faces. MORE than 24 pieces is allowed; the fold SHALL be valid and collision-free. Placed at the corners of access road intersections with the main street.
- **Snake_Engine**: A single self-contained source file (`src/lib/SnakeEngine.ts`) with no imports that builds Rubik's Snake chains from plain data (edge length A and a list of Joint_Turn values), returns piece vertices and alternating color indices, and checks the final pose for collisions. It has no dependency on Three.js, React, Next.js or the DOM, so it can be reused in another project or behind a microservice.
- **Joint_Turn**: The rotation of the square face shared by two neighbouring pieces, an integer 0, 1, 2 or 3 meaning 0°, 90°, 180° or 270°, about the normal through the center of that face. All pieces after the joint turn rigidly with it.
- **Snake_Geometry_Adapter**: The Three.js module (`src/lib/SnakeGeometry.ts`) that converts Snake_Engine output into meshes. It is the only snake module that imports Three.js.

## Requirements

### Requirement 1: Introductory Section

**User Story:** As a visitor, I want to see a dedicated introduction at the top of the page, so that I understand the inspiration behind Rubic's Street before experiencing the 3D scene.

#### Acceptance Criteria

1. THE Website SHALL render an Intro_Section as the first visible content on the page, above the 3D visualization.
2. THE Intro_Section SHALL display the text "Rubic's Street Idea" as the page title, rendered in a Handwritten_Font.
3. THE Intro_Section SHALL display the text "by Vit Komenda" directly below the title, in a font size visually smaller than the title.
4. THE Intro_Section SHALL display a Sketch_Image below the subtitle, using a placeholder PNG until the final asset is provided by the author.
5. THE Intro_Section SHALL display a paragraph of introduction text about Erno Rubik below the Sketch_Image, covering the following topics in 4–5 sentences: Erno Rubik as a Hungarian architect and professor; the invention of the Rubik's Cube in 1974 as a teaching tool; the Rubik's Cube becoming one of the best-selling toys in history; the Mirror_Cube as a variant where pieces have non-uniform sizes so an unsolved state is an irregular sculpture and a solved state is a perfect rectangular prism; and how this duality of order and chaos inspired Rubic's Street.
6. THE Website SHALL load the Handwritten_Font ("Caveat") from the Google_Fonts_CDN via a `<link>` element in the page `<head>`, so that it renders consistently across all supported browsers.
7. IF the Handwritten_Font fails to load, THEN THE Website SHALL fall back to a cursive system font for the title.
8. IF the Sketch_Image fails to load, THEN THE Website SHALL display an accessible alternative text description in place of the image.
9. WHEN the page is loaded or refreshed, THE Website SHALL always start with the scroll position at the very top of the page, ensuring the title ("Rubic's Street Idea") is visible without any scrolling required.

---

### Requirement 2: Scene Rendering

**User Story:** As a visitor, I want to see a 3D street rendered in my browser, so that I can experience the Rubic's Street visual concept.

#### Acceptance Criteria

1. THE Website SHALL render a three-dimensional Scene using Three.js within a full-viewport canvas element.
2. THE Renderer SHALL use WebGL to display the Scene at the browser window's native resolution.
3. WHEN the browser window is resized, THE Renderer SHALL update the canvas dimensions and Camera aspect ratio to match the new viewport size.
4. IF the user's browser does not support WebGL, THEN THE Website SHALL display a fallback message informing the user that a WebGL-capable browser is required.

---

### Requirement 3: Street Layout

**User Story:** As a visitor, I want to see a street with buildings on both sides, so that I can perceive the spatial layout of the scene.

#### Acceptance Criteria

1. THE Scene SHALL contain a Street composed of a road surface extending from the foreground (Downhill_Direction) to the background (Uphill_Direction).
2. THE Scene SHALL place exactly 6 Buildings on the left side of the Street and exactly 6 Buildings on the right side of the Street.
3. THE Scene SHALL position Buildings at evenly spaced intervals of approximately 40 meters along the length of the Street on each side.
4. THE Camera SHALL be positioned at eye level (1.7 meters ABOVE the road surface at the current position along the street), oriented toward the Uphill_Direction. The camera Y position must always be computed as `roadSurfaceY + 1.7` where `roadSurfaceY` is the actual Y value of the road surface at the camera's Z position. The camera must never appear to be below, at, or embedded in the road surface.

---

### Requirement 4: Mirror Cube Building Shapes

**User Story:** As a visitor, I want each building to look like a mirror cube, so that the architectural concept is visually communicated.

#### Acceptance Criteria

1. THE Scene SHALL render each Building as a 3D mesh whose geometry is derived from a Mirror_Cube structure.
2. THE Scene SHALL represent each Building's geometry using a 3×3×3 grid of cuboid pieces, where each piece has distinct, non-uniform dimensions derived from the Mirror_Cube_Dimensions — the three slice widths along each axis (X: 30.6, 20, 9.6; Y: 26.6, 20, 13.6; Z: 22.1, 20, 18.1) define the proportions of all 27 cuboid pieces.
3. WHEN a Building has a Scramble_Level of 0, THE Scene SHALL render that Building as a uniform rectangular prism (Solved_State) with all pieces aligned.
4. WHEN a Building has a Scramble_Level of N (where N > 0), THE Scene SHALL render that Building with exactly N Layer_Moves applied to the Solved_State, where each Layer_Move rotates 9 adjacent pieces as a rigid group by exactly 90° around the cube's central axis.
5. THE Scene SHALL ensure that no two cuboid pieces overlap or intersect after any number of Layer_Moves are applied — pieces occupy non-overlapping physical positions at all times.
6. THE Scene SHALL ensure that consecutive Layer_Moves in the scramble sequence rotate around different axes (X, Y, or Z) — no two adjacent moves shall share the same rotation axis.
7. THE Scene SHALL only apply Layer_Moves that are physically valid — a Layer_Move is valid only if the 9 pieces in the layer can rotate 90° without colliding with pieces in adjacent layers during the rotation. The scramble sequence must be verified to contain only physically possible moves given the Mirror_Cube_Dimensions.
8. THE Scene SHALL scale the Mirror_Cube_Dimensions proportionally to the Building's total size while preserving the exact ratios between slices on each axis.
9. THE Scene SHALL ensure that after any number of Layer_Moves, the resulting cube configuration remains stable on a flat surface — the bottom layer of the cube (the 9 pieces forming the lowest horizontal slab) must share a common flat base plane, OR the cube's center of gravity must remain above a sufficiently large support area formed by the bottom-most pieces to prevent toppling. The scramble sequence must not produce a configuration where the cube would tip over if placed on the ground.

---

### Requirement 5: Progressive Scramble Gradient Along the Street

**User Story:** As a visitor, I want buildings to become progressively more "scrambled" as I look downhill, so that the street tells a visual story of order emerging from chaos.

#### Acceptance Criteria

1. THE Scene SHALL assign each Building a unique Scramble_Level based on its position along the Street, where buildings closer to the Downhill_Direction end receive higher Scramble_Level values.
2. THE Scene SHALL assign the Building at the furthest Uphill_Direction position a Scramble_Level of 0 (fully solved).
3. THE Scene SHALL assign each subsequent Building (moving downhill) a Scramble_Level exactly 1 greater than the previous Building, so that each Building is exactly one Layer_Move more scrambled than its uphill neighbor.
4. THE Scene SHALL place Buildings in a zigzag pattern, alternating left and right along the Street.
5. THE Scene SHALL ensure that every Building has a unique Scramble_Level — no two Buildings share the same level.

---

### Requirement 6: Visual Style and Materials

**User Story:** As a visitor, I want the buildings and street to have a coherent visual style, so that the scene feels like a unified artistic work.

#### Acceptance Criteria

1. THE Website SHALL apply the E_Ink_Aesthetic throughout all page elements, using only the Grayscale_Palette with no color (hue) anywhere on the page.
2. THE Website SHALL render the page background in near-white or light gray (no darker than #DDDDDD), and all body text in near-black (no lighter than #222222).
3. THE Scene SHALL render the road surface in a dark gray/asphalt tone (~#333333), visually representing real asphalt, distinct from the near-black building bodies and the lighter sidewalk areas.
3. THE Scene SHALL apply grayscale-only materials to all Building meshes, road surface, and any other geometry — no colored materials shall be used in the 3D scene.
4. THE Scene SHALL apply a consistent material style to all Building meshes that visually distinguishes the irregular faces of unsolved geometry from the flat faces of solved geometry through grayscale shading contrast alone.
5. THE Scene SHALL render the road surface of the Street with a grayscale material visually distinct from the Building materials.
6. THE Scene SHALL include ambient and directional lighting configured to maximize the legibility of three-dimensional geometry through grayscale shading, ensuring depth and surface detail are clearly readable without color cues.
7. THE Scene SHALL render each outer (exposed) face of every cuboid piece with a Sticker appearance: the sticker covers nearly the entire face surface, with only a very thin border gap (approximately 2% of the face dimension) at the edges revealing the dark plastic body beneath.
8. THE Scene SHALL render the Sticker surface with a glass-like reflective material (brushed silver/chrome appearance) that partially reflects surrounding objects in the scene.
9. THE Scene SHALL render the thin border gap around each Sticker and all piece edges in near-black, representing the dark plastic body of the cube. This body material SHALL be completely non-reflective (matte) and maintain a constant dark appearance regardless of lighting angle or sun position — it must never appear light or shiny when illuminated.
10. THE Scene SHALL render cuboid piece faces that are NOT exposed (internal faces between adjacent pieces) with a plain near-black matte material representing the dark plastic body of the cube. When pieces move to different grid positions via Layer_Moves, previously internal faces become visible and SHALL display as dark plastic (no sticker).
11. WHEN a Layer_Move displaces pieces, THE Scene SHALL render pieces protruding beyond adjacent layers where a thick piece occupies a slot originally held by a thin piece — pieces in the same rotated layer maintain their relative positions to each other (as if glued together), and the layer as a whole shifts relative to adjacent layers based on the differing slice heights.
12. THE Scene SHALL position pieces within a rotated layer so that all 9 pieces share a common face plane on the rotation axis side — the layer remains a flat slab after rotation, with overhangs/protrusions only visible from adjacent layers' perspective.

---

### Requirement 7: Uphill Perspective

**User Story:** As a visitor, I want the street to appear to recede uphill into the distance, so that the spatial gradient from complex to simple is immediately readable.

#### Acceptance Criteria

1. THE Camera SHALL use a perspective projection with a field of view between 45 and 75 degrees to produce natural depth perception.
2. THE Scene SHALL position the Street geometry so that it rises in elevation from the Camera position toward the Uphill_Direction end, creating a visible uphill slope.
3. THE Scene SHALL scale or position Buildings so that buildings farther from the Camera appear smaller, reinforcing the perspective depth cue.

---

### Requirement 8: Performance and Deployment

**User Story:** As a visitor, I want the website to load and run smoothly, so that I can enjoy the experience without technical interruptions.

#### Acceptance Criteria

1. THE Website SHALL be deployable as a Next.js application on the Vercel platform without additional server-side infrastructure. The application MUST use `output: 'export'` configuration to produce a fully static site (plain HTML/JS/CSS files) with ZERO serverless function invocations at runtime. No server-side rendering, no API routes, no dynamic server behavior — the site must be served entirely from Vercel's CDN edge as pre-built static files to avoid consuming any compute credits on the Vercel Hobby (free) account.

2. THE Renderer SHALL target a minimum of 30 frames per second on a device with a mid-range GPU when rendering the full Scene.
3. WHEN the Scene is first loaded, THE Website SHALL display the rendered Scene within 5 seconds on a broadband connection.
4. THE Website SHALL serve all static 3D assets and scripts in a format compatible with modern evergreen browsers (Chrome, Firefox, Safari, Edge).

---

### Requirement 9: Interactive Scene Controls

**User Story:** As a visitor, I want to adjust the camera position, camera orientation, and sun lighting via sliders, so that I can explore the street scene from different viewpoints and lighting conditions.

#### Acceptance Criteria

1. THE Website SHALL render a Controls_Panel as an overlay or panel within or directly adjacent to the 3D visualization section, not within the Intro_Section.
2. THE Controls_Panel SHALL contain exactly 6 labeled sliders: Street Position, Camera Height, Camera Horizontal Rotation, Camera Vertical Tilt, Sun Horizontal (Azimuth), and Sun Vertical (Elevation).
3. THE Controls_Panel SHALL apply the E_Ink_Aesthetic to all slider elements, using only the Grayscale_Palette with no color (hue).
4. WHEN the Street Position slider is adjusted, THE Scene SHALL move the Camera along the Street between Camera_Position 0.0 (Downhill_Direction end) and Camera_Position 1.0 (Uphill_Direction end) in real time, with no submit action required.
5. WHEN the Camera Height slider is adjusted, THE Scene SHALL position the Camera at a height between 1.7 meters (eye level, walking on the street) and 400 meters (bird's eye/aerial view) above the road surface in real time. The slider SHALL be initialized at 1.7m (street-level walking view).
6. WHEN the Camera Horizontal Rotation slider is adjusted, THE Scene SHALL rotate the Camera around the vertical axis across the full Camera_H_Rotation range of 0° to 360° in real time.
7. THE Controls_Panel SHALL initialize the Camera Horizontal Rotation slider at the value corresponding to the Camera facing the Uphill_Direction.
8. WHEN the Camera Vertical Tilt slider is adjusted, THE Scene SHALL tilt the Camera between Camera_V_Tilt −90° (looking straight down) and +60° (well above horizon) in real time.
9. THE Controls_Panel SHALL initialize the Camera Vertical Tilt slider at Camera_V_Tilt 10° (slightly upward, natural street-level view).
10. WHEN the Sun Horizontal (Azimuth) slider is adjusted, THE Scene SHALL rotate the directional light to the corresponding Sun_Azimuth between 0° and 360° in real time, updating shadow directions accordingly.
11. WHEN the Sun Vertical (Elevation) slider is adjusted, THE Scene SHALL set the directional light to the corresponding Sun_Elevation between 0° (horizon) and 90° (zenith) in real time.
12. THE Controls_Panel SHALL initialize the Sun Vertical (Elevation) slider at Sun_Elevation 45°.
13. THE Controls_Panel SHALL display a visible text label identifying each slider's purpose directly adjacent to the slider control.
14. WHEN any slider value changes, THE Scene SHALL update the corresponding scene property within the same rendered frame, with no perceptible lag between slider movement and scene response.

---

### Requirement 10: Street Furniture (Benches and Street Lights)

**User Story:** As a visitor, I want to see benches and street lights along the street, so that the scene feels like a real urban environment with a consistent Rubik's puzzle design language.

#### Acceptance Criteria

1. THE Scene SHALL include Snake_Bench objects placed along the Street between Buildings, providing visual street furniture at realistic proportions derived from the 0.45m Snake_Prism_Module: seat height approximately 0.45 meters, seat width approximately 0.45 meters, depth approximately 0.55 meters, and length approximately 1.5 meters (2-seat) to 2 meters (3-seat), with overall height approximately 0.9 meters for bench types that include a raised backrest.
2. THE Scene SHALL include Snake_Street_Light objects placed along the Street at regular intervals, providing vertical elements of approximately 8.5 to 9 meters total height, built as a single straight run of AS MANY pieces as needed at the TRUE 0.45m piece edge (no group scaling; about 26 pieces), ending in a short cantilever lamp-head arm of 2 pieces that turns approximately 90° toward the road, producing a hook / walking-cane / numeral-1 profile at the very top that extends horizontally over the road.
3. THE Scene SHALL construct each Snake_Bench from a chain of at most 24 connected triangular prism pieces (Rubiks_Snake) built with the Snake_Engine on the 0.45m piece edge, configured as one of the following seven bench types. Each type SHALL be a valid, collision-free Rubik's Snake configuration, and every one of the seven types SHALL be used at one or more locations along the Street:
   - **Type A — Straight bar bench**: A straight run of about 4–5 pieces laid flat, forming a low bar with a zigzag of triangles along its sides, backless. Bench length varies with the piece count.
   - **Type B — Flat zigzag bar bench**: A flat run whose joint turns give a visibly different zigzag from Type A, backless.
   - **Type C — Sofa/lounger bench**: A long low straight seat run with a half-turn joint near one end that raises the last pieces as a short backrest/armrest.
   - **Type D — Trough bench**: A long low straight seat run with half-turn joints near BOTH ends that raise two armrests, forming a shallow trough.
   - **Type E — Peaked/sawtooth ridge bench**: A chain whose joint turns lift pieces into a row of small triangular peaks (a roof-gable / sawtooth profile), backless and decorative.
   - **Type F — L-shaped corner bench**: A straight flat run that turns 90° in the horizontal plane at its middle, forming an L-shaped corner bench.
   - **Type G — Compact folded stool/accent piece**: A tightly folded configuration reading as a compact stool or sculptural accent, sized for narrow spots.
4. THE Scene SHALL construct each Snake_Street_Light with the Snake_Engine on the TRUE 0.45m piece edge (no group scaling), as a straight vertical run of about 26 pieces reaching approximately 8.6 meters, followed by a half-turn joint that turns the run by 90° and EXACTLY 2 pieces forming a short cantilever lamp-head arm that produces a hook / walking-cane / numeral-1 profile at the top and extends horizontally over the road. THE light-emitting source SHALL be the open triangular end face at the tip of the horizontal arm (the exposed triangular face of the last piece), which points outward and downward toward the road surface. The chain MAY use more than 24 pieces, but SHALL be valid and collision-free.
5. THE Scene SHALL render all Rubiks_Snake pieces in the Grayscale_Palette and E_Ink_Aesthetic with two alternating colors along the chain (even-indexed pieces one color, odd-indexed pieces the other; 12 + 12 in a 24-piece snake), with no hue.
6. THE Scene SHALL place Snake_Bench objects on the sidewalk area between the road edge and the Buildings, oriented so that the longest dimension of the bench runs PARALLEL to the main street direction (along the Z axis in world space). The bench seat should face toward the road. If the chain naturally extends in a different direction, it must be rotated so the longest axis aligns with the street.
7. THE Scene SHALL place Snake_Street_Light objects at the road edge between Buildings, with the 2-piece cantilever lamp-head arm bent horizontally TOWARD the road center (perpendicular to the street direction) so that the open triangular end face at the arm tip aims outward and downward at the road surface and illuminates the road.
8. THE Scene SHALL size each Rubiks_Snake piece so the edge of its square faces equals 0.45 meters (the SNAKE_MODULE), giving a rectangular face of about 0.45 × 0.64 meters and a piece height of about 0.32 meters, for benches, street lights and fountains alike. Bench seat height and seat width each measure approximately 0.45 meters.
9. THE Scene SHALL render every piece of furniture with flat-shaded faces in its alternating color so the triangular faces read as a zigzag of light and dark triangles clearly visible from typical viewing angles; no piece SHALL appear as a solid block. FOR each Snake_Street_Light, THE Scene SHALL show the alternating light/dark pattern along the ENTIRE length of the pole from street level, and THE pole SHALL NOT render as a plain smooth column at any point along its height.
10. THE Scene SHALL space street furniture proportionally along the street at approximately 30-meter intervals in real-world scale, aligned with the gaps between buildings so they do not overlap with or obstruct building placement.
11. THE Scene SHALL orient each Snake_Street_Light so the single straight vertical pole stands upright parallel to the world Y axis, and the 2-piece cantilever lamp-head arm bends 90° horizontally toward the road center (perpendicular to the street direction), placing the open triangular end face at the arm tip over the road aimed at the road surface.
12. THE Scene SHALL join consecutive pieces at a square face. At each joint the shared square face may be turned in steps of 90° (0°, 90°, 180°, 270°) and all later pieces move with it. In the straight position (turn 0), consecutive pieces form an alternating up/down zigzag positioned exactly as specified in Requirement 13.
13. THE Scene SHALL place a Snake_Fountain at the corner of each access road intersection with the main street (choosing the corner closest to the intersection). Each fountain is built with the Snake_Engine on the TRUE 0.45m piece edge (no artificial scaling), folded into a spherical/globe ball about 0.9–1.5m in diameter. The chain MAY use more than 24 pieces, but SHALL be a valid, collision-free configuration.
14. THE Scene SHALL render water springs emerging from the center of each of the 4 rectangular side faces adjacent to the top face of the Snake_Fountain globe. Each of the 4 water springs SHALL flow outward and downward from the middle of its respective rectangular face, creating 4 symmetrical water streams around the globe.
15. THE Scene SHALL ensure each Snake_Bench is a valid configuration of at most 24 pieces of a standard Rubik's Snake. THE Scene SHALL construct each Snake_Street_Light and each Snake_Fountain from the same pieces and joint rules, where such chains MAY use more than 24 pieces.
16. THE Scene SHALL ensure that no snake-based configuration used for ANY street furniture (benches, street lights and fountains alike, whatever the number of pieces) has two non-adjacent pieces overlapping in its final pose, as validated by the Snake_Engine. Only the final pose is validated. Contact between faces, edges or corners is allowed.

> **Dimension notes (traceability):** Street-furniture proportions were derived from real-world references and the 0.45m Snake_Prism_Module. Street light pole heights (8–12m for main roads) follow public street-design guidance; bench dimensions (seat height ≈ 0.43–0.48m, overall ≈ 0.9m) follow standard furniture references; on-street parallel parking dimensions (≈6.0m × ≈2.4m) follow standard parking guidance. Content was synthesized and rephrased for licensing compliance.

---

### Requirement 11: Road Markings and Parking

**User Story:** As a visitor, I want to see road markings and parking areas, so that the street feels like a realistic urban road with familiar traffic elements.

#### Acceptance Criteria

1. THE Scene SHALL render the road surface in a medium gray tone, visually distinct from the lighter sidewalk/background areas and the darker building bodies.
2. THE Scene SHALL render solid white lines along both edges of the road (left and right), running the full length of the Street from Downhill_Direction to Uphill_Direction.
3. THE Scene SHALL render a dashed white center line along the middle of the road, dividing it into two lanes. The center line dashes SHALL be 1 meter long with 1 meter gaps between them.
4. THE Scene SHALL render parking lot areas (parking bays) at several locations along the street. Each parking bay is formed by the outer road edge bulging OUTWARD (away from road center) to create a recessed parking pocket, where cars park PARALLEL to the road direction. The road edge SHALL ease outward, run approximately parallel to the road through the parking zone, then ease back inward, forming a smooth outward bulge (like a bump-out), not a separate rectangle. THE transitions where the edge curves outward and returns inward SHALL be rendered as smooth interpolated curves (for example smoothstep, cubic ease, or spline-based interpolation), producing a clean smooth bay outline with no angular corners and no wobbly or jagged segments. Each bay provides 5 parallel parking spaces (a ~30m flat parallel run at ~6.0m per car), with smoothstep ease-out/ease-in of ~3m and a pocket depth of ~2.5m.
5. THE Scene SHALL render inside each parking bay a single DASHED boundary line running PARALLEL to the road direction, following the road-side edge of the parking pocket, separating the parking lane within the bulge pocket from the through-traffic lane. THE Scene SHALL render short PERPENDICULAR tick lines crossing from the outer bulge edge inward to the dashed parallel boundary line, dividing the bay into individual parallel parking spaces, where each bay has 5 parallel spaces (a ~30m parallel run) and each parking space is approximately 2.4–2.5 meters wide and 6.0 meters long and runs along the street direction. THE dashed parallel boundary line and the perpendicular tick lines SHALL each use a dash length of 40cm with 30cm gaps.
6. THE Scene SHALL ensure all road markings (edge lines, center dashes, parking space lines) are rendered in white or near-white against the gray road surface, consistent with the Grayscale_Palette.
7. THE Scene SHALL render road markings as thin flat geometry slightly above the road surface to prevent z-fighting.
8. THE Scene SHALL render the solid edge line following the smooth interpolated contour of the outer bulge of each parking bay — where a bay bulges the road edge outward, the solid edge line SHALL follow the same smooth interpolated curve around the outer bulge and then return to the normal road edge, while the road-side lane-separating boundary line described in criterion 5 remains DASHED.
9. THE Scene SHALL maintain a minimum sidewalk walking width of 3 meters between the road edge (or parking bay edge) and any building or obstacle at all points along the street.
10. THE Scene SHALL render circular tree pit openings (approximately 1.5m diameter) at regular intervals along the sidewalk where there are no parking bays. The tree pits SHALL be positioned on the same lateral line as the center of the parking bays (i.e., at the same distance from the road edge as the middle of where a parking bay would be).
11. THE Scene SHALL place Snake_Bench objects adjacent to tree pits, combining benches and trees into paired sidewalk furniture elements. The bench type selected for each location SHALL be chosen based on the available gap length between tree pits — longer gaps get longer bench types (Type A Straight bar, Type B Flat zigzag bar, Type C Sofa/lounger, Type D Trough), shorter gaps get shorter bench types (Type E Peaked/sawtooth ridge, Type F L-shaped corner, Type G Compact folded stool). Benches SHALL fit within the gap between their adjacent tree and the next obstacle without overlapping.
12. THE Scene SHALL position the parking bays on the left and right sides of the road STAGGERED (offset) relative to each other along the length of the road, so that a left-side bay and the nearest right-side bay are offset along the Z (street) direction and are NOT directly opposite each other.
13. THE Scene SHALL render the final geometry of every parking bay as a clean, smoothly interpolated shape — the outer bulge edge, the road-side dashed boundary line, and the solid edge line SHALL all follow smooth interpolated curves through the bay transitions, with no angular corners and no wobbly or jagged segments in the rendered outline.

---

### Requirement 12: Terrain and Building Platforms

**User Story:** As a visitor, I want to see the buildings sitting on distinct elevated platforms like a stepped hillside, so that the uphill gradient is clearly communicated through the terrain.

#### Acceptance Criteria

1. THE Scene SHALL render the terrain beneath the buildings as a series of large flat steps (platforms), one per building position, creating a staircase-like hillside on both sides of the road.
2. THE Scene SHALL position each building on its own flat platform step, with each successive step (moving uphill) being slightly higher than the previous one, matching the uphill slope of the street. Buildings SHALL always sit ABOVE their platform — the bottom face of the building must be at or above the top surface of its platform, never intersecting or passing through it. The platform top surface Y must equal the road surface Y at that building's Z position (sampled from the street path), and the building bottom face must be at `platformTopY + gap` where gap is a small clearance (e.g. 0.1m).
3. THE Scene SHALL render each platform step in a dark gray tone (~#444444), visually distinct from both the darker asphalt road (~#333333) and the lighter scene background.
4. THE Scene SHALL render the road surface as a smooth diagonal slope (following the street path curve), while the building platforms form discrete horizontal steps adjacent to the road on both sides. The road surface, platforms, and buildings must never intersect or pass through each other — all geometry must be non-overlapping with correct vertical ordering (road surface → platform on top → building on top of platform). The platform geometry must NOT extend vertically into the building volume — the platform thickness should be small (0.2–0.5m) and only form a thin slab below the building.
5. THE Scene SHALL ensure the vertical face (riser) of each step is visible between platforms, creating the visual impression of large stairs ascending the hillside.
6. THE Scene SHALL extend each platform step laterally from the road edge to beyond the building position, providing a visible ground surface beneath each building. The platform's lateral (X) extent must be large enough to hold the building footprint with clearance, but its vertical thickness must remain thin to avoid intersecting the building.
7. THE Scene SHALL position each building NOT at the center of its platform, but toward the back (away from the main street), leaving a gap between the building and the road edge. This gap SHALL contain a short access road (perpendicular to the main street) connecting the building's platform to the main road.
8. THE Scene SHALL render each short access road as a small road surface (same dark asphalt tone as the main road, ~#333333) running perpendicular from the main street edge to the building's platform, bridging the elevation difference between the main road slope and the platform's flat level.
9. THE Scene SHALL use interpolation geometry (a smooth ramp or curved surface) to connect the sloped main street surface with the flat horizontal access roads, since the main street is not horizontal but the access roads and platforms are. The transition must appear as a natural road connection without sharp discontinuities. The ramp geometry must be rendered as a visible surface (not invisible) and must smoothly go from the road's Y elevation at the junction point up/down to the platform's Y elevation over a length of 3–5m.
10. THE Scene SHALL treat the main road, access roads, ramps, and platforms as one continuous 3D surface with NO gaps, holes, or empty spaces between them. Every point on the ground plane between the road edge and the building must be covered by solid geometry — there must be no visible "void" or missing surface where you could see through to the background below. The entire ground area must read as a continuous connected surface.
11. THE Scene SHALL extend each platform at least 20 meters beyond the building footprint in the lateral direction (away from the main road) — for right-side buildings the platform extends further to the right, for left-side buildings further to the left.
12. THE Scene SHALL render a lighter gray "grass" fill surface (~#777777 or similar) covering ALL remaining ground area that is not road, not sidewalk, not parking bay, and not platform. This grass surface shall extend to a total width of approximately 400 meters (200m on each side from the road center), filling continuously with no gaps. This provides a visible ground plane in all directions so there is never a void visible from any camera angle including bird's eye view.
13. THE Scene SHALL render the grass fill at the same elevation as the adjacent platform step at each Z position, creating a continuous ground surface that extends outward from the platforms to the horizon in all lateral directions.

---

### Requirement 13: Snake Engine

**User Story:** As the site owner, I want one reusable engine that builds and validates Rubik's Snake chains from simple joint data, so that every piece of street furniture follows the real snake rules and the engine can be reused outside this project.

#### Acceptance Criteria

1. THE Snake_Engine SHALL define the first piece with edge A and vertices P0 = [0, 0, 0], P1 = [A·√2, 0, 0], P2 = [A·√2, A, 0], P3 = [0, A, 0], P4 = [0.5·A·√2, 0, A/√2] and P5 = [0.5·A·√2, A, A/√2].
2. WHEN the Joint_Turn between the first and second piece is 0, THE Snake_Engine SHALL place the second piece so that it shares the square face P1, P4, P5, P2 of the first piece and adds the vertices [A·√2 + A/√2, 0, A/√2] and [A·√2 + A/√2, A, A/√2].
3. THE Snake_Engine SHALL represent each joint as a Joint_Turn of 0, 1, 2 or 3 quarter turns about the normal through the center of the square face shared by its two pieces.
4. WHEN a Joint_Turn is applied, THE Snake_Engine SHALL keep the four vertices of the shared square face common to both neighbouring pieces, keep all earlier pieces unchanged, and move all later pieces together as one rigid body.
5. WHEN one quarter turn is applied to the joint between the first and second piece of a straight chain, THE Snake_Engine SHALL move the second piece's vertices from P4 to P1, from P1 to P2, from P2 to P5 and from P5 to P4.
6. THE Snake_Engine SHALL give piece i the color index i modulo 2, so that a 24-piece snake has 12 pieces of each color alternating along the chain.
7. THE Snake_Engine SHALL support chains of any length of at least 1 piece, including chains longer than 24 pieces.
8. WHEN validating a configuration, THE Snake_Engine SHALL evaluate overlap between non-adjacent pieces only in the final pose, SHALL treat face, edge or point contact within a small tolerance as no collision, and SHALL NOT check the turning motion.
9. IF a requested Joint_Turn would produce a final pose with overlapping pieces, THEN THE Snake_Engine SHALL reject the turn and leave the configuration unchanged.
10. THE Snake_Engine SHALL be implemented in a single source file that contains no import statements and no dependency on Three.js, React, Next.js or the DOM.
11. THE Snake_Engine SHALL accept and return only JSON-serializable data.
12. THE Snake_Geometry_Adapter SHALL be the only snake module that converts Snake_Engine output into Three.js objects.
