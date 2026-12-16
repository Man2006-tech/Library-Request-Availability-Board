import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import DataState from '../components/DataState.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDate } from '../utils/format.js';

export default function LibrarianDashboard() {
  const query = useFetch(() => api.get('/dashboard/librarian'), []);
  return (
    <>
      <div className="welcome">
        <div><h1>Librarian dashboard</h1><p>Requests, loans, queues and catalogue at a glance.</p></div>
        <Link className="btn btn-gold" to="/librarian/requests">Process requests</Link>
      </div>
      <DataState query={query}>{({ stats, activity }) => (
        <>
          <dl className="stats">
            <StatCard label="Titles" value={stats.total} />
            <StatCard label="Pending requests" value={stats.pending} tone="pending" />
            <StatCard label="Active loans" value={stats.activeLoans} tone="available" />
            <StatCard label="Overdue" value={stats.overdue} tone="borrowed" />
            <StatCard label="Students waiting" value={stats.waiting} tone="reserved" />
            <StatCard label="Students" value={stats.students} />
          </dl>
          <div className="with-rail">
            <section className="panel">
              <h2>Recent activity</h2>
              <ul className="simple-list">{activity.map((r) => (
                <li key={r.id}><span><strong>{r.book.title}</strong><br /><small className="muted">{r.code} · {r.student?.name} · {formatDate(r.createdAt)}</small></span><StatusBadge status={r.status} /></li>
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
                  <li><Link to="/librarian/returns">Process a return</Link></li>
                  <li><Link to="/librarian/queues">Manage hold queues</Link></li>
                </ul>
              </section>
            </aside>
          </div>
        </>
      )}</DataState>
    </>
  );
}
