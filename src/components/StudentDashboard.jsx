import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';

const STATUS_BADGE = {
  Applied: 'badge-primary',
  Shortlisted: 'badge-warning',
  Interviewing: 'badge-primary',
  Hired: 'badge-success',
  Rejected: 'badge-danger',
};

export default function StudentDashboard({ user, onUserUpdate, notify }) {
  const [tab, setTab] = useState('applications');
  const [applications, setApplications] = useState([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [resumeFile, setResumeFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [profileForm, setProfileForm] = useState({
    name: user.name || '',
    university: user.profile?.university || '',
    degree: user.profile?.degree || '',
    graduation_year: user.profile?.graduation_year || '',
    skills: user.profile?.skills || '',
    location: user.profile?.location || '',
    phone: user.profile?.phone || '',
    bio: user.profile?.bio || '',
  });

  useEffect(() => {
    loadApplications();
  }, []);

  async function loadApplications() {
    setLoadingApps(true);
    try {
      const data = await apiRequest('/api/student/applications');
      setApplications(data.applications || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoadingApps(false);
    }
  }

  async function handleResumeUpload(e) {
    e.preventDefault();
    if (!resumeFile) {
      notify('Please choose a PDF, DOC, or DOCX file first.', 'error');
      return;
    }
    if (resumeFile.size > 4 * 1024 * 1024) {
      notify('Resume file must be 4 MB or smaller.', 'error');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('resume', resumeFile);
      const data = await apiRequest('/api/student/resume', {
        method: 'POST',
        body: fd,
      });
      onUserUpdate({ ...user, profile: data.profile });
      setResumeFile(null);
      notify('Resume uploaded successfully!');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleProfileSave(e) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const data = await apiRequest('/api/student/profile', {
        method: 'PUT',
        body: profileForm,
      });
      onUserUpdate(data.user);
      notify('Student profile updated!');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  const profile = user.profile || {};

  return (
    <div className="grid" style={{ gap: '1.25rem' }}>
      <div className="row-between">
        <div>
          <h1 style={{ margin: 0 }}>Student Portal</h1>
          <div className="muted">
            Manage your resume, academic profile, and track job applications.
          </div>
        </div>
      </div>

      <div className="grid grid-3">
        <div className="card">
          <div className="stat-label">Applications Submitted</div>
          <div className="stat-value">{applications.length}</div>
        </div>
        <div className="card">
          <div className="stat-label">Shortlisted / Interviewing</div>
          <div className="stat-value">
            {
              applications.filter((a) =>
                ['Shortlisted', 'Interviewing', 'Hired'].includes(a.status)
              ).length
            }
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Resume Status</div>
          <div style={{ marginTop: '0.5rem' }}>
            {profile.resume_filename ? (
              <span className="badge badge-success">Uploaded: {profile.resume_original_name}</span>
            ) : (
              <span className="badge badge-warning">No Resume Uploaded</span>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button
            className={`tab-btn ${tab === 'applications' ? 'active' : ''}`}
            onClick={() => setTab('applications')}
          >
            My Applications ({applications.length})
          </button>
          <button
            className={`tab-btn ${tab === 'resume' ? 'active' : ''}`}
            onClick={() => setTab('resume')}
          >
            Resume Upload
          </button>
          <button
            className={`tab-btn ${tab === 'profile' ? 'active' : ''}`}
            onClick={() => setTab('profile')}
          >
            Edit Profile
          </button>
        </div>

        {tab === 'applications' && (
          <div className="table-wrap">
            {loadingApps ? (
              <p className="muted">Loading applications...</p>
            ) : applications.length === 0 ? (
              <p className="muted">
                You haven&apos;t applied to any jobs yet. Head to <strong>Find Jobs</strong> to
                explore open roles.
              </p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Company</th>
                    <th>Type & Mode</th>
                    <th>Resume Used</th>
                    <th>Status</th>
                    <th>Applied On</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => (
                    <tr key={app.id}>
                      <td>
                        <strong>{app.job_title}</strong>
                        <div className="muted">{app.job_location}</div>
                      </td>
                      <td>{app.company_name}</td>
                      <td>
                        {app.job_type} • {app.work_mode}
                      </td>
                      <td>
                        <a
                          href={`/api/student/resumes/${encodeURIComponent(app.resume_filename)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {app.resume_original_name}
                        </a>
                      </td>
                      <td>
                        <span className={`badge ${STATUS_BADGE[app.status] || ''}`}>
                          {app.status}
                        </span>
                      </td>
                      <td className="muted">{new Date(app.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'resume' && (
          <div style={{ maxWidth: 560 }}>
            <h3 style={{ marginTop: 0 }}>Upload or Update Your Resume</h3>
            <p className="muted">
              Accepted formats: PDF, DOC, or DOCX (up to 4 MB). Your current resume is attached
              when you apply for jobs.
            </p>

            {profile.resume_filename && (
              <div
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: 10,
                  background: 'var(--surface-alt)',
                  marginBottom: '1rem',
                }}
                className="row-between"
              >
                <div>
                  <strong>{profile.resume_original_name}</strong>
                  <div className="muted">
                    {Math.round((profile.resume_size || 0) / 1024)} KB • Uploaded{' '}
                    {profile.resume_uploaded_at}
                  </div>
                </div>
                <a
                  className="btn btn-secondary btn-sm"
                  href={`/api/student/resumes/${encodeURIComponent(profile.resume_filename)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download
                </a>
              </div>
            )}

            <form onSubmit={handleResumeUpload}>
              <div className="field">
                <label>Select Resume File</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                />
              </div>
              <button className="btn btn-primary" type="submit" disabled={uploading}>
                {uploading ? 'Uploading...' : 'Upload Resume'}
              </button>
            </form>
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={handleProfileSave}>
            <div className="grid grid-2">
              <div className="field">
                <label>Full Name</label>
                <input
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Phone</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="field">
                <label>University / College</label>
                <input
                  value={profileForm.university}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, university: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Degree</label>
                <input
                  value={profileForm.degree}
                  onChange={(e) => setProfileForm({ ...profileForm, degree: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Graduation Year</label>
                <input
                  value={profileForm.graduation_year}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, graduation_year: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Location</label>
                <input
                  value={profileForm.location}
                  onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label>Skills (comma-separated)</label>
              <input
                value={profileForm.skills}
                onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Bio / Summary</label>
              <textarea
                rows={3}
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
