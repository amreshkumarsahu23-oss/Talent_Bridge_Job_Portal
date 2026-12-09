import React, { useEffect, useState } from 'react';
import { apiRequest, formatSalary } from '../api.js';

const EMPTY_JOB = {
  title: '',
  category: 'Engineering',
  jobType: 'Full-time',
  workMode: 'Hybrid',
  location: '',
  experienceLevel: 'Entry Level',
  salaryMin: '',
  salaryMax: '',
  skills: '',
  description: '',
  requirements: '',
};

export default function CompanyDashboard({ user, onUserUpdate, notify }) {
  const [tab, setTab] = useState('jobs');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [jobForm, setJobForm] = useState(EMPTY_JOB);
  const [posting, setPosting] = useState(false);

  const [reviewJob, setReviewJob] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [loadingApplicants, setLoadingApplicants] = useState(false);

  const [companyForm, setCompanyForm] = useState({
    contactName: user.name || '',
    companyName: user.profile?.company_name || '',
    industry: user.profile?.industry || '',
    website: user.profile?.website || '',
    location: user.profile?.location || '',
    size: user.profile?.size || '10-50 employees',
    description: user.profile?.description || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    loadJobs();
  }, []);

  async function loadJobs() {
    setLoading(true);
    try {
      const data = await apiRequest('/api/company/jobs');
      setJobs(data.jobs || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handlePostJob(e) {
    e.preventDefault();
    setPosting(true);
    try {
      const data = await apiRequest('/api/company/jobs', {
        method: 'POST',
        body: jobForm,
      });
      setJobs((prev) => [{ ...data.job, applicant_count: 0 }, ...prev]);
      setJobForm(EMPTY_JOB);
      setTab('jobs');
      notify('Job posted successfully!');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setPosting(false);
    }
  }

  async function toggleJobStatus(job) {
    const nextStatus = job.status === 'open' ? 'closed' : 'open';
    try {
      const data = await apiRequest(`/api/company/jobs/${job.id}`, {
        method: 'PUT',
        body: { status: nextStatus },
      });
      setJobs((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, status: data.job.status } : j))
      );
      notify(`Job marked as ${data.job.status}.`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function deleteJob(jobId) {
    try {
      await apiRequest(`/api/company/jobs/${jobId}`, { method: 'DELETE' });
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      notify('Job posting deleted.');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function openApplicants(job) {
    setReviewJob(job);
    setLoadingApplicants(true);
    try {
      const data = await apiRequest(`/api/company/jobs/${job.id}/applications`);
      setApplicants(data.applications || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoadingApplicants(false);
    }
  }

  async function updateApplicantStatus(appId, status) {
    try {
      await apiRequest(`/api/company/applications/${appId}`, {
        method: 'PATCH',
        body: { status },
      });
      setApplicants((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status } : a))
      );
      notify(`Candidate status updated to ${status}.`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function saveCompanyProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const data = await apiRequest('/api/company/profile', {
        method: 'PUT',
        body: companyForm,
      });
      onUserUpdate(data.user);
      notify('Company profile updated!');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  const totalApplicants = jobs.reduce((sum, j) => sum + (j.applicant_count || 0), 0);

  return (
    <div className="grid" style={{ gap: '1.25rem' }}>
      <div className="row-between">
        <div>
          <div className="row-gap">
            <h1 style={{ margin: 0 }}>{user.profile?.company_name || 'Company Portal'}</h1>
            {user.profile?.verified ? (
              <span className="badge badge-success">Verified Company</span>
            ) : (
              <span className="badge badge-warning">Pending Verification</span>
            )}
          </div>
          <div className="muted">Post job openings, review student resumes, and manage hiring.</div>
        </div>
        <button className="btn btn-primary" onClick={() => setTab('post')}>
          + Post New Job
        </button>
      </div>

      <div className="grid grid-3">
        <div className="card">
          <div className="stat-label">Total Job Postings</div>
          <div className="stat-value">{jobs.length}</div>
        </div>
        <div className="card">
          <div className="stat-label">Open Roles</div>
          <div className="stat-value">{jobs.filter((j) => j.status === 'open').length}</div>
        </div>
        <div className="card">
          <div className="stat-label">Total Applicants</div>
          <div className="stat-value">{totalApplicants}</div>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button
            className={`tab-btn ${tab === 'jobs' ? 'active' : ''}`}
            onClick={() => setTab('jobs')}
          >
            My Job Postings ({jobs.length})
          </button>
          <button
            className={`tab-btn ${tab === 'post' ? 'active' : ''}`}
            onClick={() => setTab('post')}
          >
            Post a Job
          </button>
          <button
            className={`tab-btn ${tab === 'profile' ? 'active' : ''}`}
            onClick={() => setTab('profile')}
          >
            Company Profile
          </button>
        </div>

        {tab === 'jobs' && (
          <div className="table-wrap">
            {loading ? (
              <p className="muted">Loading jobs...</p>
            ) : jobs.length === 0 ? (
              <p className="muted">No job postings yet. Click &ldquo;Post a Job&rdquo; to publish one.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Type & Location</th>
                    <th>Salary</th>
                    <th>Applicants</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id}>
                      <td>
                        <strong>{job.title}</strong>
                        <div className="muted">{job.category}</div>
                      </td>
                      <td>
                        {job.job_type} • {job.work_mode}
                        <div className="muted">{job.location}</div>
                      </td>
                      <td>{formatSalary(job.salary_min, job.salary_max)}</td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => openApplicants(job)}
                        >
                          View Applicants ({job.applicant_count || 0})
                        </button>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            job.status === 'open'
                              ? 'badge-success'
                              : job.status === 'flagged'
                                ? 'badge-danger'
                                : ''
                          }`}
                        >
                          {job.status}
                        </span>
                      </td>
                      <td>
                        <div className="row-gap">
                          {job.status !== 'flagged' && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => toggleJobStatus(job)}
                            >
                              {job.status === 'open' ? 'Close' : 'Reopen'}
                            </button>
                          )}
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => deleteJob(job.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'post' && (
          <form onSubmit={handlePostJob}>
            <div className="grid grid-2">
              <div className="field">
                <label>Job Title *</label>
                <input
                  required
                  value={jobForm.title}
                  onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                  placeholder="e.g. Junior Software Engineer"
                />
              </div>
              <div className="field">
                <label>Location *</label>
                <input
                  required
                  value={jobForm.location}
                  onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                  placeholder="e.g. Bengaluru, India"
                />
              </div>
              <div className="field">
                <label>Category</label>
                <select
                  value={jobForm.category}
                  onChange={(e) => setJobForm({ ...jobForm, category: e.target.value })}
                >
                  <option>Engineering</option>
                  <option>Data & Analytics</option>
                  <option>Design & Frontend</option>
                  <option>Product</option>
                  <option>Marketing</option>
                </select>
              </div>
              <div className="field">
                <label>Job Type</label>
                <select
                  value={jobForm.jobType}
                  onChange={(e) => setJobForm({ ...jobForm, jobType: e.target.value })}
                >
                  <option>Full-time</option>
                  <option>Internship</option>
                  <option>Part-time</option>
                  <option>Contract</option>
                </select>
              </div>
              <div className="field">
                <label>Work Mode</label>
                <select
                  value={jobForm.workMode}
                  onChange={(e) => setJobForm({ ...jobForm, workMode: e.target.value })}
                >
                  <option>Hybrid</option>
                  <option>Remote</option>
                  <option>On-site</option>
                </select>
              </div>
              <div className="field">
                <label>Experience Level</label>
                <select
                  value={jobForm.experienceLevel}
                  onChange={(e) => setJobForm({ ...jobForm, experienceLevel: e.target.value })}
                >
                  <option>Internship</option>
                  <option>Entry Level</option>
                  <option>Mid Level</option>
                  <option>Senior</option>
                </select>
              </div>
              <div className="field">
                <label>Minimum Salary (₹ / year)</label>
                <input
                  type="number"
                  min="0"
                  value={jobForm.salaryMin}
                  onChange={(e) => setJobForm({ ...jobForm, salaryMin: e.target.value })}
                  placeholder="600000"
                />
              </div>
              <div className="field">
                <label>Maximum Salary (₹ / year)</label>
                <input
                  type="number"
                  min="0"
                  value={jobForm.salaryMax}
                  onChange={(e) => setJobForm({ ...jobForm, salaryMax: e.target.value })}
                  placeholder="1000000"
                />
              </div>
            </div>
            <div className="field">
              <label>Required Skills (comma-separated)</label>
              <input
                value={jobForm.skills}
                onChange={(e) => setJobForm({ ...jobForm, skills: e.target.value })}
                placeholder="JavaScript, React, Node.js, SQL"
              />
            </div>
            <div className="field">
              <label>Job Description *</label>
              <textarea
                rows={4}
                required
                value={jobForm.description}
                onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                placeholder="Describe responsibilities, team structure, and impact..."
              />
            </div>
            <div className="field">
              <label>Requirements & Qualifications</label>
              <textarea
                rows={3}
                value={jobForm.requirements}
                onChange={(e) => setJobForm({ ...jobForm, requirements: e.target.value })}
                placeholder="Degrees, technical background, or portfolio expectations..."
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={posting}>
              {posting ? 'Publishing...' : 'Publish Job Posting'}
            </button>
          </form>
        )}

        {tab === 'profile' && (
          <form onSubmit={saveCompanyProfile}>
            <div className="grid grid-2">
              <div className="field">
                <label>Company Name *</label>
                <input
                  required
                  value={companyForm.companyName}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, companyName: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Recruiter Contact Name</label>
                <input
                  value={companyForm.contactName}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, contactName: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Industry</label>
                <input
                  value={companyForm.industry}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, industry: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Location</label>
                <input
                  value={companyForm.location}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, location: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Website</label>
                <input
                  value={companyForm.website}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, website: e.target.value })
                  }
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
              <label>Description</label>
              <textarea
                rows={3}
                value={companyForm.description}
                onChange={(e) =>
                  setCompanyForm({ ...companyForm, description: e.target.value })
                }
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Company Profile'}
            </button>
          </form>
        )}
      </div>

      {reviewJob && (
        <div className="modal-backdrop" onClick={() => setReviewJob(null)}>
          <div
            className="modal"
            style={{ maxWidth: 820 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row-between" style={{ marginBottom: '1rem' }}>
              <div>
                <h2 style={{ margin: 0 }}>Applicants — {reviewJob.title}</h2>
                <div className="muted">{applicants.length} candidate(s)</div>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setReviewJob(null)}
              >
                Close
              </button>
            </div>

            {loadingApplicants ? (
              <p className="muted">Loading applicants...</p>
            ) : applicants.length === 0 ? (
              <p className="muted">No candidates have applied to this role yet.</p>
            ) : (
              <div className="grid">
                {applicants.map((app) => (
                  <div
                    key={app.id}
                    className="card"
                    style={{ boxShadow: 'none', background: 'var(--surface-alt)' }}
                  >
                    <div className="row-between">
                      <div>
                        <strong>{app.student_name}</strong>{' '}
                        <span className="muted">({app.student_email})</span>
                        <div className="muted">
                          {app.university || 'University N/A'} • {app.degree || 'Degree N/A'}{' '}
                          {app.graduation_year ? `(${app.graduation_year})` : ''}
                        </div>
                        {app.skills && (
                          <div className="muted" style={{ marginTop: '0.25rem' }}>
                            Skills: {app.skills}
                          </div>
                        )}
                      </div>
                      <div className="row-gap">
                        <a
                          className="btn btn-secondary btn-sm"
                          href={`/api/student/resumes/${encodeURIComponent(app.resume_filename)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Download Resume
                        </a>
                        <select
                          style={{ width: 'auto' }}
                          value={app.status}
                          onChange={(e) => updateApplicantStatus(app.id, e.target.value)}
                        >
                          <option value="Applied">Applied</option>
                          <option value="Shortlisted">Shortlisted</option>
                          <option value="Interviewing">Interviewing</option>
                          <option value="Hired">Hired</option>
                          <option value="Rejected">Rejected</option>
                        </select>
                      </div>
                    </div>
                    {app.cover_letter && (
                      <p style={{ margin: '0.6rem 0 0', fontSize: '0.9rem' }}>
                        <strong>Cover Note:</strong> {app.cover_letter}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
