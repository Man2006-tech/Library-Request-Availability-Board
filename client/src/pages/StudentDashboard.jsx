import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import DataState from '../components/DataState.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import LoanTable from '../components/LoanTable.jsx';
import NotificationPanel from '../components/NotificationPanel.jsx';
import Avatar from '../components/Avatar.jsx';
import { formatDate } from '../utils/format.js';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { alerts } = useOutletContext();
  const query = useFetch(() => api.get('/dashboard/student'), []);
  const { busy, run } = useAction(query.reload);

  return (
    <>
      <div className="welcome">
        <Avatar user={user} size={64} />
        <div>
          <h1>Welcome, {user.name.split(' ')[0]}</h1>
          <p>{[user.program, user.semester && `Semester ${user.semester}`, user.studentId].filter(Boolean).join(' · ')}</p>
        </div>
        <Link className="btn btn-gold" to="/catalogue">Find a book</Link>
      </div>

      <DataState query={query}>{(d) => (
        <>
          <dl className="stats">
            <StatCard label="Books requested" value={d.stats.totalRequested} />
            <StatCard label="Borrowed now" value={d.stats.borrowed} tone="available" />
            <StatCard label="Pending requests" value={d.stats.pending} tone="pending" />
            <StatCard label="Due soon / overdue" value={d.stats.dueSoon} tone="borrowed" />
            <StatCard label="Hold queues" value={d.stats.queued} tone="reserved" />
          </dl>
          <div className="with-rail">
            <div className="stack">
              <section className="panel">
                <div className="panel-head"><h2>Borrowed books</h2><Link to="/borrowed">View all</Link></div>
                <LoanTable loans={d.loans} busy={busy} run={run} />
              </section>
              <section className="panel">
                <div className="panel-head"><h2>Recent activity</h2><Link to="/history">History</Link></div>
                {d.activity.length === 0 ? <p className="empty-inline">No activity yet.</p> : (
                  <ul className="simple-list">{d.activity.map((r) => (
                    <li key={r.id}><span><strong>{r.book.title}</strong><br /><small className="muted">{r.code} · {formatDate(r.createdAt)}</small></span><StatusBadge status={r.status} /></li>
                  ))}</ul>
                )}
              </section>
            </div>
            <aside className="stack" aria-label="Summary">
              <section className="panel">
                <h2>My profile</h2>
                <p><strong>{d.completion.percent}% complete</strong></p>
                <progress max="100" value={d.completion.percent} />
                <p><Link to="/profile">Update profile</Link></p>
              </section>
              <section className="panel">
                <h2>Notifications</h2>
                <NotificationPanel items={d.notifications} onChange={async () => { await query.reload(); await alerts.reload(); }} />
              </section>
              <section className="panel">
                <h2>Hold queue positions</h2>
                {d.queues.length === 0 ? <p className="empty-inline">You are not waiting for any book.</p> : (
                  <ul className="simple-list">{d.queues.map((q) => <li key={q.id}><span>{q.book.title}</span><strong>#{q.position}</strong></li>)}</ul>
                )}
              </section>
            </aside>
          </div>
        </>
      )}</DataState>
    </>
  );
}
