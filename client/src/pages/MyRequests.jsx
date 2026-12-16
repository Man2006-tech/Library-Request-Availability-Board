import { useState } from 'react';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import DataTable from '../components/DataTable.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { formatDate } from '../utils/format.js';

export default function MyRequests() {
  const query = useFetch(async () => ({
    ...(await api.get('/requests/my')),
    ...(await api.get('/queues/my'))
  }), []);
  const { busy, run } = useAction(query.reload);
  const [confirm, setConfirm] = useState(null);

  return (
    <>
      <PageHeader title="My requests" subtitle="Track requests and your place in hold queues." />
      <DataState query={query}>{({ requests, queues }) => (
        <div className="stack">
          <section className="panel">
            <h2>Requests</h2>
            {requests.length === 0 ? <EmptyState title="You have not made any requests yet" /> : (
              <DataTable caption="My requests" head={['Request', 'Book', 'Date', 'Status', 'Action']} rows={requests.map((r) => [
                r.id, r.code, r.book.title, formatDate(r.createdAt),
                <><StatusBadge status={r.status} />{r.rejectReason && <div className="muted small">Reason: {r.rejectReason}</div>}</>,
                r.status === 'pending'
                  ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy === r.id} onClick={() => setConfirm({
                      title: 'Cancel request?', message: `Cancel ${r.code} for "${r.book.title}"?`,
                      action: () => run(r.id, () => api.patch(`/requests/${r.id}/cancel`), `Request ${r.code} cancelled.`)
                    })}>Cancel</button>
                  : '–'
              ])} />
            )}
          </section>
          <section className="panel">
            <h2>Hold queues</h2>
            <p className="muted small">First in, first out. You are notified when a copy is reserved for you.</p>
            {queues.length === 0 ? <p className="empty-inline">You are not in any queue.</p> : (
              <DataTable caption="My hold queues" head={['Book', 'Position', 'Joined', 'Action']} rows={queues.map((q) => [
                q.id, q.book.title, <strong>#{q.position} of {q.length}</strong>, formatDate(q.joinedAt),
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy === q.id} onClick={() => setConfirm({
                  title: 'Leave queue?', message: `You will lose your place for "${q.book.title}".`,
                  action: () => run(q.id, () => api.delete(`/queues/${q.id}`), 'You left the queue.')
                })}>Leave queue</button>
              ])} />
            )}
          </section>
        </div>
      )}</DataState>
      {confirm && <ConfirmDialog {...confirm} onConfirm={confirm.action} onClose={() => setConfirm(null)} />}
    </>
  );
}
