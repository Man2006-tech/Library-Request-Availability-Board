import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import DataState from '../components/DataState.jsx';
import StatCard from '../components/StatCard.jsx';
import HttpLog from '../components/HttpLog.jsx';

const STEPS = [
  ['Search', 'Find books by title, author, category or ID and filter by availability.'],
  ['Request or queue', 'Request a free copy, or join a first-in, first-out hold queue.'],
  ['Librarian decides', 'A librarian approves or rejects each request. Approved books get a due date.'],
  ['Renew or return', 'Renew eligible loans. A returned book goes to the next student, who is notified.']
];

export default function Home() {
  const { user } = useAuth();
  const stats = useFetch(() => api.get('/stats'), []);
  return (
    <>
      <div className="hero">
        <div className="container hero-inner">
          <div>
            <p className="eyebrow">University Library Portal</p>
            <h1>Is the book you need available? Find out before you walk over.</h1>
            <p className="lead">Search the catalogue, see when a book is due back, join the hold queue and renew your loans in one place.</p>
            <div className="hero-actions">
              <Link className="btn btn-gold" to="/catalogue">Browse books</Link>
              <Link className="btn btn-outline-light" to={user ? homeFor(user) : '/register'}>{user ? 'Open my portal' : 'Create student account'}</Link>
            </div>
          </div>
          <aside className="hero-card" aria-label="Who this is for">
            <h2>Who uses this?</h2>
            <ul>
              <li><strong>Students</strong> who want to know whether a book is free, when it returns and how many are waiting.</li>
              <li><strong>Librarians</strong> who approve requests, process returns and keep the catalogue up to date.</li>
            </ul>
          </aside>
        </div>
      </div>
      <div className="container">
        <section className="panel">
          <h2>Library at a glance</h2>
          <DataState query={stats}>{(s) => (
            <dl className="stats">
              <StatCard label="Total titles" value={s.total} />
              <StatCard label="Available" value={s.available} tone="available" />
              <StatCard label="Borrowed" value={s.borrowed} tone="borrowed" />
              <StatCard label="Reserved" value={s.reserved} tone="reserved" />
            </dl>
          )}</DataState>
        </section>
        <section className="panel">
          <h2>How it works</h2>
          <ol className="steps">{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
        </section>
        <section className="panel">
          <h2>Live request log</h2>
          <p className="muted small">React calls the Express REST API with <code>fetch()</code>; Express reads MongoDB. Newest first.</p>
          <HttpLog />
        </section>
      </div>
    </>
  );
}
