'use client';
import { useState } from 'react';
import { serverUrl } from '../../lib/client';

type Overview = {
  draining: boolean;
  healthy: boolean;
  metrics: Record<string, number>;
  rooms: { code: string; phase: string; players: number; connected: number }[];
};

export default function Admin() {
  const [token, setToken] = useState(''),
    [data, setData] = useState<Overview | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);

  async function request(path = '/api/admin', body?: unknown) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${serverUrl()}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) throw new Error(`Request rejected (${response.status})`);
      if (!body) setData(await response.json());
      else await request();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="max-w-[900px] mx-auto my-10 p-5" dir="ltr">
      <span className="section-kicker block font-mono text-[10px] font-semibold tracking-widest text-muted">
        CHAOS ROOM / OPERATIONS
      </span>
      <h1 className="text-[32px] font-extrabold mt-2 mb-3">
        Server control<span className="text-lime">.</span>
      </h1>
      <p className="text-[13px] text-muted mb-5">
        The admin token stays in memory for this tab. It is never stored on this device.
      </p>
      <form
        className="flex flex-col sm:flex-row gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void request();
        }}
      >
        <input
          type="password"
          autoComplete="off"
          aria-label="Admin token"
          placeholder="Admin token"
          className="flex-1 rounded-xl border border-white/15 bg-[#0e1118] px-3.5 py-3 text-sm text-ink placeholder:text-[#6e7688]"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          required
        />
        <button disabled={busy} className="btn btn-primary">
          Connect
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-xs text-orange">
          {error}
        </p>
      )}
      {data && (
        <>
          <p className="mt-6 text-sm">
            Database: <strong className="text-lime">{data.healthy ? 'healthy' : 'unavailable'}</strong> · New matches:{' '}
            <strong>{data.draining ? 'paused' : 'enabled'}</strong>
          </p>
          <div className="flex flex-wrap gap-2.5 my-4">
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void request('/api/admin/drain', { enabled: !data.draining })}
            >
              {data.draining ? 'Resume new matches' : 'Pause new matches'}
            </button>
            <button className="btn btn-secondary" onClick={() => void request()}>
              Refresh
            </button>
          </div>
          <pre className="glass-panel rounded-xl p-4 text-xs leading-relaxed whitespace-pre-wrap font-mono">
            {Object.entries(data.metrics)
              .map(([name, value]) => `${name}: ${value}`)
              .join('\n')}
          </pre>
          <div className="overflow-x-auto mt-5">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-white/5">
                  <th className="p-3.5 text-start border border-white/10">Room</th>
                  <th className="p-3.5 text-start border border-white/10">Phase</th>
                  <th className="p-3.5 text-start border border-white/10">Connected</th>
                  <th className="p-3.5 text-start border border-white/10">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.rooms.map((room) => (
                  <tr key={room.code}>
                    <td className="p-3.5 border border-white/10 font-mono">{room.code}</td>
                    <td className="p-3.5 border border-white/10">{room.phase}</td>
                    <td className="p-3.5 border border-white/10 font-mono">
                      {room.connected}/{room.players}
                    </td>
                    <td className="p-3.5 border border-white/10">
                      <button
                        className="btn btn-secondary px-3 py-1.5 text-xs min-h-[34px]"
                        disabled={room.phase === 'cancelled'}
                        onClick={() => {
                          if (window.confirm(`Stop room ${room.code}?`))
                            void request('/api/admin/close', { code: room.code });
                        }}
                      >
                        Stop match
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
