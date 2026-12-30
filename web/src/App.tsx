import { useState } from 'react';
import { JunoStage } from './components/JunoStage';

export default function App() {
  const [status, setStatus] = useState('summoning Juno…');
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="app">
      <header>
        <h1>Juno Omni</h1>
        <div className="sub">
          Juno's own real-time 3D home — one character, hers. The MiniCPM-o 5.5 voice
          wiring lands on this stage next.
        </div>
      </header>

      <div className="stage">
        <JunoStage
          modelUrl="/avatars/juno/juno.glb"
          onReady={() => {
            setStatus('ready — Juno on stage');
            setError(null);
          }}
          onError={(message) => {
            setError(message);
            setStatus('Juno failed to load');
          }}
        />
      </div>

      <div className="controls">
        <div className={error ? 'status error' : 'status'}>{error ?? status}</div>
      </div>
    </div>
  );
}
