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
import Modal from '../components/Modal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import FormInput from '../components/FormInput.jsx';
import { formatDate } from '../utils/format.js';

export default function ManageRequests() {
  const [tab, setTab] = useState('pending');
  const query = useFetch(() => api.get('/librarian/requests', { status: tab }), [tab]);
  const { busy, run } = useAction(query.reload);
  const [approving, setApproving] = useState(null);
  const [rejecting, setRejecting] = useState(null);

  return (
    <>
      <PageHeader title="Manage requests" subtitle="Approving a request issues the book according to the active loan policy.">
        {tab === 'pending' && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy === 'sweep'}
            onClick={() => run('sweep', () => api.post('/librarian/requests/process-expired'),
              (d) => `${d.expiredCount} expired, ${d.promotedCount} promoted.`)}
          >
            Process expired
          </button>
        )}
        {['pending', 'processed'].map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} className={`btn ${tab === t ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(t)}>
            {t === 'pending' ? 'Pending' : 'Processed'}
          </button>
        ))}
      </PageHeader>
      <section className="panel">
        <DataState query={query}>{({ requests }) => (requests.length === 0
          ? <EmptyState title={tab === 'pending' ? 'No pending requests' : 'Nothing processed yet'} />
          : <DataTable caption="Requests" head={['Request', 'Book', 'Student', 'Requested', 'Pick-up / note', tab === 'pending' ? 'Actions' : 'Outcome']}
              rows={requests.map((r) => [
                r.id, r.code, <><strong>{r.book.title}</strong><br /><span className="muted small">{r.book.code}</span></>,
                <StudentLink student={r.student} />, formatDate(r.createdAt),
                <>
                  {r.pickupDate ? formatDate(r.pickupDate) : 'No date'}
                  {r.note && <div className="muted small">{r.note}</div>}
                  {r.autoFromQueue && r.pickupHoursLeft !== null && (
                    <div style={{ marginTop: '4px' }}>
                      <StatusBadge
                        status={r.pickupExpired ? 'overdue' : 'reserved'}
                        label={r.pickupExpired ? 'Pickup expired' : `Expires in ${r.pickupHoursLeft}h`}
                      />
                    </div>
                  )}
                </>,
                tab === 'pending'
                  ? <div className="actions">
                      <button type="button" className="btn btn-ok btn-sm" disabled={busy === r.id} onClick={() => setApproving(r)}>Approve</button>
                      <button type="button" className="btn btn-danger btn-sm" disabled={busy === r.id} onClick={() => setRejecting(r)}>Reject</button>
                    </div>
                  : <><StatusBadge status={r.status} />{r.rejectReason && <div className="muted small">{r.rejectReason}</div>}</>
              ])} />
        )}</DataState>
      </section>
      {approving && <ConfirmDialog title="Approve and issue?" confirmLabel="Approve"
        message={`Issue "${approving.book.title}" to ${approving.student?.name}?`} onClose={() => setApproving(null)}
        onConfirm={() => run(approving.id, () => api.patch(`/librarian/requests/${approving.id}/approve`), (d) => `Issued. Due ${formatDate(d.dueAt)}.`)} />}
      {rejecting && <RejectForm request={rejecting} onClose={() => setRejecting(null)} onDone={query.reload} />}
    </>
  );
}

function RejectForm({ request, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/librarian/requests/${request.id}/reject`, { reason });
      toast(`Request ${request.code} rejected.`);
      onClose();
      onDone();
    } catch (err) {
      setError(err.fields?.reason || err.message);
    }
  };
  return (
    <Modal title="Reject request" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p className="muted">{request.code}: "{request.book.title}" requested by {request.student?.name}.</p>
        <FormInput id="reason" label="Reason (shown to the student)" as="textarea" rows={3} maxLength={140} required
          value={reason} error={error} onChange={(e) => setReason(e.target.value)} />
        <div className="form-actions">
          <button type="submit" className="btn btn-danger">Reject request</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}