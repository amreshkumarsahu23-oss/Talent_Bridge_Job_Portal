import React, { useState } from 'react';
import { apiRequest } from '../api.js';

export default function AuthPage({ onAuthSuccess, notify }) {
  const [mode, setMode] = useState('login'); // login | student | company
  const [loading, setLoading] = useState(false);

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Student registration
  const [studentForm, setStudentForm] = useState({
    name: '',
    email: '',
    password: '',
    university: '',
    degree: '',
    graduationYear: '',
    skills: '',
    location: '',
  });

  // Company registration
  const [companyForm, setCompanyForm] = useState({
    contactName: '',
    companyName: '',
    email: '',
    password: '',
    industry: '',
    website: '',
    location: '',
    size: '10-50 employees',
    description: '',
  });

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: loginEmail, password: loginPassword },
      });
      notify(`Welcome back, ${data.user.name}!`);
      onAuthSuccess(data.user);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleStudentRegister(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/register/student', {
        method: 'POST',
        body: studentForm,
      });
      notify('Student account created! Upload your resume to start applying.');
      onAuthSuccess(data.user);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleCompanyRegister(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/register/company', {
        method: 'POST',
        body: companyForm,
      });
      notify('Company account registered! You can now post jobs.');
      onAuthSuccess(data.user);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(email, password) {
    setMode('login');
    setLoginEmail(email);
    setLoginPassword(password);
  }

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <div className="card">
        <div className="tabs">
          <button
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => setMode('login')}
          >
            Sign In
          </button>
          <button
            className={`tab-btn ${mode === 'student' ? 'active' : ''}`}
            onClick={() => setMode('student')}
          >
            Student Registration
          </button>
          <button
            className={`tab-btn ${mode === 'company' ? 'active' : ''}`}
            onClick={() => setMode('company')}
          >
            Company Registration
          </button>
        </div>

        {mode === 'login' && (
          <form onSubmit={handleLogin}>
            <h2 style={{ marginTop: 0 }}>Login to TalentBridge</h2>
            <div className="field">
              <label>Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="field">
              <label>Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>

            <div
              style={{
                marginTop: '1.25rem',
                padding: '0.9rem',
                borderRadius: 10,
                background: 'var(--surface-alt)',
              }}
            >
              <div className="muted" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Quick-fill Demo Accounts
              </div>
              <div className="row-gap">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fillDemo('student@talentbridge.local', 'Student@123')}
                >
                  Student Demo
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fillDemo('hr@novatech.local', 'Company@123')}
                >
                  Company Demo
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fillDemo('admin@talentbridge.local', 'Admin@123')}
                >
                  Admin Demo
                </button>
              </div>
            </div>
          </form>
        )}

        {mode === 'student' && (
          <form onSubmit={handleStudentRegister}>
            <h2 style={{ marginTop: 0 }}>Student Registration</h2>
            <div className="grid grid-2">
              <div className="field">
                <label>Full Name *</label>
                <input
                  required
                  value={studentForm.name}
                  onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                  placeholder="Aarav Sharma"
                />
              </div>
              <div className="field">
                <label>Email *</label>
                <input
                  type="email"
                  required
                  value={studentForm.email}
                  onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                  placeholder="student@university.edu"
                />
              </div>
              <div className="field">
                <label>Password (min 6 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={studentForm.password}
                  onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Location</label>
                <input
                  value={studentForm.location}
                  onChange={(e) => setStudentForm({ ...studentForm, location: e.target.value })}
                  placeholder="Bengaluru, India"
                />
              </div>
              <div className="field">
                <label>University / College</label>
                <input
                  value={studentForm.university}
                  onChange={(e) => setStudentForm({ ...studentForm, university: e.target.value })}
                  placeholder="NIT / IIT / State University"
                />
              </div>
              <div className="field">
                <label>Degree & Major</label>
                <input
                  value={studentForm.degree}
                  onChange={(e) => setStudentForm({ ...studentForm, degree: e.target.value })}
                  placeholder="B.Tech Computer Science"
                />
              </div>
              <div className="field">
                <label>Graduation Year</label>
                <input
                  value={studentForm.graduationYear}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, graduationYear: e.target.value })
                  }
                  placeholder="2026"
                />
              </div>
              <div className="field">
                <label>Key Skills (comma-separated)</label>
                <input
                  value={studentForm.skills}
                  onChange={(e) => setStudentForm({ ...studentForm, skills: e.target.value })}
                  placeholder="JavaScript, React, Node.js, SQL"
                />
              </div>
            </div>
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? 'Creating account...' : 'Create Student Account'}
            </button>
          </form>
        )}

        {mode === 'company' && (
          <form onSubmit={handleCompanyRegister}>
            <h2 style={{ marginTop: 0 }}>Company Registration</h2>
            <div className="grid grid-2">
              <div className="field">
                <label>Company Name *</label>
                <input
                  required
                  value={companyForm.companyName}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, companyName: e.target.value })
                  }
                  placeholder="Acme Tech Pvt Ltd"
                />
              </div>
              <div className="field">
                <label>Recruiter / Contact Name *</label>
                <input
                  required
                  value={companyForm.contactName}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, contactName: e.target.value })
                  }
                  placeholder="Priya Nair"
                />
              </div>
              <div className="field">
                <label>Work Email *</label>
                <input
                  type="email"
                  required
                  value={companyForm.email}
                  onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                  placeholder="hr@company.com"
                />
              </div>
              <div className="field">
                <label>Password (min 6 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={companyForm.password}
                  onChange={(e) => setCompanyForm({ ...companyForm, password: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Industry</label>
                <input
                  value={companyForm.industry}
                  onChange={(e) => setCompanyForm({ ...companyForm, industry: e.target.value })}
                  placeholder="Software & Cloud"
                />
              </div>
              <div className="field">
                <label>Headquarters Location</label>
                <input
                  value={companyForm.location}
                  onChange={(e) => setCompanyForm({ ...companyForm, location: e.target.value })}
                  placeholder="Bengaluru, India"
                />
              </div>
              <div className="field">
                <label>Website</label>
                <input
                  value={companyForm.website}
                  onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })}
                  placeholder="https://company.com"
                />
              </div>
              <div className="field">
                <label>Company Size</label>
                <select
                  value={companyForm.size}
                  onChange={(e) => setCompanyForm({ ...companyForm, size: e.target.value })}
                >
                  <option>1-10 employees</option>
                  <option>10-50 employees</option>
                  <option>50-200 employees</option>
                  <option>200-500 employees</option>
                  <option>500+ employees</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Company Description</label>
              <textarea
                rows={3}
                value={companyForm.description}
                onChange={(e) => setCompanyForm({ ...companyForm, description: e.target.value })}
                placeholder="Tell candidates about your mission and engineering culture..."
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? 'Registering company...' : 'Register Company'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
