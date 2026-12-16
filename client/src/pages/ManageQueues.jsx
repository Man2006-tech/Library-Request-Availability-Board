import { useState } from 'react';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import StudentLink from '../components/StudentLink.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import DataTable from '../components/DataTable.jsx';
import { formatDate } from '../utils/format.js';

export default function ManageQueues() {
  const query = useFetch(() => api.get('/librarian/queues'), []);
  const { busy, run } = useAction(query.reload);
  const [removing, setRemoving] = useState(null);
  return (
    <>
      <PageHeader title="Hold queues" subtitle="First in, first out. Position 1 is served next." />
      <DataState query={query}>{({ queues }) => (queues.length === 0
        ? <EmptyState title="No one is waiting" />
        : <div className="stack">{queues.map((q) => (
            <section key={q.book.id} className="panel">
              <h2>{q.book.title} <span className="count-pill">{q.entries.length}</span></h2>
              <DataTable caption={`Queue for ${q.book.title}`} head={['Position', 'Student', 'Joined', 'Action']} rows={q.entries.map((e) => [
                e.id, <strong>#{e.position}</strong>, <StudentLink student={e.student} />, formatDate(e.joinedAt),
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy === e.id} onClick={() => setRemoving({ ...e, title: q.book.title })}>Remove</button>
              ])} />
            </section>
          ))}</div>
      )}</DataState>
      {removing && <ConfirmDialog title="Remove from queue?" danger confirmLabel="Remove"
        message={`Remove ${removing.student?.name} from the queue for "${removing.title}"?`} onClose={() => setRemoving(null)}
        onConfirm={() => run(removing.id, () => api.delete(`/queues/${removing.id}`), 'Removed from the queue.')} />}
    </>
  );
}
