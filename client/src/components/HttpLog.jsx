import { useSyncExternalStore } from 'react';
import { subscribeLog, readLog } from '../services/api.js';

export default function HttpLog() {
  const log = useSyncExternalStore(subscribeLog, readLog);
  if (!log.length) return <p className="muted small">No requests sent yet.</p>;
  return (
    <ol className="http-log">
      {log.map((e) => (
        <li key={e.key}>
          <span className="m">{e.method}</span><span className="p">{e.path}</span>
          <span className={e.status > 0 && e.status < 400 ? 's-ok' : 's-err'}>{e.status}</span><span className="t">{e.ms} ms</span>
        </li>
      ))}
    </ol>
  );
}
