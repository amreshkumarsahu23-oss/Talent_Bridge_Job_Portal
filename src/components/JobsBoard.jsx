import React, { useEffect, useState } from 'react';
import { apiRequest, formatSalary } from '../api.js';

const INITIAL_FILTERS = {
  q: '',
  location: '',
  jobType: '',
  workMode: '',
  category: '',
  experienceLevel: '',
  minSalary: '',
  sort: 'newest',
};

export default function JobsBoard({ user, onUserUpdate, onRequireAuth, notify }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [jobs, setJobs] = useState([]);
  const [appliedJobIds, setAppliedJobIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [applying, setApplying] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [modalError, setModalError] = useState('');

  async function fetchJobs(activeFilters = filters) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(activeFilters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
      const data = await apiRequest(`/api/jobs?${params.toString()}`);
      setJobs(data.jobs || []);
      setAppliedJobIds(data.appliedJobIds || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchJobs(filters);
  }, [filters, user?.id]);

  function resetFilters() {
    setFilters(INITIAL_FILTERS);
  }

  async function uploadResumeFile(file) {
    if (!file) return null;
    if (file.size > 4 * 1024 * 1024) {
      throw new Error('Resume file must be 4 MB or smaller.');
    }
    setUploadingResume(true);
    setModalError('');
    try {
      const fd = new FormData();
      fd.append('resume', file);
      const data = await apiRequest('/api/student/resume', {
        method: 'POST',
        body: fd,
      });
      onUserUpdate({ ...user, profile: data.profile });
      setResumeFile(null);
      notify('Resume uploaded! You can now submit your application.');
      return data.profile;
    } finally {
      setUploadingResume(false);
    }
  }

  async function handleFileSelect(e) {
    const file = e.target.files?.[0] || null;
    setResumeFile(file);
    setModalError('');
    if (!file) return;
    try {
      await uploadResumeFile(file);
    } catch (err) {
      setModalError(err.message);
      notify(err.message, 'error');
    }
  }

  async function handleInlineResumeUpload(e) {
    e.preventDefault();
    if (!resumeFile) {
      setModalError('Please select a PDF, DOC, or DOCX resume file first.');
      return;
    }
    try {
      await uploadResumeFile(resumeFile);
    } catch (err) {
      setModalError(err.message);
      notify(err.message, 'error');
    }
  }

  async function handleApply(e) {
    e.preventDefault();
    if (!selectedJob) return;
    setApplying(true);
    setModalError('');
    try {
      if (!user?.profile?.resume_filename && resumeFile) {
        await uploadResumeFile(resumeFile);
      }
      await apiRequest(`/api/jobs/${selectedJob.id}/apply`, {
        method: 'POST',
        body: { coverLetter },
      });
      setAppliedJobIds((prev) => [...prev, selectedJob.id]);
      setJobs((prev) =>
        prev.map((j) =>
          j.id === selectedJob.id
            ? { ...j, applicant_count: (j.applicant_count || 0) + 1 }
            : j
        )
      );
      setSelectedJob(null);
      setCoverLetter('');
      setModalError('');
      notify('Application submitted successfully!');
    } catch (err) {
      setModalError(err.message);
      notify(err.message, 'error');
    } finally {
      setApplying(false);
    }
  }

  return (
    <div>
      <section className="hero">
        <h1>Find Your Next Career Opportunity</h1>
        <p>
          Explore curated internships, entry-level roles, and full-time openings from
          verified hiring companies.
        </p>
      </section>

      <div className="jobs-layout">
        <aside className="card">
          <div className="row-between" style={{ marginBottom: '0.75rem' }}>
            <h3 style={{ margin: 0 }}>Search & Filters</h3>
            <button className="btn btn-secondary btn-sm" onClick={resetFilters}>
              Reset
            </button>
          </div>

          <div className="filter-group">
            <label>Keywords, Skills, or Company</label>
            <input
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              placeholder="e.g. React, Python, NovaTech"
            />
          </div>

          <div className="filter-group">
            <label>Location</label>
            <input
              value={filters.location}
              onChange={(e) => setFilters({ ...filters, location: e.target.value })}
              placeholder="e.g. Bengaluru, Remote"
            />
          </div>

          <div className="filter-group">
            <label>Job Type</label>
            <select
              value={filters.jobType}
              onChange={(e) => setFilters({ ...filters, jobType: e.target.value })}
            >
              <option value="">All Types</option>
              <option value="Full-time">Full-time</option>
              <option value="Internship">Internship</option>
              <option value="Part-time">Part-time</option>
              <option value="Contract">Contract</option>
            </select>
          </div>

          <div className="filter-group">
            <label>Work Mode</label>
            <select
              value={filters.workMode}
              onChange={(e) => setFilters({ ...filters, workMode: e.target.value })}
            >
              <option value="">All Modes</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>
          </div>

          <div className="filter-group">
            <label>Category</label>
            <select
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
            >
              <option value="">All Categories</option>
              <option value="Engineering">Engineering</option>
              <option value="Data & Analytics">Data & Analytics</option>
              <option value="Design & Frontend">Design & Frontend</option>
              <option value="Product">Product</option>
              <option value="Marketing">Marketing</option>
            </select>
          </div>

          <div className="filter-group">
            <label>Experience Level</label>
            <select
              value={filters.experienceLevel}
              onChange={(e) => setFilters({ ...filters, experienceLevel: e.target.value })}
            >
              <option value="">Any Level</option>
              <option value="Internship">Internship</option>
              <option value="Entry Level">Entry Level</option>
              <option value="Mid Level">Mid Level</option>
              <option value="Senior">Senior</option>
            </select>
          </div>

          <div className="filter-group">
            <label>Minimum Annual Salary (₹)</label>
            <input
              type="number"
              min="0"
              step="50000"
              value={filters.minSalary}
              onChange={(e) => setFilters({ ...filters, minSalary: e.target.value })}
              placeholder="e.g. 500000"
            />
          </div>

          <div className="filter-group" style={{ marginBottom: 0 }}>
            <label>Sort By</label>
            <select
              value={filters.sort}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
            >
              <option value="newest">Newest First</option>
              <option value="salary_high">Salary: High to Low</option>
              <option value="salary_low">Salary: Low to High</option>
            </select>
          </div>
        </aside>

        <section className="grid">
          <div className="row-between">
            <h2 style={{ margin: 0 }}>
              {loading ? 'Searching jobs...' : `${jobs.length} Open Role${jobs.length === 1 ? '' : 's'}`}
            </h2>
          </div>

          {!loading && jobs.length === 0 && (
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>
                No jobs matched your current filters. Try broadening your search or resetting filters.
              </p>
            </div>
          )}

          {jobs.map((job) => {
            const hasApplied = appliedJobIds.includes(job.id);
            const skillList = (job.skills || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);

            return (
              <article key={job.id} className="card job-card">
                <div className="job-header">
                  <div>
                    <h3 className="job-title">{job.title}</h3>
                    <div className="job-company">
                      <strong>{job.company_name}</strong>
                      {Boolean(job.company_verified) && (
                        <span className="badge badge-success">Verified</span>
                      )}
                      <span>• {job.location}</span>
                    </div>
                  </div>
                  <div className="row-gap">
                    <span className="badge badge-primary">{job.job_type}</span>
                    <span className="badge">{job.work_mode}</span>
                    <span className="badge">{job.experience_level}</span>
                  </div>
                </div>

                <p style={{ margin: 0, color: '#334155' }}>{job.description}</p>

                {skillList.length > 0 && (
                  <div className="pill-row">
                    {skillList.map((skill) => (
                      <span key={skill} className="badge">
                        {skill}
                      </span>
                    ))}
                  </div>
                )}

                <div className="row-between">
                  <div className="muted">
                    <strong>{formatSalary(job.salary_min, job.salary_max)}</strong> •{' '}
                    {job.applicant_count || 0} applicant{job.applicant_count === 1 ? '' : 's'}
                  </div>
                  <div className="row-gap">
                    {hasApplied ? (
                      <span className="badge badge-success">Applied</span>
                    ) : (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          if (!user) {
                            notify('Please sign in as a student to apply.', 'error');
                            onRequireAuth();
                            return;
                          }
                          if (user.role !== 'student') {
                            notify('Only student accounts can apply to jobs.', 'error');
                            return;
                          }
                          setSelectedJob(job);
                          setCoverLetter('');
                          setModalError('');
                          setResumeFile(null);
                        }}
                      >
                        View & Apply
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </div>

      {selectedJob && (
        <div className="modal-backdrop" onClick={() => setSelectedJob(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="row-between" style={{ marginBottom: '0.75rem' }}>
              <div>
                <h2 style={{ margin: 0 }}>{selectedJob.title}</h2>
                <div className="muted">
                  {selectedJob.company_name} • {selectedJob.location} ({selectedJob.work_mode})
                </div>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedJob(null)}
              >
                Close
              </button>
            </div>

            <div className="pill-row" style={{ marginBottom: '1rem' }}>
              <span className="badge badge-primary">{selectedJob.job_type}</span>
              <span className="badge">{selectedJob.category}</span>
              <span className="badge">{selectedJob.experience_level}</span>
              <span className="badge badge-success">
                {formatSalary(selectedJob.salary_min, selectedJob.salary_max)}
              </span>
            </div>

            <h4>Role Description</h4>
            <p>{selectedJob.description}</p>

            {selectedJob.requirements && (
              <>
                <h4>Requirements</h4>
                <p>{selectedJob.requirements}</p>
              </>
            )}

            <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '1rem 0' }} />

            {!user?.profile?.resume_filename ? (
              <form onSubmit={handleInlineResumeUpload} style={{ marginBottom: '1rem' }}>
                <div className="badge badge-warning" style={{ marginBottom: '0.5rem' }}>
                  Resume Required Before Applying
                </div>
                <div className="field">
                  <label>Select Resume (PDF, DOC, DOCX — max 4 MB)</label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={handleFileSelect}
                  />
                </div>
                {uploadingResume && (
                  <div className="muted" style={{ marginBottom: '0.5rem' }}>
                    Uploading resume...
                  </div>
                )}
                {resumeFile && !uploadingResume && (
                  <button className="btn btn-secondary btn-sm" type="submit">
                    Retry Upload Resume
                  </button>
                )}
              </form>
            ) : (
              <div
                style={{
                  padding: '0.75rem',
                  borderRadius: 8,
                  background: 'var(--success-soft)',
                  marginBottom: '1rem',
                  fontSize: '0.9rem',
                }}
              >
                Using uploaded resume: <strong>{user.profile.resume_original_name}</strong>
              </div>
            )}

            {modalError && (
              <div
                style={{
                  padding: '0.7rem 0.85rem',
                  borderRadius: 8,
                  background: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  marginBottom: '0.9rem',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                {modalError}
              </div>
            )}

            <form onSubmit={handleApply}>
              <div className="field">
                <label>Cover Note (Optional)</label>
                <textarea
                  rows={3}
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  placeholder="Share why you're a strong fit for this role..."
                />
              </div>
              <div className="row-gap">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={
                    applying ||
                    uploadingResume ||
                    (!user?.profile?.resume_filename && !resumeFile)
                  }
                >
                  {applying
                    ? 'Submitting...'
                    : uploadingResume
                      ? 'Uploading Resume...'
                      : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
