import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildProceduralModel, detectSoftwareWebGL } from '../three/proceduralModels';
import type { ProceduralModelType } from '../types/cafetina';

export type LightingPreset = 'cafe' | 'golden' | 'studio';

interface ThreeCanvasStageProps {
  modelType: ProceduralModelType;
  customModelUrl?: string;
  isDark: boolean;
  interactive?: boolean;
  withBeans?: boolean;
  explodeAmount?: number;
  lightingPreset?: LightingPreset;
  autoRotate?: boolean;
  zoomSignal?: { seq: number; delta: number };
  resetSignal?: number;
  scrollProgress?: number;
  pointerOffset?: { x: number; y: number };
  className?: string;
}

const LIGHTING_PRESETS: Record<
  LightingPreset,
  { hemiSky: number; hemiGround: number; keyColor: number; keyIntensity: number; rimColor: number; rimIntensity: number; exposure: number }
> = {
  cafe: {
    hemiSky: 0xffe9c8,
    hemiGround: 0x262018,
    keyColor: 0xffe4b8,
    keyIntensity: 2.25,
    rimColor: 0xc2d491,
    rimIntensity: 1.25,
    exposure: 1.12,
  },
  golden: {
    hemiSky: 0xffd28a,
    hemiGround: 0x29180d,
    keyColor: 0xffb85c,
    keyIntensity: 2.65,
    rimColor: 0xffd778,
    rimIntensity: 1.65,
    exposure: 1.18,
  },
  studio: {
    hemiSky: 0xf7fafc,
    hemiGround: 0x1c2026,
    keyColor: 0xffffff,
    keyIntensity: 2.45,
    rimColor: 0xb8d4ff,
    rimIntensity: 1.35,
    exposure: 1.15,
  },
};

