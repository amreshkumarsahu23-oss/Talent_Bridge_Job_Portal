import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';

export default function AdminDashboard({ notify }) {
  const [tab, setTab] = useState('companies');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    setLoading(true);
    try {
      const [ov, usr, jb, app] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest('/api/admin/users'),
        apiRequest('/api/admin/jobs'),
        apiRequest('/api/admin/applications'),
      ]);
      setOverview(ov);
      setUsers(usr.users || []);
      setJobs(jb.jobs || []);
      setApplications(app.applications || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function updateUser(id, payload) {
    try {
      await apiRequest(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: payload,
      });
      notify('User updated.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function updateJobStatus(id, status) {
    try {
      await apiRequest(`/api/admin/jobs/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      notify(`Job marked ${status}.`);
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function deleteJob(id) {
    try {
      await apiRequest(`/api/admin/jobs/${id}`, { method: 'DELETE' });
      notify('Job removed by admin.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const companies = users.filter((u) => u.role === 'company');
  const students = users.filter((u) => u.role === 'student');
  const stats = overview?.stats || {};

  return (
    <div className="grid" style={{ gap: '1.25rem' }}>
      <div className="row-between">
        <div>
          <h1 style={{ margin: 0 }}>Admin Dashboard</h1>
          <div className="muted">
            Monitor platform health, verify companies, moderate job listings, and manage users.
          </div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={loadAll}>
          Refresh Data
        </button>
      </div>

      <div className="grid grid-4">
        <div className="card">
          <div className="stat-label">Registered Students</div>
          <div className="stat-value">{stats.students ?? '—'}</div>
        </div>
        <div className="card">
          <div className="stat-label">Companies ({stats.pendingCompanies ?? 0} pending)</div>
          <div className="stat-value">{stats.companies ?? '—'}</div>
        </div>
        <div className="card">
          <div className="stat-label">Open / Total Jobs</div>
          <div className="stat-value">
            {stats.openJobs ?? '—'} / {stats.totalJobs ?? '—'}
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Total Applications</div>
          <div className="stat-value">{stats.totalApplications ?? '—'}</div>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button
            className={`tab-btn ${tab === 'companies' ? 'active' : ''}`}
            onClick={() => setTab('companies')}
          >
            Companies ({companies.length})
          </button>
          <button
            className={`tab-btn ${tab === 'students' ? 'active' : ''}`}
            onClick={() => setTab('students')}
          >
            Students ({students.length})
          </button>
          <button
            className={`tab-btn ${tab === 'jobs' ? 'active' : ''}`}
            onClick={() => setTab('jobs')}
          >
            Jobs Moderation ({jobs.length})
          </button>
          <button
            className={`tab-btn ${tab === 'applications' ? 'active' : ''}`}
            onClick={() => setTab('applications')}
          >
            Applications ({applications.length})
          </button>
        </div>

        {loading ? (
          <p className="muted">Loading platform records...</p>
        ) : (
          <>
            {tab === 'companies' && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th>Contact</th>
                      <th>Industry & Location</th>
                      <th>Verification</th>
                      <th>Account Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {companies.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.company_name}</strong>
                        </td>
                        <td>
                          {c.name}
                          <div className="muted">{c.email}</div>
                        </td>
                        <td>
                          {c.industry || '—'} • {c.company_location || '—'}
                        </td>
                        <td>
                          {c.verified ? (
                            <span className="badge badge-success">Verified</span>
                          ) : (
                            <span className="badge badge-warning">Unverified</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              c.status === 'active'
                                ? 'badge-success'
                                : c.status === 'pending'
                                  ? 'badge-warning'
                                  : 'badge-danger'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td>
                          <div className="row-gap">
                            {!c.verified ? (
                              <button
                                className="btn btn-success btn-sm"
                                onClick={() => updateUser(c.id, { verified: true, status: 'active' })}
                              >
                                Approve & Verify
                              </button>
                            ) : (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => updateUser(c.id, { verified: false })}
                              >
                                Unverify
                              </button>
                            )}
                            {c.status !== 'suspended' ? (
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => updateUser(c.id, { status: 'suspended' })}
                              >
                                Suspend
                              </button>
                            ) : (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => updateUser(c.id, { status: 'active' })}
                              >
                                Activate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'students' && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Education</th>
                      <th>Resume</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{s.name}</strong>
                          <div className="muted">{s.email}</div>
                        </td>
                        <td>
                          {s.university || '—'}
                          <div className="muted">{s.degree || '—'}</div>
                        </td>
                        <td>
                          {s.resume_filename ? (
                            <a
                              href={`/api/student/resumes/${encodeURIComponent(s.resume_filename)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {s.resume_original_name}
                            </a>
                          ) : (
                            <span className="muted">Not uploaded</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              s.status === 'active' ? 'badge-success' : 'badge-danger'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td>
                          {s.status !== 'suspended' ? (
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => updateUser(s.id, { status: 'suspended' })}
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              className="btn btn-success btn-sm"
                              onClick={() => updateUser(s.id, { status: 'active' })}
                            >
                              Activate
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'jobs' && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Job Title</th>
                      <th>Company</th>
                      <th>Type & Mode</th>
                      <th>Applicants</th>
                      <th>Status</th>
                      <th>Moderation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.id}>
                        <td>
                          <strong>{j.title}</strong>
                          <div className="muted">{j.location}</div>
                        </td>
                        <td>{j.company_name}</td>
                        <td>
                          {j.job_type} • {j.work_mode}
                        </td>
                        <td>{j.applicant_count || 0}</td>
                        <td>
                          <span
                            className={`badge ${
                              j.status === 'open'
                                ? 'badge-success'
                                : j.status === 'flagged'
                                  ? 'badge-danger'
                                  : ''
                            }`}
                          >
                            {j.status}
                          </span>
                        </td>
                        <td>
                          <div className="row-gap">
                            {j.status !== 'open' && (
                              <button
                                className="btn btn-success btn-sm"
                                onClick={() => updateJobStatus(j.id, 'open')}
                              >
                                Approve / Open
                              </button>
                            )}
                            {j.status !== 'flagged' && (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => updateJobStatus(j.id, 'flagged')}
                              >
                                Flag
                              </button>
                            )}
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => deleteJob(j.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'applications' && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Job Role</th>
                      <th>Company</th>
                      <th>Resume</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applications.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <strong>{a.student_name}</strong>
                          <div className="muted">{a.student_email}</div>
                        </td>
                        <td>{a.job_title}</td>
                        <td>{a.company_name}</td>
                        <td>
                          <a
                            href={`/api/student/resumes/${encodeURIComponent(a.resume_filename)}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {a.resume_original_name}
                          </a>
                        </td>
                        <td>
                          <span className="badge badge-primary">{a.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
