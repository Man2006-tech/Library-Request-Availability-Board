import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar.jsx';
import Topbar from '../components/Topbar.jsx';
import Footer from '../components/Footer.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

/** Signed-in shell: left sidebar, top bar, page content and footer. */
export default function AppLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const alerts = useFetch(async () => (user.role === 'student' ? api.get('/notifications') : null), [user.role]);

  useEffect(() => { alerts.reload(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <Sidebar open={menu} onClose={() => setMenu(false)} unread={alerts.data?.unread} />
      <div className="app-main">
        <Topbar onMenu={() => setMenu(true)} notifications={alerts.data} onNotificationsChange={alerts.reload} />
        <main id="main" className="app-content" tabIndex={-1}>
          <Outlet context={{ alerts }} />
        </main>
        <Footer />
      </div>
    </div>
  );
}
