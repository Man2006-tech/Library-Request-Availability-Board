import { Link } from 'react-router-dom';

export default function Brand({ to = '/' }) {
  return (
    <Link className="brand" to={to} aria-label="Library Request and Availability Board - Home">
      <img src="/favicon.svg" width="34" height="34" alt="" />
      <span className="brand-text">
        <span className="brand-name">Library Board</span>
        <span className="brand-sub">Request &amp; Availability</span>
      </span>
    </Link>
  );
}
