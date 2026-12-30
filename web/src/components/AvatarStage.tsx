import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { VrmAvatarEngine, type AvatarState } from '../avatar/VrmAvatarEngine';

export interface AvatarStageHandle {
  wave: () => void;
  gesture: (name: 'wave' | 'excited_bounce' | 'think' | 'bow' | 'dance') => void;
}

interface AvatarStageProps {
  state: AvatarState;
  audioLevel: number;
  avatarUrl?: string;
  reducedMotion?: boolean;
  onReady?: () => void;
  onError?: (message: string) => void;
}

export const AvatarStage = forwardRef<AvatarStageHandle, AvatarStageProps>(function AvatarStage(
  { state, audioLevel, avatarUrl = '/avatars/vivi/model.vrm', reducedMotion = false, onReady, onError },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<VrmAvatarEngine | null>(null);
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new VrmAvatarEngine(canvas, {
      avatarUrl,
      clipBaseUrl: '/clips/duckbot-cc0',
      reducedMotion,
      onReady: () => callbacks.current.onReady?.(),
      onError: (message) => callbacks.current.onError?.(message)
    });
    engineRef.current = engine;
    void engine.init();
    return () => {
      engineRef.current = null;
      engine.dispose();
      delete (window as unknown as Record<string, unknown>).__junoOmniAvatarReady;
    };
  }, [reducedMotion, avatarUrl]);

  useEffect(() => {
    engineRef.current?.setState(state);
  }, [state]);

  useEffect(() => {
    engineRef.current?.setAudioLevel(audioLevel);
  }, [audioLevel]);

  useImperativeHandle(
    ref,
    () => ({
      wave: () => engineRef.current?.triggerWave(),
      gesture: (name) => engineRef.current?.triggerGesture(name)
    }),
    []
  );

  return <canvas ref={canvasRef} className="avatar-canvas" aria-label="Juno Omni animated 3D avatar" />;
});
