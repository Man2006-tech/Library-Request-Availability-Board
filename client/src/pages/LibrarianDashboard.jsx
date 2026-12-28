import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useToast } from '../context/ToastContext.jsx';
import DataState from '../components/DataState.jsx';
import DataTable from '../components/DataTable.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import LibrarianPolicyPanel from '../components/LibrarianPolicyPanel.jsx';
import { formatDate } from '../utils/format.js';

async function downloadOverdueCsv() {
  const res = await fetch('/api/librarian/reports/overdue.csv', {
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'XMLHttpRequest' }
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new Error(errBody?.error?.message || 'Failed to export overdue report.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'overdue-report.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function LibrarianDashboard() {
  const toast = useToast();
  const [auditFilter, setAuditFilter] = useState('ALL');
  const query = useFetch(() => api.get('/dashboard/librarian'), []);
  const loansQuery = useFetch(() => api.get('/librarian/loans'), []);
  const auditQuery = useFetch(() => api.get('/librarian/audit-logs', { action: auditFilter }), [auditFilter]);

  const handleSavePolicy = async (nextPolicy) => {
    await api.patch('/librarian/policy', nextPolicy);
    toast('Loan policy updated.');
    query.reload();
    loansQuery.reload();
  };

  const handleOverrideRenew = async ({ loanId, reason }) => {
    await api.patch(`/librarian/loans/${loanId}/override-renew`, { reason });
    toast('Override renewal applied and audited.');
    query.reload();
    loansQuery.reload();
    auditQuery.reload();
  };

  const handleExportCsv = async () => {
    await downloadOverdueCsv();
    toast('Overdue CSV downloaded.');
  };

  const loanOptions = (loansQuery.data?.loans || []).map((l) => ({
    id: l.id,
    bookTitle: l.book.title,
    studentName: l.student?.name || 'Student',
    dueDate: formatDate(l.dueAt)
  }));

  return (
    <>
      <div className="welcome">
        <div><h1>Librarian dashboard</h1><p>Requests, loans, queues and catalogue at a glance.</p></div>
        <Link className="btn btn-gold" to="/librarian/requests">Process requests</Link>
      </div>
      <DataState query={query}>{({ stats, activity, policy, unpaidFinesTotal }) => (
        <>
          <dl className="stats">
            <StatCard label="Titles" value={stats.total} />
            <StatCard label="Pending requests" value={stats.pending} tone="pending" />
            <StatCard label="Active loans" value={stats.activeLoans} tone="available" />
            <StatCard label="Overdue" value={stats.overdue} tone="borrowed" />
            <StatCard label="Students waiting" value={stats.waiting} tone="reserved" />
            <StatCard label="Unpaid fines (PKR)" value={unpaidFinesTotal || 0} tone="borrowed" />
          </dl>
          <div className="with-rail">
            <section className="panel">
              <h2>Recent activity</h2>
              <ul className="simple-list">{activity.map((r) => (
                <li key={r.id}>
                  <span>
                    <strong>{r.book.title}</strong>
                    <br />
                    <small className="muted">{r.code} · {r.student?.name} · {formatDate(r.createdAt)}</small>
                  </span>
                  <StatusBadge status={r.status} />
                </li>
              ))}</ul>
            </section>
            <aside className="stack">
              <section className="panel">
                <h2>Availability</h2>
                <div className="avail-bar" role="img" aria-label={`${stats.available} available, ${stats.borrowed} borrowed, ${stats.reserved} reserved`}>
                  {['available', 'borrowed', 'reserved'].map((k) => <span key={k} className={`seg seg-${k}`} style={{ width: `${stats.total ? (stats[k] / stats.total) * 100 : 0}%` }} />)}
                </div>
                <ul className="legend">{['available', 'borrowed', 'reserved'].map((k) => <li key={k}><i className={`dot dot-${k}`} />{k} ({stats[k]})</li>)}</ul>
              </section>
              <section className="panel">
                <h2>Quick actions</h2>
                <ul className="simple-list">
                  <li><Link to="/librarian/books">Add or edit books</Link></li>
                  <li><Link to="/librarian/returns">Process a return &amp; fines</Link></li>
                  <li><Link to="/librarian/queues">Manage hold queues</Link></li>
                </ul>
              </section>
            </aside>
          </div>

          <div style={{ marginTop: '24px' }}>
            <LibrarianPolicyPanel
              key={JSON.stringify(policy || {})}
              initialPolicy={policy}
              activeLoans={loanOptions}
              onSavePolicy={handleSavePolicy}
              onOverrideRenew={handleOverrideRenew}
              onExportCsv={handleExportCsv}
            />
          </div>

          <section className="panel" style={{ marginTop: '24px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <h2 style={{ margin: 0 }}>Audit log</h2>
              <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                Action
                <select value={auditFilter} onChange={(e) => setAuditFilter(e.target.value)}>
                  <option value="ALL">All actions</option>
                  {(auditQuery.data?.actions || []).map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </label>
            </div>
            <DataState query={auditQuery}>{({ logs }) => (logs.length === 0
              ? <EmptyState title="No audit events yet" />
              : <DataTable caption="Librarian audit log" head={['When', 'Action', 'Target', 'Details']}
                  rows={logs.map((entry) => [
                    entry.id,
                    formatDate(entry.createdAt),
                    entry.action,
                    `${entry.targetType}: ${entry.targetId}`,
                    entry.details || '-'
                  ])} />
            )}</DataState>
          </section>
        </>
      )}</DataState>
    </>
  );
}