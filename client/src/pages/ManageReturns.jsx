import { useState } from 'react';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import DataTable from '../components/DataTable.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import StudentLink from '../components/StudentLink.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { formatDate, relativeDue } from '../utils/format.js';

export default function ManageReturns() {
  const query = useFetch(() => api.get('/librarian/loans'), []);
  const { busy, run } = useAction(query.reload);
  const [returning, setReturning] = useState(null);
  return (
    <>
      <PageHeader title="Loans & returns" subtitle="Returning a book serves the next student in its hold queue." />
      <section className="panel">
        <DataState query={query}>{({ loans }) => (loans.length === 0
          ? <EmptyState title="No books are on loan" />
          : <DataTable caption="Active loans" head={['Book', 'Student', 'Issued', 'Due', 'Status', 'Action']} rows={loans.map((l) => [
              l.id, <><strong>{l.book.title}</strong><br /><span className="muted small">{l.book.code}</span></>,
              <StudentLink student={l.student} />, formatDate(l.borrowedAt), formatDate(l.dueAt),
              <StatusBadge status={l.overdue ? 'overdue' : 'approved'} label={relativeDue(l.dueAt)} />,
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy === l.id} onClick={() => setReturning(l)}>Process return</button>
            ])} />
        )}</DataState>
      </section>
      {returning && <ConfirmDialog title="Process return?" confirmLabel="Return book"
        message={`Mark "${returning.book.title}" as returned by ${returning.student?.name}?`} onClose={() => setReturning(null)}
        onConfirm={() => run(returning.id, () => api.patch(`/librarian/loans/${returning.id}/return`),
          (d) => (d.queueServed ? 'Returned. The next student in the queue was notified.' : 'Returned to the shelf.'))} />}
    </>
  );
}
