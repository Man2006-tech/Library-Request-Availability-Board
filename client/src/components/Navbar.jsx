import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import Brand from './Brand.jsx';
import Avatar from './Avatar.jsx';

/** Top navigation of the public pages. */
export default function Navbar() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Brand />
        <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="publicNav" onClick={() => setOpen(!open)}>
          <span className="nav-toggle-bars" aria-hidden="true" />
          <span className="visually-hidden">Menu</span>
        </button>
        <nav id="publicNav" className={`primary-nav ${open ? 'open' : ''}`} aria-label="Primary">
          <ul>
            <li><NavLink to="/" end>Home</NavLink></li>
            <li><NavLink to="/catalogue">Browse Books</NavLink></li>
          </ul>
        </nav>
        <div className="header-actions">
          {user ? (
            <Link className="btn btn-gold btn-sm" to={homeFor(user)}><Avatar user={user} size={24} /> My portal</Link>
          ) : (
            <>
              <Link className="btn btn-outline-light btn-sm" to="/login">Sign in</Link>
              <Link className="btn btn-gold btn-sm" to="/register">Register</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
