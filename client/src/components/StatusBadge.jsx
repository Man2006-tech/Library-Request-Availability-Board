import { capitalise } from '../utils/format.js';

export default function StatusBadge({ status, label }) {
  return <span className={`badge badge-${status}`}>{label || capitalise(status)}</span>;
}
