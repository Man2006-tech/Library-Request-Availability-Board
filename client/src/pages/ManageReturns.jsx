import { useState } from 'react';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import { useToast } from '../context/ToastContext.jsx';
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
  const toast = useToast();
  const [returning, setReturning] = useState(null);

  const exportCsv = async () => {
    try {
      const res = await fetch('/api/librarian/reports/overdue.csv', {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      });
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'overdue-report.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('Overdue CSV downloaded.');
    } catch (err) {
      toast(err.message || 'Could not export CSV.');
    }
  };

  return (
    <>
      <PageHeader title="Loans & returns" subtitle="Returning a book serves the next student in its hold queue and freezes any overdue fine.">
        <button type="button" className="btn btn-secondary" onClick={exportCsv}>Export CSV</button>
      </PageHeader>
      <section className="panel">
        <DataState query={query}>{({ loans, unpaidLoans = [] }) => (
          <>
            {loans.length === 0
              ? <EmptyState title="No books are on loan" />
              : <DataTable caption="Active loans" head={['Book', 'Student', 'Issued', 'Due', 'Status', 'Fine', 'Action']} rows={loans.map((l) => [
                  l.id,
                  <><strong>{l.book.title}</strong><br /><span className="muted small">{l.book.code}</span></>,
                  <StudentLink student={l.student} />,
                  formatDate(l.borrowedAt),
                  formatDate(l.dueAt),
                  <StatusBadge status={l.overdue ? 'overdue' : 'approved'} label={relativeDue(l.dueAt)} />,
                  l.fineAmount > 0 ? <strong>{l.fineFormatted}</strong> : <span className="muted">-</span>,
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy === l.id} onClick={() => setReturning(l)}>Process return</button>
                ])} />}
            {unpaidLoans.length > 0 && (
              <div style={{ marginTop: '24px' }}>
                <h2>Unpaid fines (returned late)</h2>
                <DataTable caption="Unpaid fines" head={['Book', 'Student', 'Returned', 'Fine', 'Action']} rows={unpaidLoans.map((l) => [
                  l.id,
                  <><strong>{l.book.title}</strong><br /><span className="muted small">{l.book.code}</span></>,
                  <StudentLink student={l.student} />,
                  l.returnedAt ? formatDate(l.returnedAt) : '-',
                  <strong>{l.fineFormatted}</strong>,
                  <button
                    type="button"
                    className="btn btn-ok btn-sm"
                    disabled={busy === l.id}
                    onClick={() => run(l.id, () => api.patch(`/librarian/loans/${l.id}/fine-paid`), () => 'Fine marked paid.')}
                  >
                    Mark paid
                  </button>
                ])} />
              </div>
            )}
          </>
        )}</DataState>
      </section>
      {returning && <ConfirmDialog title="Process return?" confirmLabel="Return book"
        message={`Mark "${returning.book.title}" as returned by ${returning.student?.name}?${returning.fineAmount > 0 ? ` Overdue fine to record: ${returning.fineFormatted}.` : ''}`}
        onClose={() => setReturning(null)}
        onConfirm={() => run(returning.id, () => api.patch(`/librarian/loans/${returning.id}/return`),
          (d) => (d.queueServed ? 'Returned. The next student in the queue was notified.' : 'Returned to the shelf.'))} />}
    </>
  );
}