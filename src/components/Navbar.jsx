import React from 'react';

export default function Navbar({ user, page, onNavigate, onLogout }) {
  return (
    <header className="navbar">
      <div className="navbar-inner">
        <button className="brand" onClick={() => onNavigate('jobs')}>
          <span className="brand-mark">TB</span>
          <span>TalentBridge</span>
        </button>

        <nav className="nav-links">
          <button
            className={`nav-btn ${page === 'jobs' ? 'active' : ''}`}
            onClick={() => onNavigate('jobs')}
          >
            Find Jobs
          </button>

          {user?.role === 'student' && (
            <button
              className={`nav-btn ${page === 'student' ? 'active' : ''}`}
              onClick={() => onNavigate('student')}
            >
              Student Portal
            </button>
          )}

          {user?.role === 'company' && (
            <button
              className={`nav-btn ${page === 'company' ? 'active' : ''}`}
              onClick={() => onNavigate('company')}
            >
              Company Portal
            </button>
          )}

          {user?.role === 'admin' && (
            <button
              className={`nav-btn ${page === 'admin' ? 'active' : ''}`}
              onClick={() => onNavigate('admin')}
            >
              Admin Dashboard
            </button>
          )}

          {!user ? (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => onNavigate('auth')}
            >
              Login / Register
            </button>
          ) : (
            <div className="row-gap">
              <span className="user-chip">
                <span>{user.name}</span>
                <span className="badge badge-primary">{user.role}</span>
              </span>
              <button className="btn btn-secondary btn-sm" onClick={onLogout}>
                Logout
              </button>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
