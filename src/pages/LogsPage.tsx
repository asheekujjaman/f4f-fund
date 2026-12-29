import { History } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fmtDateTime } from '../lib/format';

export function LogsPage() {
  const { logs } = useApp();

  return (
    <div className="stack">
      <div className="topbar">
        <div>
          <h1>System Activity & Audit Log</h1>
          <p>Every entry, update, deletion, Excel import, and role assignment is recorded automatically</p>
        </div>
      </div>

      <div className="card">
        {logs.length === 0 ? (
          <div className="empty">
            <History size={32} />
            <div>No audit logs yet.</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>By</th>
                  <th>Action</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="muted small">{fmtDateTime(l.at)}</td>
                    <td style={{ fontWeight: 700 }}>{l.by}</td>
                    <td>
                      <span
                        className={`badge ${
                          l.action === 'create'
                            ? 'in'
                            : l.action === 'delete'
                              ? 'out'
                              : l.action === 'import'
                                ? 'primary'
                                : 'warn'
                        }`}
                      >
                        {l.action}
                      </span>
                    </td>
                    <td className="wrap-text bn">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
