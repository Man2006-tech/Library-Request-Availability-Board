import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import SearchBar from './SearchBar.jsx';
import NotificationPanel from './NotificationPanel.jsx';

export default function Topbar({ onMenu, notifications, onNotificationsChange }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [query, setQuery] = useState('');
  const [showAlerts, setShowAlerts] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  useEffect(() => { setShowAlerts(false); setShowUserMenu(false); }, [pathname]);
  const student = user.role === 'student';

  const search = (e) => {
    e.preventDefault();
    navigate(`/catalogue?q=${encodeURIComponent(query.trim())}`);
    setQuery('');
  };

  return (
    <header className="topbar">
      <button type="button" className="icon-btn menu-btn" onClick={onMenu} aria-label="Open menu"><Icon name="menu" /></button>
      <form className="top-search" role="search" onSubmit={search}>
        <SearchBar id="topSearch" label="Search the catalogue" hideLabel value={query} onChange={setQuery} placeholder="Search books, authors, IDs…" />
      </form>
      <div className="top-actions">
        {student && (
          <div className="dropdown">
            <button type="button" className="icon-btn" aria-expanded={showAlerts} onClick={() => { setShowAlerts(!showAlerts); setShowUserMenu(false); }}
              aria-label={`Notifications, ${notifications?.unread || 0} unread`}>
              <Icon name="bell" />
              {notifications?.unread > 0 && <span className="dot-count">{notifications.unread}</span>}
            </button>
            {showAlerts && (
              <div className="dropdown-menu">
                <NotificationPanel items={(notifications?.notifications || []).slice(0, 4)} onChange={onNotificationsChange} />
                <Link to="/notifications">View all notifications</Link>
              </div>
            )}
          </div>
        )}
        <div className="dropdown">
          <button type="button" className="user-chip user-menu-btn" aria-expanded={showUserMenu} onClick={() => { setShowUserMenu(!showUserMenu); setShowAlerts(false); }} aria-label="Account menu">
            <Avatar user={user} size={36} />
            <span><strong>{user.name}</strong><small>{student ? user.studentId : 'Librarian'}</small></span>
            <span className="user-caret" aria-hidden="true">▾</span>
          </button>
          {showUserMenu && (
            <div className="dropdown-menu user-dropdown">
              <Link className="user-dropdown-item" to={student ? '/profile' : '/librarian'} onClick={() => setShowUserMenu(false)}>
                <Icon name="user" size={16} />
                <span>{student ? 'My Profile' : 'Dashboard'}</span>
              </Link>
              <button type="button" className="user-dropdown-item user-dropdown-signout" onClick={logout}>
                <Icon name="logout" size={16} />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
