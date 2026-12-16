import { NavLink } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import Brand from './Brand.jsx';
import Icon from './Icon.jsx';

const LINKS = {
  student: [
    ['Overview', [['/dashboard', 'Dashboard', 'home']]],
    ['Library', [['/catalogue', 'Book Catalogue', 'book'], ['/requests', 'My Requests', 'inbox'], ['/borrowed', 'Borrowed Books', 'bookmark'], ['/history', 'Borrowing History', 'clock']]],
    ['Account', [['/notifications', 'Notifications', 'bell'], ['/profile', 'My Profile', 'user']]]
  ],
  librarian: [
    ['Overview', [['/librarian', 'Dashboard', 'home']]],
    ['Circulation', [['/librarian/requests', 'Requests', 'check'], ['/librarian/returns', 'Loans & Returns', 'return'], ['/librarian/queues', 'Hold Queues', 'queue']]],
    ['Catalogue', [['/librarian/books', 'Manage Books', 'bookmark'], ['/catalogue', 'Browse Catalogue', 'book']]]
  ]
};

export default function Sidebar({ open, onClose, unread }) {
  const { user, logout } = useAuth();
  return (
    <>
      {open && <button type="button" className="scrim" aria-label="Close menu" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Brand to={homeFor(user)} />
        <nav aria-label="Primary">
          {LINKS[user.role].map(([group, links]) => (
            <div key={group} className="side-group">
              <p className="side-title">{group}</p>
              <ul>
                {links.map(([to, label, icon]) => (
                  <li key={to}>
                    <NavLink to={to} end={to === '/librarian'} onClick={onClose}>
                      <Icon name={icon} /> <span>{label}</span>
                      {to === '/notifications' && unread > 0 && <span className="count-pill">{unread}</span>}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <button type="button" className="btn btn-ghost-light side-signout" onClick={logout}><Icon name="logout" /> Sign out</button>
      </aside>
    </>
  );
}