export function ThreeCanvasStage({
  modelType,
  customModelUrl,
  isDark,
  interactive = false,
  withBeans = true,
  explodeAmount = 0,
  lightingPreset = 'cafe',
  autoRotate = true,
  zoomSignal,
  resetSignal = 0,
  scrollProgress = 0,
  pointerOffset = { x: 0, y: 0 },
  className = '',
}: ThreeCanvasStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const dynamicPropsRef = useRef({
    explodeAmount,
    scrollProgress,
    pointerOffset,
    isDark,
    lightingPreset,
    autoRotate,
  });

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lightsRef = useRef<{
    hemi: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    renderer: THREE.WebGLRenderer;
  } | null>(null);

  useEffect(() => {
    dynamicPropsRef.current = {
      explodeAmount,
      scrollProgress,
      pointerOffset,
      isDark,
      lightingPreset,
      autoRotate,
    };

    if (lightsRef.current) {
      const cfg = LIGHTING_PRESETS[lightingPreset];
      lightsRef.current.hemi.color.setHex(cfg.hemiSky);
      lightsRef.current.hemi.groundColor.setHex(cfg.hemiGround);
      lightsRef.current.keyLight.color.setHex(cfg.keyColor);
      lightsRef.current.keyLight.intensity = cfg.keyIntensity;
      lightsRef.current.rimLight.color.setHex(cfg.rimColor);
      lightsRef.current.rimLight.intensity = cfg.rimIntensity;
      lightsRef.current.renderer.toneMappingExposure = cfg.exposure;
    }

    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate && !detectSoftwareWebGL();
    }
  }, [explodeAmount, scrollProgress, pointerOffset, isDark, lightingPreset, autoRotate]);

  // Apply interactive zoom pulses (+ / -)
  useEffect(() => {
    if (!zoomSignal || zoomSignal.seq === 0 || !cameraRef.current || !controlsRef.current) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const offset = camera.position.clone().sub(controls.target);
    const currentDist = offset.length();
    const nextDist = THREE.MathUtils.clamp(currentDist + zoomSignal.delta, 2.0, 7.2);
    offset.normalize().multiplyScalar(nextDist);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }, [zoomSignal]);

  // Apply camera reset pulse
  useEffect(() => {
    if (resetSignal === 0 || !cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(0, 1.85, interactive ? 3.9 : 4.25);
    controlsRef.current.target.set(0, 0.75, 0);
    controlsRef.current.update();
  }, [resetSignal, interactive]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 1.85, interactive ? 3.9 : 4.25);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const initialPreset = LIGHTING_PRESETS[dynamicPropsRef.current.lightingPreset];
    renderer.toneMappingExposure = initialPreset.exposure;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemi = new THREE.HemisphereLight(initialPreset.hemiSky, initialPreset.hemiGround, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(initialPreset.keyColor, initialPreset.keyIntensity);
    keyLight.position.set(4, 6, 4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(initialPreset.rimColor, initialPreset.rimIntensity);
    rimLight.position.set(-4, 3.5, -4);
    scene.add(rimLight);

    lightsRef.current = { hemi, keyLight, rimLight, renderer };

    const modelPivot = new THREE.Group();
    scene.add(modelPivot);

    const proceduralBuilt = buildProceduralModel(modelType, {
      isSoftwareGl,
      isDark: dynamicPropsRef.current.isDark,
      withBeans,
    });
    modelPivot.add(proceduralBuilt.root);

    let loadedGltfRoot: THREE.Object3D | null = null;
    if (customModelUrl) {
      const loader = new GLTFLoader();
      loader.load(
        customModelUrl,
        (gltf) => {
          const obj = gltf.scene;
          const box = new THREE.Box3().setFromObject(obj);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          obj.position.sub(center);
          obj.scale.setScalar(2.0 / maxDim);
          obj.position.y += 0.7;
          modelPivot.remove(proceduralBuilt.root);
          loadedGltfRoot = obj;
          modelPivot.add(obj);
        },
        undefined,
        () => {
          // Keep procedural fallback if external GLTF fails
        }
      );
    }

    let controls: OrbitControls | null = null;
    if (interactive) {
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.target.set(0, 0.75, 0);
      controls.minDistance = 2.0;
      controls.maxDistance = 7.2;
      controls.maxPolarAngle = Math.PI * 0.56;
      controls.autoRotate = dynamicPropsRef.current.autoRotate && !isSoftwareGl;
      controls.autoRotateSpeed = 1.15;
      controlsRef.current = controls;
    }

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let currentExplode = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const { explodeAmount: targetExplode, scrollProgress: scrollP, pointerOffset: ptr } =
        dynamicPropsRef.current;

      if (!interactive) {
        const targetRotY = elapsed * 0.28 + scrollP * Math.PI * 1.1 + ptr.x * 0.35;
        const targetRotX = 0.08 + ptr.y * 0.16;
        modelPivot.rotation.y = THREE.MathUtils.damp(modelPivot.rotation.y, targetRotY, 4.5, dt);
        modelPivot.rotation.x = THREE.MathUtils.damp(modelPivot.rotation.x, targetRotX, 4.5, dt);
        modelPivot.position.y = Math.sin(elapsed * 1.4) * 0.06 - 0.15;
      } else if (controls) {
        controls.update();
      }

      currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 6, dt);
      if (proceduralBuilt.animatedParts.explodeLayers) {
        for (const layer of proceduralBuilt.animatedParts.explodeLayers) {
          layer.object.position.y = layer.baseY + layer.offset * currentExplode;
        }
      }
      if (proceduralBuilt.animatedParts.beans) {
        proceduralBuilt.animatedParts.beans.rotation.y = elapsed * 0.18;
        proceduralBuilt.animatedParts.beans.position.y = Math.sin(elapsed * 0.9) * 0.06;
      }
      if (proceduralBuilt.animatedParts.steam) {
        proceduralBuilt.animatedParts.steam.position.y = Math.sin(elapsed * 1.8) * 0.07;
        proceduralBuilt.animatedParts.steam.rotation.y = elapsed * 0.4;
      }
      if (proceduralBuilt.animatedParts.splash) {
        proceduralBuilt.animatedParts.splash.position.y = Math.sin(elapsed * 2.1) * 0.03;
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls?.dispose();
      controlsRef.current = null;
      cameraRef.current = null;
      lightsRef.current = null;
      proceduralBuilt.dispose();
      if (loadedGltfRoot) {
        loadedGltfRoot.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = child as THREE.Mesh;
            m.geometry?.dispose();
          }
        });
      }
      envTex.dispose();
      renderer.dispose();
    };
  }, [modelType, customModelUrl, interactive, withBeans]);

  return <div ref={mountRef} className={`w-full h-full ${className}`} />;
}
