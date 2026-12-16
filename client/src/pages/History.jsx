import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import DataTable from '../components/DataTable.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { formatDate } from '../utils/format.js';

export default function History() {
  const query = useFetch(() => api.get('/loans/my'), []);
  return (
    <>
      <PageHeader title="Borrowing history" subtitle="Books you have returned." />
      <section className="panel">
        <DataState query={query}>{({ loans }) => {
          const done = loans.filter((l) => !l.active);
          if (!done.length) return <EmptyState title="Nothing here yet"><p>Returned books will appear here.</p></EmptyState>;
          return <DataTable caption="Borrowing history" head={['Book', 'Issued', 'Due', 'Returned', 'Renewals']} rows={done.map((l) => [
            l.id, l.book.title, formatDate(l.borrowedAt), formatDate(l.dueAt), formatDate(l.returnedAt), l.renewals
          ])} />;
        }}</DataState>
      </section>
    </>
  );
}
