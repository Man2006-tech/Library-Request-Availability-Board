import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';

export default function PublicLayout() {
  return (
    <div className="public-shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <Navbar />
      <div className="demo-banner" role="note">
        <div className="container"><strong>Demonstration prototype.</strong> Not connected to any real library system; all records are sample data.</div>
      </div>
      <main id="main" tabIndex={-1}><Outlet /></main>
      <Footer />
    </div>
  );
}
