import { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Home from './pages/Home.jsx';
import Register from './pages/Register.jsx';
import Login from './pages/Login.jsx';
import Unauthorized from './pages/Unauthorized.jsx';
import NotFound from './pages/NotFound.jsx';
import StudentDashboard from './pages/StudentDashboard.jsx';
import Catalogue from './pages/Catalogue.jsx';
import BookDetails from './pages/BookDetails.jsx';
import MyRequests from './pages/MyRequests.jsx';
import BorrowedBooks from './pages/BorrowedBooks.jsx';
import History from './pages/History.jsx';
import Profile from './pages/Profile.jsx';
import Notifications from './pages/Notifications.jsx';
import LibrarianDashboard from './pages/LibrarianDashboard.jsx';
import ManageBooks from './pages/ManageBooks.jsx';
import ManageRequests from './pages/ManageRequests.jsx';
import ManageReturns from './pages/ManageReturns.jsx';
import ManageQueues from './pages/ManageQueues.jsx';

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="register" element={<Register />} />
        <Route path="login" element={<Login />} />
        <Route path="unauthorized" element={<Unauthorized />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route path="catalogue" element={<Catalogue />} />
        <Route path="books/:id" element={<BookDetails />} />

        <Route element={<ProtectedRoute role="student" />}>
          <Route path="dashboard" element={<StudentDashboard />} />
          <Route path="requests" element={<MyRequests />} />
          <Route path="borrowed" element={<BorrowedBooks />} />
          <Route path="history" element={<History />} />
          <Route path="profile" element={<Profile />} />
          <Route path="notifications" element={<Notifications />} />
        </Route>

        <Route path="librarian" element={<ProtectedRoute role="librarian" />}>
          <Route index element={<LibrarianDashboard />} />
          <Route path="books" element={<ManageBooks />} />
          <Route path="requests" element={<ManageRequests />} />
          <Route path="returns" element={<ManageReturns />} />
          <Route path="queues" element={<ManageQueues />} />
        </Route>
      </Route>
    </Routes>
  );
}
