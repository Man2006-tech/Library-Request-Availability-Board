import { api } from '../services/api.js';
import { useAction } from '../hooks/useAction.js';
import { formatDate } from '../utils/format.js';

export default function NotificationPanel({ items, onChange }) {
  const { busy, run } = useAction(onChange);
  if (!items.length) return <p className="empty-inline">No notifications yet.</p>;
  return (
    <ul className="notice-list">
      {items.map((n) => (
        <li key={n.id} className={n.read ? '' : 'unread'}>
          <p>{n.message}</p>
          <small className="muted">{formatDate(n.createdAt)}</small>
          {!n.read && (
            <button type="button" className="link-btn" disabled={busy === n.id}
              onClick={() => run(n.id, () => api.patch(`/notifications/${n.id}/read`), 'Marked as read.')}>Mark as read</button>
          )}
        </li>
      ))}
    </ul>
  );
}
