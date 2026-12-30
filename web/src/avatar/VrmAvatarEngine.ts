import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';
import { CLIP_NAMES, clipToAnimationClip, type ClipName, type MotionClipData } from './clipPlayer';

export type AvatarState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface AvatarEngineOptions {
  avatarUrl?: string;
  clipBaseUrl?: string;
  onProgress?: (fraction: number) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
  reducedMotion?: boolean;
}

const FOV = 28;
const VOWELS = ['aa', 'ih', 'ou', 'ee', 'oh'] as const;
type Vowel = (typeof VOWELS)[number];

function setExpr(vrm: VRM, name: string, value: number): void {
  try {
    vrm.expressionManager?.setValue(name, THREE.MathUtils.clamp(value, 0, 1));
  } catch {
    // Some avatars lack a given custom expression; safe to skip.
  }
}

function makeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(150, 235, 255, 0.95)');
  gradient.addColorStop(0.28, 'rgba(124, 247, 212, 0.55)');
  gradient.addColorStop(0.6, 'rgba(124, 120, 255, 0.16)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  gradient.addColorStop(0.45, 'rgba(0, 0, 0, 0.30)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

export class VrmAvatarEngine {
  private canvas: HTMLCanvasElement;
  private options: AvatarEngineOptions;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private vrm: VRM | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<ClipName, THREE.AnimationAction>();
  private currentLoop: ClipName = 'idle_a';
  private activeOneShot: THREE.AnimationAction | null = null;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private state: AvatarState = 'idle';
  private audioLevel = 0;
  private smoothedLevel = 0;
  private attenuatedMotion = false;
  private raf = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private stars: THREE.Points | null = null;
  private rings: THREE.Group | null = null;
  private glowSprite: THREE.Sprite | null = null;
  private glowTexture: THREE.CanvasTexture | null = null;
  private shadowTexture: THREE.CanvasTexture | null = null;
  private pointer = new THREE.Vector2(0, 0);
  private smoothPointer = new THREE.Vector2(0, 0);
  private lookTarget = new THREE.Object3D();
  private headBase = new THREE.Vector3();
  private blinkUntil = 0;
  private nextBlinkAt = 2.2 + Math.random() * 2;
  private lipTimer = 0;
  private lipVowel: Vowel = 'aa';
  private lipWeights: Record<Vowel, number> = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
  private expressionState = { happy: 0, relaxed: 0, sad: 0, angry: 0 };
  private frameWidth = 1;
  private frameHeight = 1;
  private deviceDpr = 1;

  constructor(canvas: HTMLCanvasElement, options: AvatarEngineOptions = {}) {
    this.canvas = canvas;
    this.options = options;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    this.camera.position.set(0, 1.25, 3.1);

    this.scene.add(this.lookTarget);
    this.buildAtmosphere();
    this.buildLights();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    this.handleResize();

    this.onPointerMove = this.onPointerMove.bind(this);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  async init(): Promise<void> {
    try {
      const avatarUrl = this.options.avatarUrl ?? '/avatars/vivi/model.vrm';
      const clipBase = this.options.clipBaseUrl ?? '/clips/duckbot-cc0';

      const [vrm, clips] = await Promise.all([
        this.loadVrm(avatarUrl),
        this.loadClips(clipBase)
      ]);

      if (this.disposed) {
        VRMUtils.deepDispose(vrm.scene);
        return;
      }

      this.vrm = vrm;
      this.scene.add(vrm.scene);

      // Bounding box for camera framing and shadow placement.
      vrm.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(vrm.scene);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      this.headBase.set(center.x, box.max.y, center.z);

      this.addContactShadow(box);
      this.setupMixer(vrm, clips);
      this.frameCamera(box);
      this.placeLookTarget();

      // First expression pass so the face starts relaxed, not blank.
      setExpr(vrm, 'relaxed', 0.12);

      // Warm up one render, then announce readiness.
      this.renderer.compile(this.scene, this.camera);
      this.renderFrame(0.016);
      this.clock.start();
      this.loop();
      this.options.onReady?.();
      (window as unknown as Record<string, unknown>).__junoOmniAvatarReady = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      (window as unknown as Record<string, unknown>).__junoOmniAvatarError = message;
      this.options.onError?.(message);
    }
  }

  setState(state: AvatarState): void {
    if (this.state === state) return;
    const previous = this.state;
    this.state = state;
    this.attenuatedMotion = state === 'thinking';
    if (previous === 'speaking' && state !== 'speaking') {
      this.audioLevel = 0;
    }
    if (state === 'speaking') {
      this.playLoop('talk_calm_1', 0.35);
    } else if (state === 'listening') {
      this.playLoop('listen_a', 0.45);
    } else if (state === 'thinking') {
      this.playLoop('idle_b', 0.5);
    } else {
      this.playLoop('idle_a', 0.5);
    }
  }

  setAudioLevel(level: number): void {
    this.audioLevel = THREE.MathUtils.clamp(level, 0, 1);
  }

  triggerWave(): void {
    this.playOneShot('wave');
  }

  triggerGesture(name: 'wave' | 'excited_bounce' | 'think' | 'bow' | 'dance'): void {
    this.playOneShot(name);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver.disconnect();
    if (this.vrm) {
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
    this.mixer = null;
    this.actions.clear();
    this.stars?.geometry.dispose();
    this.glowTexture?.dispose();
    this.shadowTexture?.dispose();
    this.renderer.dispose();
  }

  private async loadVrm(url: string): Promise<VRM> {
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = await loader.loadAsync(url, (event) => {
      if (event.total > 0) this.options.onProgress?.(Math.min(0.95, event.loaded / event.total));
    });
    const vrm = gltf.userData.vrm as VRM | undefined;
    if (!vrm) throw new Error('The VRM loader returned no avatar.');
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons?.(gltf.scene);
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) {
        object.frustumCulled = false;
        const mesh = object as THREE.Mesh;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) {
          if (!material) continue;
          // Keep toon faces bright and clean; disable harsh shadow receive.
          material.shadowSide = null;
        }
      }
    });
    this.options.onProgress?.(0.96);
    return vrm;
  }

  private async loadClips(baseUrl: string): Promise<Partial<Record<ClipName, MotionClipData>>> {
    const entries = await Promise.all(
      CLIP_NAMES.map(async (name) => {
        try {
          const response = await fetch(`${baseUrl}/${name}.json`);
          if (!response.ok) return null;
          return [name, (await response.json()) as MotionClipData] as const;
        } catch {
          return null;
        }
      })
    );
    const clips: Partial<Record<ClipName, MotionClipData>> = {};
    for (const entry of entries) {
      if (entry) clips[entry[0]] = entry[1];
    }
    return clips;
  }

  private buildLights(): void {
    const hemi = new THREE.HemisphereLight(0xd9f0ff, 0x201433, 0.72);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1df, 1.22);
    key.position.set(2.4, 3.4, 3.2);
    this.scene.add(key);

    const rim = new THREE.SpotLight(0x7cf7d4, 9, 9, Math.PI / 5, 0.55, 1.5);
    rim.position.set(-2.2, 2.8, -1.9);
    rim.target.position.set(0, 1.2, 0);
    this.scene.add(rim, rim.target);

    const rimWarm = new THREE.SpotLight(0xffb38a, 6, 9, Math.PI / 5, 0.6, 1.6);
    rimWarm.position.set(2.4, 2.1, -1.6);
    rimWarm.target.position.set(0, 1.15, 0);
    this.scene.add(rimWarm, rimWarm.target);

    const fill = new THREE.PointLight(0x9d8cff, 2.4, 7, 1.6);
    fill.position.set(-0.8, 1.1, 2.8);
    this.scene.add(fill);
  }

  private buildAtmosphere(): void {
    const count = 280;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [new THREE.Color(0x7cf7d4), new THREE.Color(0xa78bfa), new THREE.Color(0xffb38a), new THREE.Color(0xe6f7ff)];
    for (let i = 0; i < count; i += 1) {
      const radius = 2.6 + Math.random() * 4.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
      positions[i * 3 + 1] = 0.5 + Math.cos(phi) * radius * 0.65;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius - 1.8;
      const color = palette[Math.floor(Math.random() * palette.length)]!;
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
      size: 0.028,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    this.stars = new THREE.Points(geometry, material);
    this.scene.add(this.stars);

    // Orbital rings behind the avatar: subtle, readable depth cue.
    const rings = new THREE.Group();
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x7cf7d4,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.006, 8, 128), ringMaterial);
    ringA.position.set(0, 1.22, -0.7);
    ringA.rotation.set(1.23, 0.12, 0.18);
    rings.add(ringA);

    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.004, 8, 128),
      new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    ringB.position.set(0, 1.2, -0.95);
    ringB.rotation.set(1.08, -0.35, -0.35);
    rings.add(ringB);
    this.rings = rings;
    this.scene.add(rings);

    this.glowTexture = makeGlowTexture();
    const glowMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.glowSprite = new THREE.Sprite(glowMaterial);
    this.glowSprite.scale.set(3.5, 3.5, 1);
    this.glowSprite.position.set(0, 1.45, -2.4);
    this.scene.add(this.glowSprite);
  }

  private addContactShadow(box: THREE.Box3): void {
    this.shadowTexture = makeShadowTexture();
    const material = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.85
    });
    const width = Math.max(1.2, (box.max.x - box.min.x) * 1.45);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.8, width * 1.25), material);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, box.min.y + 0.006, 0.02);
    this.scene.add(shadow);

    // A thin luminous pedestal ring grounds the character on dark screens.
    const pedestal = new THREE.Mesh(
      new THREE.RingGeometry(width * 0.55, width * 0.57, 96),
      new THREE.MeshBasicMaterial({
        color: 0x7cf7d4,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    pedestal.rotation.x = -Math.PI / 2;
    pedestal.position.set(0, box.min.y + 0.012, 0.02);
    this.scene.add(pedestal);
  }

  private setupMixer(vrm: VRM, clips: Partial<Record<ClipName, MotionClipData>>): void {
    const root = vrm.humanoid.normalizedHumanBonesRoot ?? vrm.scene;
    const mixer = new THREE.AnimationMixer(root);
    this.mixer = mixer;

    for (const name of CLIP_NAMES) {
      const data = clips[name];
      if (!data) continue;
      const clip = clipToAnimationClip(vrm, name, data);
      if (clip.tracks.length === 0) continue;
      const action = mixer.clipAction(clip);
      action.enabled = true;
      action.setEffectiveWeight(1);
      if (name === 'idle_a' || name === 'idle_b' || name === 'listen_a' || name === 'listen_b' || name === 'talk_calm_1' || name === 'talk_animated_1') {
        action.loop = THREE.LoopRepeat;
      } else {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = true;
      }
      this.actions.set(name, action);
    }

    mixer.addEventListener('finished', (event) => {
      const finished = event.action as THREE.AnimationAction;
      if (this.activeOneShot && finished === this.activeOneShot) {
        this.activeOneShot = null;
        const loop = this.actions.get(this.currentLoop);
        loop?.reset().setEffectiveWeight(1).fadeIn(0.3).play();
      }
    });

    this.currentLoop = 'idle_a';
    const idle = this.actions.get('idle_a') ?? this.actions.get('idle_b');
    idle?.reset().play();
  }

  private playLoop(name: ClipName, fade = 0.4): void {
    const next = this.actions.get(name);
    if (!next) return;
    if (this.currentLoop === name && next.isRunning() && !this.activeOneShot) return;
    const previous = this.actions.get(this.currentLoop);
    this.currentLoop = name;
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
    next.setEffectiveWeight(1);
    next.timeScale = this.attenuatedMotion ? 0.72 : 1;
    next.fadeIn(fade).play();
    if (previous && previous !== next) previous.fadeOut(fade);
  }

  private playOneShot(name: ClipName): void {
    if (this.activeOneShot) {
      this.activeOneShot.fadeOut(0.15);
    }
    const action = this.actions.get(name);
    if (!action) return;
    const loop = this.actions.get(this.currentLoop);
    loop?.fadeOut(0.18);
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.setEffectiveWeight(1);
    action.timeScale = 1;
    action.fadeIn(0.16).play();
    this.activeOneShot = action;
  }

  private frameCamera(box: THREE.Box3): void {
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const height = Math.max(0.5, size.y);
    const aspect = this.frameWidth / Math.max(1, this.frameHeight);
    const portrait = aspect < 0.78;
    // Frame the upper body a touch tighter on phones, where vertical space is precious.
    const frameHeight = portrait ? height * 1.04 : height * 1.16;
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    let distance = frameHeight / (2 * tan);
    // Horizontal safety for narrow phones: keep the shoulders in frame.
    const widthNeeded = Math.max(0.72, size.x * 0.72);
    const horizontalFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * aspect);
    distance = Math.max(distance, widthNeeded / (2 * Math.tan(horizontalFov / 2)));
    distance = THREE.MathUtils.clamp(distance, 1.9, 4.4);

    const targetY = portrait ? center.y + height * 0.05 : center.y + height * 0.02;
    this.camera.position.set(0, targetY + height * 0.07, distance);
    this.camera.lookAt(0, targetY, 0);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private placeLookTarget(): void {
    this.lookTarget.position.set(0, 1.35, 2.4);
    if (this.vrm?.lookAt) {
      this.vrm.lookAt.target = this.lookTarget;
      this.vrm.lookAt.autoUpdate = true;
    }
  }

  private getDpr(): number {
    const raw = window.devicePixelRatio || 1;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const cap = coarse ? 1.65 : 2;
    return Math.min(cap, Math.max(1, raw));
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth ?? window.innerWidth);
    const height = Math.max(1, parent?.clientHeight ?? window.innerHeight);
    this.frameWidth = width;
    this.frameHeight = height;
    this.deviceDpr = this.getDpr();
    this.renderer.setPixelRatio(this.deviceDpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.vrm && !this.options.reducedMotion) {
      this.vrm.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.vrm.scene);
      this.frameCamera(box);
    }
  }

  private onPointerMove(event: PointerEvent): void {
    this.pointer.set(
      (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1,
      -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1)
    );
  }

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.raf && !this.disposed && this.vrm) {
      this.clock.getDelta();
      this.loop();
    }
  };

  private loop = (): void => {
    if (this.disposed || document.hidden) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    this.renderFrame(dt);
  };

  private renderFrame(dt: number): void {
    const vrm = this.vrm;
    if (!vrm) return;

    // Ambient orbital motion.
    if (this.stars && !this.options.reducedMotion) {
      this.stars.rotation.y = this.elapsed * 0.035;
      this.stars.position.y = Math.sin(this.elapsed * 0.22) * 0.04;
    }
    if (this.rings && !this.options.reducedMotion) {
      this.rings.rotation.z = Math.sin(this.elapsed * 0.16) * 0.12;
      this.rings.rotation.y = this.elapsed * 0.05;
    }
    if (this.glowSprite) {
      const pulse = 0.17 + 0.035 * Math.sin(this.elapsed * 1.1) + this.audioLevel * 0.07;
      (this.glowSprite.material as THREE.SpriteMaterial).opacity = pulse;
    }

    this.smoothPointer.lerp(this.pointer, 1 - Math.exp(-dt * 4.5));
    this.lookTarget.position.set(this.smoothPointer.x * 1.1, 1.34 + this.smoothPointer.y * 0.36, 2.4);

    this.mixer?.update(dt);

    this.updateFace(vrm, dt);
    this.updateLook(vrm, dt);
    vrm.update(dt);

    this.renderer.render(this.scene, this.camera);
  }

  private updateFace(vrm: VRM, dt: number): void {
    // Blink on a natural random rhythm; never while mid-blink.
    this.nextBlinkAt -= dt;
    let blink = 0;
    if (this.nextBlinkAt <= 0) {
      this.blinkUntil = 0.16;
      this.nextBlinkAt = 2.3 + Math.random() * 3.4;
    }
    if (this.blinkUntil > 0) {
      this.blinkUntil -= dt;
      const phase = 1 - Math.max(0, this.blinkUntil) / 0.16;
      blink = Math.sin(Math.min(1, phase) * Math.PI);
    }
    setExpr(vrm, 'blink', blink);

    // Gentle expression base by conversational state.
    const target = {
      happy: this.state === 'speaking' ? 0.2 : this.state === 'listening' ? 0.12 : 0.05,
      relaxed: this.state === 'thinking' ? 0.28 : this.state === 'listening' ? 0.22 : 0.16,
      sad: 0,
      angry: 0
    };
    const ease = 1 - Math.exp(-dt * 3.5);
    for (const key of Object.keys(target) as Array<keyof typeof target>) {
      this.expressionState[key] += (target[key] - this.expressionState[key]) * ease;
      setExpr(vrm, key, this.expressionState[key]);
    }

    // Energy-driven lip sync with vowel cycling for readable, natural mouth motion.
    const speaking = this.state === 'speaking';
    const targetLevel = speaking ? Math.min(1, this.audioLevel * 1.35) : 0;
    const levelEase = 1 - Math.exp(-dt * (speaking ? 16 : 8));
    this.smoothedLevel += (targetLevel - this.smoothedLevel) * levelEase;

    if (speaking && this.smoothedLevel > 0.035) {
      this.lipTimer -= dt;
      if (this.lipTimer <= 0) {
        this.lipTimer = 0.085 + Math.random() * 0.075;
        const options = VOWELS.filter((v) => v !== this.lipVowel);
        this.lipVowel = options[Math.floor(Math.random() * options.length)]!;
      }
    }

    for (const vowel of VOWELS) {
      const targetWeight =
        speaking && vowel === this.lipVowel
          ? Math.min(0.82, 0.16 + this.smoothedLevel * 0.8)
          : speaking
            ? Math.min(0.28, this.smoothedLevel * 0.22)
            : 0;
      this.lipWeights[vowel] += (targetWeight - this.lipWeights[vowel]) * (1 - Math.exp(-dt * 18));
      setExpr(vrm, vowel, this.lipWeights[vowel]);
    }
  }

  private updateLook(vrm: VRM, _dt: number): void {
    const head = vrm.humanoid.getNormalizedBoneNode('head' as never);
    const neck = vrm.humanoid.getNormalizedBoneNode('neck' as never);
    if (!head && !neck) return;
    if (this.options.reducedMotion) return;
    const yaw = this.smoothPointer.x * 0.16;
    const pitch = this.smoothPointer.y * 0.07;
    const roll = this.smoothPointer.x * -0.035 + Math.sin(this.elapsed * 0.55) * 0.016;
    const euler = new THREE.Euler(pitch, yaw, roll, 'YXZ');
    const quat = new THREE.Quaternion().setFromEuler(euler);
    if (head) head.quaternion.multiply(quat);
    if (neck) neck.quaternion.multiply(quat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * 0.35, yaw * 0.35, 0))));
  }
}
