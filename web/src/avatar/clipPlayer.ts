import * as THREE from 'three';
import type { VRM } from '@pixiv/three-vrm';

/**
 * CC0 motion clips authored by the open-annie authors (see NOTICE.md).
 * Clips are stored in VRM 1.0 normalized-bone space: 30 fps quaternion
 * arrays per bone plus an optional hips offset from rest.
 */
export interface MotionClipData {
  fps: number;
  duration: number;
  loop?: boolean;
  frames?: number;
  space?: string;
  bones: Record<string, number[]>;
  hips_position?: number[];
}

export const CLIP_NAMES = [
  'idle_a',
  'idle_b',
  'listen_a',
  'listen_b',
  'wave',
  'think',
  'excited_bounce',
  'talk_calm_1',
  'talk_animated_1',
  'bow',
  'dance'
] as const;

export type ClipName = (typeof CLIP_NAMES)[number];

/**
 * Convert a clip in normalized-bone space into a THREE.AnimationClip bound
 * to this VRM's normalized humanoid nodes. VRM 0.x rigs face -Z, so their
 * quaternion x/z components and hips x/z offsets are flipped, exactly as
 * three-vrm's own animation utilities do.
 */
export function clipToAnimationClip(vrm: VRM, name: string, data: MotionClipData): THREE.AnimationClip {
  const humanoid = vrm.humanoid;
  const flip = vrm.meta?.metaVersion === '0' ? -1 : 1;
  const frames = data.frames ?? Math.round(data.duration * data.fps) + 1;
  const times = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) times[i] = i / data.fps;

  const tracks: THREE.KeyframeTrack[] = [];

  for (const [boneName, values] of Object.entries(data.bones)) {
    const node = humanoid.getNormalizedBoneNode(boneName as never);
    if (!node) continue;
    const availableFrames = Math.min(frames, Math.floor(values.length / 4));
    if (availableFrames <= 0) continue;
    const quats = new Float32Array(availableFrames * 4);
    for (let i = 0; i < availableFrames * 4; i += 4) {
      quats[i] = flip * (values[i] ?? 0);
      quats[i + 1] = values[i + 1] ?? 0;
      quats[i + 2] = flip * (values[i + 2] ?? 0);
      quats[i + 3] = values[i + 3] ?? 1;
    }
    const trackTimes = availableFrames === frames ? times : times.slice(0, availableFrames);
    tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, trackTimes, quats));
  }

  if (data.hips_position && data.hips_position.length >= frames * 3) {
    const hips = humanoid.getNormalizedBoneNode('hips' as never);
    if (hips) {
      const rest = hips.position.clone();
      const positions = new Float32Array(frames * 3);
      for (let i = 0; i < frames; i += 1) {
        const base = i * 3;
        positions[base] = rest.x + flip * (data.hips_position[base] ?? 0);
        positions[base + 1] = rest.y + (data.hips_position[base + 1] ?? 0);
        positions[base + 2] = rest.z + flip * (data.hips_position[base + 2] ?? 0);
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${hips.name}.position`, times, positions));
    }
  }

  const duration = data.loop ? frames / data.fps : Math.max(0.01, (frames - 1) / data.fps);
  return new THREE.AnimationClip(name, duration, tracks);
}
