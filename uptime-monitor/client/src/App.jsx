import { useEffect, useState, useCallback } from 'react';
import './App.css';

async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = json.error || {};
    const detail = e.details?.map((d) => `${d.path}: ${d.message}`).join('; ');
    throw new Error(detail || e.message || `Request failed (${res.status})`);
  }
  return json.data;
}

// Polls an endpoint; the interval is cleaned up on unmount.
function usePoll(path, ms = 5000) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    try {
      setState({ data: await api(path), error: null, loading: false });
    } catch (e) {
      setState((s) => ({ ...s, error: e.message, loading: false }));
    }
  }, [path]);
  useEffect(() => {
    load();
    const t = setInterval(load, ms);
    return () => clearInterval(t);
  }, [load, ms]);
  return { ...state, reload: load };
}

const fmt = (d) => (d ? new Date(d).toLocaleString() : '-');

function Panel({ title, state, empty, children }) {
  return (
    <section>
      <h2>{title}</h2>
      {state.loading && <p className="muted">Loading...</p>}
      {state.error && <p className="error">Error: {state.error}</p>}
      {!state.loading && !state.error && state.data?.length === 0 && <p className="muted">{empty}</p>}
      {state.data?.length > 0 && children}
    </section>
  );
}

function AddService({ onAdded }) {
  const [form, setForm] = useState({ name: '', url: '', intervalSec: 30, failureThreshold: 3 });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/services', 'POST', {
        name: form.name,
        url: form.url,
        intervalSec: Number(form.intervalSec),
        failureThreshold: Number(form.failureThreshold),
      });
      setForm({ ...form, name: '', url: '' });
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="row">
      <input placeholder="Name" value={form.name} onChange={set('name')} required />
      <input placeholder="https://example.org" value={form.url} onChange={set('url')} required />
      <input type="number" min="5" title="Interval (s)" value={form.intervalSec} onChange={set('intervalSec')} />
      <input type="number" min="1" title="Failure threshold" value={form.failureThreshold} onChange={set('failureThreshold')} />
      <button disabled={busy}>{busy ? 'Adding...' : 'Add service'}</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}

export default function App() {
  const [filter, setFilter] = useState('');
  const [actionError, setActionError] = useState(null);
  const services = usePoll('/services');
  const incidents = usePoll('/incidents' + (filter ? `?status=${filter}` : ''));

  async function act(fn) {
    setActionError(null);
    try {
      await fn();
      services.reload();
      incidents.reload();
    } catch (e) {
      setActionError(e.message);
    }
  }

  return (
    <main>
      <h1>Uptime Monitor</h1>
      {actionError && <p className="error">{actionError}</p>}

      <section>
        <h2>Demo</h2>
        <button onClick={() => act(() => api('/demo/flaky/toggle', 'POST'))}>Break / Fix demo service</button>
        <span className="muted"> Toggles the flaky endpoint between 200 and 500.</span>
      </section>

      <section>
        <h2>Add service</h2>
        <AddService onAdded={services.reload} />
      </section>

      <Panel title="Services" state={services} empty="No services yet. Add one above.">
        <div className="grid">
          {services.data?.map((s) => (
            <div key={s._id} className={`card ${s.lastStatus || 'unknown'}`}>
              <strong>{s.name}</strong>
              <span className={`badge ${s.lastStatus || 'unknown'}`}>{s.lastStatus || 'unknown'}</span>
              <div className="muted small">{s.url}</div>
              <div className="small">Every {s.intervalSec}s, threshold {s.failureThreshold}</div>
              <div className="small">Last check: {fmt(s.lastCheckedAt)}</div>
              <button className="link" onClick={() => act(() => api(`/services/${s._id}`, 'DELETE'))}>Delete</button>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Incidents" state={incidents} empty="No incidents. Everything is healthy.">
        <table>
          <thead>
            <tr><th>Service</th><th>Status</th><th>Opened</th><th>Resolved</th><th></th></tr>
          </thead>
          <tbody>
            {incidents.data?.map((i) => (
              <tr key={i._id}>
                <td>{i.service?.name || '-'}</td>
                <td><span className={`badge ${i.status}`}>{i.status}</span></td>
                <td>{fmt(i.openedAt)}</td>
                <td>{fmt(i.resolvedAt)}</td>
                <td>
                  {i.status === 'open' && (
                    <button onClick={() => act(() => api(`/incidents/${i._id}/acknowledge`, 'POST'))}>Acknowledge</button>
                  )}{' '}
                  {i.status !== 'resolved' && (
                    <button onClick={() => act(() => api(`/incidents/${i._id}/resolve`, 'POST'))}>Resolve</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <label className="small">
        Filter incidents:{' '}
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">all</option>
          <option value="open">open</option>
          <option value="acknowledged">acknowledged</option>
          <option value="resolved">resolved</option>
        </select>
      </label>
    </main>
  );
}