import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

interface JunoStageProps {
  modelUrl: string;
  onReady?: () => void;
  onError?: (message: string) => void;
}

/**
 * Stage for Juno's own character model (Hunyuan3D GLB).
 *
 * The mesh is a static, unrigged sculpt — no skeleton, no blendshapes — so
 * it cannot play the VRM bone clips. It gets a procedural idle instead:
 * a slow sway, a gentle bob, and pointer parallax, until the rigged VRM
 * version of Juno lands (Blender/VRM art track in the architecture plan).
 */
export function JunoStage({ modelUrl, onReady, onError }: JunoStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a1408, 1.6);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 4, 3);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xfff2df, 0.85);
    fill.position.set(0, 1.5, 5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x7cf7d4, 0.9);
    rim.position.set(-3, 2, -2.5);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    const pointer = new THREE.Vector2(0, 0);
    const onPointerMove = (event: PointerEvent) => {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointerMove);

    const resize = () => {
      const w = canvas.clientWidth || 1;
      const h = canvas.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let model: THREE.Object3D | null = null;
    const loader = new GLTFLoader();
    loader.loadAsync(modelUrl).then((gltf) => {
      if (disposed) return;
      model = gltf.scene;
      // The Hunyuan3D export comes in upside down and facing -Z; a PI
      // rotation around X rights it and turns it toward the camera.
      model.rotation.x = Math.PI;
      model.updateMatrixWorld(true);
      // Frame the sculpt: center it, rest its feet at y=0, scale to ~1.55 tall.
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = size.y > 0 ? 1.55 / size.y : 1;
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      group.add(model);
      camera.position.set(0, 0.95, 3.1);
      camera.lookAt(0, 0.8, 0);
      (window as unknown as Record<string, unknown>).__junoOmniAvatarReady = true;
      callbacks.current.onReady?.();
    }).catch((err: unknown) => {
      if (disposed) return;
      const message = err instanceof Error ? err.message : String(err);
      (window as unknown as Record<string, unknown>).__junoOmniAvatarError = message;
      callbacks.current.onError?.(message);
    });

    const clock = new THREE.Clock();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      group.rotation.y = Math.sin(t * 0.35) * 0.22 + pointer.x * 0.25;
      group.rotation.x = pointer.y * 0.06;
      group.position.y = Math.sin(t * 1.35) * 0.022;
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      renderer.dispose();
    };
  }, [modelUrl]);

  return <canvas ref={canvasRef} className="avatar-canvas" aria-label="Juno Omni — Juno character model" />;
}
