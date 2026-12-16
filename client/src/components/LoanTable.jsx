import { Link } from 'react-router-dom';
import DataTable from './DataTable.jsx';
import StatusBadge from './StatusBadge.jsx';
import EmptyState from './EmptyState.jsx';
import { api } from '../services/api.js';
import { formatDate, relativeDue } from '../utils/format.js';

/** A student's active loans with renew / return. */
export default function LoanTable({ loans, busy, run }) {
  if (!loans.length) {
    return <EmptyState title="No borrowed books"><Link className="btn btn-primary" to="/catalogue">Browse the catalogue</Link></EmptyState>;
  }
  return (
    <DataTable caption="Borrowed books" head={['Book', 'Issued', 'Due date', 'Status', 'Renewals', 'Actions']}
      rows={loans.map((loan) => [
        loan.id,
        <><Link to={`/books/${loan.book.id}`}><strong>{loan.book.title}</strong></Link><br /><span className="muted small">{loan.book.code} · {loan.book.author}</span></>,
        formatDate(loan.borrowedAt),
        formatDate(loan.dueAt),
        <StatusBadge status={loan.overdue ? 'overdue' : 'approved'} label={relativeDue(loan.dueAt)} />,
        `${loan.renewals} / 2`,
        <div className="actions">
          {loan.renewBlockReason
            ? <span className="muted small">{loan.renewBlockReason}</span>
            : <button type="button" className="btn btn-secondary btn-sm" disabled={busy === loan.id}
                onClick={() => run(loan.id, () => api.post(`/loans/${loan.id}/renew`), (r) => `Renewed. Now due ${formatDate(r.loan.dueAt)}.`)}>Renew +7 days</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy === loan.id}
            onClick={() => run(loan.id, () => api.post(`/loans/${loan.id}/return`), `"${loan.book.title}" returned.`)}>Return</button>
        </div>
      ])} />
  );
}
