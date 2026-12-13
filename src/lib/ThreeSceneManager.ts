import * as THREE from "three";
import { buildScene, streetPath } from "./SceneBuilder";
import { LightingManager } from "./LightingManager";
import { CameraController } from "./CameraController";
import type { SceneManagerOptions } from "../types";

/**
 * Manages the Three.js renderer, scene, camera, lighting, and animation loop.
 * Owns the full lifecycle: initialization, resize handling, and disposal.
 */
export class ThreeSceneManager {
  private readonly _renderer: THREE.WebGLRenderer;
  private readonly _scene: THREE.Scene;
  private readonly _camera: THREE.PerspectiveCamera;
  private readonly _lightingManager: LightingManager;
  private readonly _cameraController: CameraController;
  private readonly _resizeObserver: ResizeObserver;

  private _animationFrameId: number | null = null;

  constructor(options: SceneManagerOptions) {
    const { canvas, onReady } = options;

    // --- Renderer ---
    this._renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this._renderer.setPixelRatio(window.devicePixelRatio);
    this._renderer.setClearColor("#E8E8E8");
    this._renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this._renderer.toneMappingExposure = 1.0;

    // --- Camera ---
    const aspect = canvas.clientWidth / canvas.clientHeight || 1;
    this._camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 2000);

    // --- Scene ---
    this._scene = new THREE.Scene();

    // --- Build scene objects ---
    const { roadMesh, buildingGroupLeft, buildingGroupRight, roadMarkings, streetFurniture, terrainPlatforms } = buildScene();
    this._scene.add(roadMesh);
    this._scene.add(buildingGroupLeft);
    this._scene.add(buildingGroupRight);
    this._scene.add(roadMarkings);
    this._scene.add(streetFurniture);
    this._scene.add(terrainPlatforms);

    // --- Environment map for mirror reflections ---
    // Generate a simple grayscale gradient environment for the chrome material
    // to reflect. This keeps the e-ink aesthetic while giving the mirror
    // surfaces something to reflect.
    if (typeof this._renderer.compile === "function") {
      const pmremGenerator = new THREE.PMREMGenerator(this._renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0xd0d0d0);
      const envLight1 = new THREE.DirectionalLight(0xffffff, 2);
      envLight1.position.set(1, 1, 1);
      envScene.add(envLight1);
      const envLight2 = new THREE.DirectionalLight(0x888888, 1);
      envLight2.position.set(-1, -0.5, -1);
      envScene.add(envLight2);
      const envTexture = pmremGenerator.fromScene(envScene).texture;
      this._scene.environment = envTexture;
      pmremGenerator.dispose();
    }

    // --- Lighting ---
    this._lightingManager = new LightingManager(this._scene);

    // --- Camera controller ---
    this._cameraController = new CameraController(this._camera, streetPath);

    // --- Initialize camera ---
    this._cameraController.setStreetPosition(0);
    this._cameraController.setHRotation(0);
    this._cameraController.setVTilt(10);

    // --- Resize observer ---
    const container = canvas.parentElement ?? canvas;
    this._resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this._resizeObserver.observe(container);

    // Initial size sync
    this.handleResize();

    // --- Start render loop ---
    this._startRenderLoop();

    onReady?.();
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  setStreetPosition(t: number): void {
    this._cameraController.setStreetPosition(t);
  }

  setCameraHRotation(deg: number): void {
    this._cameraController.setHRotation(deg);
  }

  setCameraVTilt(deg: number): void {
    this._cameraController.setVTilt(deg);
  }

  setCameraHeight(h: number): void {
    this._cameraController.setCameraHeight(h);
  }

  setSunAzimuth(deg: number): void {
    this._lightingManager.setAzimuth(deg);
  }

  setSunElevation(deg: number): void {
    this._lightingManager.setElevation(deg);
  }

  handleResize(): void {
    const canvas = this._renderer.domElement;
    const container = canvas.parentElement ?? canvas;
    const { width, height } = container.getBoundingClientRect();

    if (width > 0 && height > 0) {
      this._renderer.setSize(width, height, false);
      this._camera.aspect = width / height;
      this._camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    // Cancel animation loop
    if (this._animationFrameId !== null) {
      cancelAnimationFrame(this._animationFrameId);
      this._animationFrameId = null;
    }

    // Disconnect resize observer
    this._resizeObserver.disconnect();

    // Dispose all geometries and materials in the scene
    this._scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) {
          object.material.forEach((m) => m.dispose());
        } else {
          object.material?.dispose();
        }
      }
    });

    // Dispose renderer
    this._renderer.dispose();
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  private _startRenderLoop(): void {
    const loop = () => {
      this._animationFrameId = requestAnimationFrame(loop);
      this._renderer.render(this._scene, this._camera);
    };
    loop();
  }

  // Expose internals for testing
  get renderer(): THREE.WebGLRenderer {
    return this._renderer;
  }

  get camera(): THREE.PerspectiveCamera {
    return this._camera;
  }

  get scene(): THREE.Scene {
    return this._scene;
  }
}
