import { useOutletContext } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAction } from '../hooks/useAction.js';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import NotificationPanel from '../components/NotificationPanel.jsx';

export default function Notifications() {
  const { alerts } = useOutletContext();
  const { busy, run } = useAction(alerts.reload);
  return (
    <>
      <PageHeader title="Notifications" subtitle="Updates about your requests and hold queues.">
        {alerts.data?.unread > 0 && (
          <button type="button" className="btn btn-secondary" disabled={busy}
            onClick={() => run('all', () => api.patch('/notifications/read-all'), 'All marked as read.')}>Mark all as read</button>
        )}
      </PageHeader>
      <section className="panel">
        <DataState query={alerts}>{({ notifications }) => <NotificationPanel items={notifications} onChange={alerts.reload} />}</DataState>
      </section>
    </>
  );
}
