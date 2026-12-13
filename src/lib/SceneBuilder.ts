import * as THREE from "three";
import { createBuilding } from "./BuildingFactory";
import { buildRoadMarkings, getBays, bayOffset } from "./RoadMarkings";
import { buildStreetFurniture } from "./StreetFurniture";
import { buildTerrainPlatforms } from "./TerrainPlatforms";

/** Total bounding box side length for buildings in world units (8 floors × 3m = 24m). */
const TOTAL_SIZE = 24;

/**
 * The street path rises from the camera end (downhill) to the far end (uphill).
 * 500m long (500 world units), rising ~50m over that distance (~10% grade).
 */
export const streetPath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 16, -166),
  new THREE.Vector3(0, 33, -333),
  new THREE.Vector3(0, 50, -500),
]);

/** Total number of buildings along the street */
const BUILDING_COUNT = 12;

/** Road length in world units (500m) */
const ROAD_LENGTH = 500;

/** Half of the road width (road is 14m wide for 7m road + parking bay widenings) */
const STREET_HALF_WIDTH = 7;

/** Extra lateral offset from road edge to building center */
const BUILDING_OFFSET = 20;

export interface SceneObjects {
  roadMesh: THREE.Mesh;
  buildingGroupLeft: THREE.Group;
  buildingGroupRight: THREE.Group;
  roadMarkings: THREE.Group;
  streetFurniture: THREE.Group;
  terrainPlatforms: THREE.Group;
  streetPath: THREE.CatmullRomCurve3;
}

/**
 * Build the road mesh: a subdivided PlaneGeometry displaced in Y to follow the
 * street path curve, with the road-edge vertices pushed outward at parking bays
 * so the asphalt bulges out smoothly (using the shared `bayOffset` contour).
 *
 * The plane needs lateral resolution (columns across X) so the bulge is smooth,
 * and high Z resolution so the ease-in/ease-out contour reads cleanly.
 */
function buildRoadMesh(): THREE.Mesh {
  const WIDTH_SEGMENTS = 8;
  const LENGTH_SEGMENTS = 240;
  const geometry = new THREE.PlaneGeometry(
    14,
    ROAD_LENGTH,
    WIDTH_SEGMENTS,
    LENGTH_SEGMENTS
  );
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2));

  // Shift the road mesh so it goes from Z=0 to Z=-500 (matching the street path)
  // After rotation, the plane spans Z from +250 to -250 (centered at 0).
  // We shift it by -250 so it goes from 0 to -500.
  geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, -250));

  const bays = getBays(streetPath);
  const halfWidth = STREET_HALF_WIDTH; // 7
  // Only vertices near the very edge get pushed; inner lane stays flat. Vertices
  // whose |X| exceeds this threshold are scaled toward the edge push.
  const EDGE_THRESHOLD = halfWidth - 1; // start easing the push from X=±6

  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    // Road Z ranges from 0 to -500. Map to t ∈ [0, 1]: t = -z / 500
    const t = Math.max(0, Math.min(1, -z / 500));
    const pathPoint = streetPath.getPointAt(t);
    posAttr.setY(i, pathPoint.y);

    // Determine which road edge this vertex belongs to, if any.
    const side: -1 | 1 | 0 = x <= -EDGE_THRESHOLD ? -1 : x >= EDGE_THRESHOLD ? 1 : 0;
    if (side !== 0) {
      // Sum bay offsets for the matching side at this Z.
      let offset = 0;
      for (const bay of bays) {
        if (bay.side !== side) continue;
        const o = bayOffset(z, bay);
        if (o > offset) offset = o;
      }
      if (offset > 0) {
        // Scale the push by how close the vertex is to the edge so the inner
        // lane stays flat and only the edge-most band bulges outward.
        const frac =
          (Math.abs(x) - EDGE_THRESHOLD) / (halfWidth - EDGE_THRESHOLD);
        const scale = Math.min(1, Math.max(0, frac));
        posAttr.setX(i, x + side * offset * scale);
      }
    }
  }
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({ color: "#333333" });
  return new THREE.Mesh(geometry, material);
}

/**
 * Construct the full scene: road mesh + 12 buildings in a zigzag pattern.
 *
 * Buildings alternate left/right along the street.
 * Each building gets a unique scramble level:
 *   Building 0 (downhill) = 11 moves (most scrambled)
 *   Building 1 = 10 moves
 *   ...
 *   Building 10 = 1 move
 *   Building 11 (uphill) = 0 moves (fully solved)
 */
export function buildScene(): SceneObjects {
  const roadMesh = buildRoadMesh();

  const buildingGroupLeft = new THREE.Group();
  const buildingGroupRight = new THREE.Group();

  for (let i = 0; i < BUILDING_COUNT; i++) {
    const t = (i + 0.5) / BUILDING_COUNT;

    // Each building gets a unique move count: 11, 10, 9, ... 1, 0
    const scrambleMoves = (BUILDING_COUNT - 1) - i;

    const pathPoint = streetPath.getPointAt(t);
    const roadY = pathPoint.y;
    // Building sits on the continuous ground mesh surface.
    // Add 0.5m clearance above platform to ensure it's clearly ABOVE ground, never clipping.
    const buildingCenterY = roadY + TOTAL_SIZE / 2 + 0.5;

    const isLeft = i % 2 === 0;
    const side = isLeft ? "left" : "right";
    const xOffset = isLeft
      ? -(STREET_HALF_WIDTH + BUILDING_OFFSET)
      : +(STREET_HALF_WIDTH + BUILDING_OFFSET);

    const building = createBuilding({ scrambleMoves, side, index: i });
    building.position.set(
      pathPoint.x + xOffset,
      buildingCenterY,
      pathPoint.z
    );
    building.userData.scrambleMoves = scrambleMoves;

    if (isLeft) {
      buildingGroupLeft.add(building);
    } else {
      buildingGroupRight.add(building);
    }
  }

  return {
    roadMesh,
    buildingGroupLeft,
    buildingGroupRight,
    roadMarkings: buildRoadMarkings(streetPath),
    streetFurniture: buildStreetFurniture(streetPath),
    terrainPlatforms: buildTerrainPlatforms(streetPath),
    streetPath,
  };
}
