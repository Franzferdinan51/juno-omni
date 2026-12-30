import { useEffect, useRef, useState } from 'react';
import { AvatarStage, type AvatarStageHandle } from './components/AvatarStage';
import { JunoStage } from './components/JunoStage';
import type { AvatarState } from './avatar/VrmAvatarEngine';
import { fetchAvatars, DEFAULT_AVATAR_ID, type AvatarOption } from './lib/avatars';

type GestureName = 'wave' | 'excited_bounce' | 'think' | 'bow' | 'dance';

const STATES: { id: AvatarState; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'listening', label: 'Listening' },
  { id: 'thinking', label: 'Thinking' },
  { id: 'speaking', label: 'Speaking' }
];

const GESTURES: { id: GestureName; label: string }[] = [
  { id: 'wave', label: 'Wave' },
  { id: 'bow', label: 'Bow' },
  { id: 'think', label: 'Think' },
  { id: 'excited_bounce', label: 'Bounce' },
  { id: 'dance', label: 'Dance' }
];

export default function App() {
  const [avatars, setAvatars] = useState<AvatarOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_AVATAR_ID);
  const [state, setState] = useState<AvatarState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [status, setStatus] = useState('loading avatar…');
  const [error, setError] = useState<string | null>(null);
  const stageRef = useRef<AvatarStageHandle | null>(null);
  const wavedRef = useRef(false);

  useEffect(() => {
    void fetchAvatars().then(setAvatars);
  }, []);

  // Simulated voice energy while "speaking" so the lip-sync layer has
  // something to chew on in this test stage (no omni backend wired yet).
  useEffect(() => {
    if (state !== 'speaking') {
      setAudioLevel(0);
      return;
    }
    let level = 0.4;
    const timer = window.setInterval(() => {
      level = Math.max(0.08, Math.min(1, level + (Math.random() - 0.5) * 0.55));
      setAudioLevel(level);
    }, 90);
    return () => window.clearInterval(timer);
  }, [state]);

  const selected = avatars.find((a) => a.id === selectedId) ?? avatars[0];
  const isGlb = selected?.format === 'glb';
  const avatarUrl = selected ? `/avatars/${selected.id}/${selected.file}` : undefined;

  return (
    <div className="app">
      <header>
        <h1>Juno Omni — avatar test stage</h1>
        <div className="sub">
          VRM models + duckbot-cc0 motion clips, copied from DuckBot-Omni-Test, plus Juno's own
          character model. Voice/omni wiring comes later.
        </div>
      </header>

      <div className="stage">
        {avatarUrl && isGlb && (
          <JunoStage
            key={avatarUrl}
            modelUrl={avatarUrl}
            onReady={() => {
              setStatus(`ready — ${selected?.name ?? selectedId} on stage`);
              setError(null);
            }}
            onError={(message) => {
              setError(message);
              setStatus('avatar failed to load');
            }}
          />
        )}
        {avatarUrl && !isGlb && (
          <AvatarStage
            key={avatarUrl}
            ref={stageRef}
            state={state}
            audioLevel={audioLevel}
            avatarUrl={avatarUrl}
            onReady={() => {
              setStatus(`ready — ${selected?.name ?? selectedId} on stage`);
              setError(null);
              if (!wavedRef.current) {
                wavedRef.current = true;
                stageRef.current?.wave();
              }
            }}
            onError={(message) => {
              setError(message);
              setStatus('avatar failed to load');
            }}
          />
        )}
      </div>

      <div className="controls">
        <div className="row">
          <span className="label">Model</span>
          {avatars.map((a) => (
            <button
              key={a.id}
              className={a.id === selected?.id ? 'active' : ''}
              onClick={() => {
                setSelectedId(a.id);
                wavedRef.current = false;
                setStatus(`loading ${a.name}…`);
              }}
            >
              {a.thumb && <img src={`/avatars/${a.id}/${a.thumb}`} alt="" />}
              {a.name}
            </button>
          ))}
        </div>
        {isGlb ? (
          <div className="row">
            <span className="label">Motion</span>
            <span className="status">
              Juno's own mesh is a static sculpt for now — procedural idle only. The bone clips
              need the rigged VRM Juno from the art track.
            </span>
          </div>
        ) : (
          <>
            <div className="row">
              <span className="label">State</span>
              {STATES.map((s) => (
                <button
                  key={s.id}
                  className={state === s.id ? 'active' : ''}
                  onClick={() => setState(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="row">
              <span className="label">Gestures</span>
              {GESTURES.map((g) => (
                <button key={g.id} onClick={() => stageRef.current?.gesture(g.id)}>
                  {g.label}
                </button>
              ))}
            </div>
          </>
        )}
        <div className={error ? 'status error' : 'status'}>{error ?? status}</div>
      </div>
    </div>
  );
}
