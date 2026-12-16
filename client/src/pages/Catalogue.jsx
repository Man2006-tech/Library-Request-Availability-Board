import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import PageHeader from '../components/PageHeader.jsx';
import FilterPanel from '../components/FilterPanel.jsx';
import BookCard from '../components/BookCard.jsx';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Pagination from '../components/Pagination.jsx';

const PREF_KEY = 'lrab.prefs.v1'; // non-sensitive preference only: last category and availability
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } };

export default function Catalogue() {
  const [params, setParams] = useSearchParams();
  const [prefs] = useState(loadPrefs);
  const filters = {
    q: params.get('q') || '',
    category: params.get('category') ?? prefs.category ?? '',
    status: params.get('status') ?? prefs.status ?? '',
    sort: params.get('sort') || 'title',
    page: Number(params.get('page')) || 1
  };
  const [debounced, setDebounced] = useState(filters.q);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(filters.q), 300);
    return () => clearTimeout(timer);
  }, [filters.q]);

  const meta = useFetch(() => api.get('/meta'), []);
  const query = useFetch(() => api.get('/books', { ...filters, q: debounced }),
    [debounced, filters.category, filters.status, filters.sort, filters.page]);
  const { busy, run } = useAction(query.reload);

  const change = (patch) => {
    const next = { ...filters, page: 1, ...patch };
    try { localStorage.setItem(PREF_KEY, JSON.stringify({ category: next.category, status: next.status })); } catch { /* ignore */ }
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="Book catalogue" subtitle="Search, filter and check availability." />
      <FilterPanel filters={filters} categories={meta.data?.categories || []} onChange={change}
        onClear={() => change({ q: '', category: '', status: '', sort: 'title' })} />
      <DataState query={query}>{({ books, total, page, pages }) => (
        <>
          <p className="results-status" role="status">{query.loading ? 'Searching…' : `${total} book${total === 1 ? '' : 's'} found`}</p>
          {books.length === 0
            ? <EmptyState title="No books match your search"><p>Try fewer words or clear the filters.</p></EmptyState>
            : <ul className="book-grid" aria-busy={query.loading}>{books.map((b) => <BookCard key={b.id} book={b} busy={busy} run={run} />)}</ul>}
          <Pagination page={page} pages={pages} onPage={(p) => change({ page: p })} />
        </>
      )}</DataState>
    </>
  );
}
