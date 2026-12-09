import React, { useEffect, useState } from 'react';
import { apiRequest } from './api.js';
import AdminDashboard from './components/AdminDashboard.jsx';
import AuthPage from './components/AuthPage.jsx';
import CompanyDashboard from './components/CompanyDashboard.jsx';
import JobsBoard from './components/JobsBoard.jsx';
import Navbar from './components/Navbar.jsx';
import StudentDashboard from './components/StudentDashboard.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState('jobs');
  const [toast, setToast] = useState(null);

  function notify(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3500);
  }

  useEffect(() => {
    apiRequest('/api/auth/me')
      .then((data) => {
        setUser(data.user || null);
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, []);

  function handleAuthSuccess(loggedInUser) {
    setUser(loggedInUser);
    if (loggedInUser.role === 'student') setPage('student');
    else if (loggedInUser.role === 'company') setPage('company');
    else if (loggedInUser.role === 'admin') setPage('admin');
    else setPage('jobs');
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setPage('jobs');
    notify('Signed out.');
  }

  if (!authChecked) {
    return (
      <div className="container" style={{ textAlign: 'center', paddingTop: '4rem' }}>
        Loading TalentBridge...
      </div>
    );
  }

  return (
    <>
      <Navbar user={user} page={page} onNavigate={setPage} onLogout={handleLogout} />

      <main className="container">
        {page === 'jobs' && (
          <JobsBoard
            user={user}
            onUserUpdate={setUser}
            onRequireAuth={() => setPage('auth')}
            notify={notify}
          />
        )}

        {page === 'auth' && (
          <AuthPage onAuthSuccess={handleAuthSuccess} notify={notify} />
        )}

        {page === 'student' && user?.role === 'student' && (
          <StudentDashboard user={user} onUserUpdate={setUser} notify={notify} />
        )}

        {page === 'company' && user?.role === 'company' && (
          <CompanyDashboard user={user} onUserUpdate={setUser} notify={notify} />
        )}

        {page === 'admin' && user?.role === 'admin' && (
          <AdminDashboard notify={notify} />
        )}
      </main>

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </>
  );
}
