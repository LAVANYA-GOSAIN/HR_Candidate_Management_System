import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import { JobForm } from './JobForm'
import { CandidateForm } from './CandidateForm'
import { CandidateDetailsModal } from './CandidateDetailsModal'
import { JOB_STATUS, CANDIDATE_STATUS, CANDIDATE_STATUS_STYLES } from '../constants/status'
import {
  LogOut,
  Users,
  Briefcase,
  Plus,
  Edit2,
  Eye,
  Power,
  Search,
  Building,
  MapPin,
  Clock,
  DollarSign,
  Trash2,
  FolderMinus,
  FolderPlus,
  Send
} from 'lucide-react'

type Tab = 'candidates' | 'jobs'

export function HrDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const profileId = useAuthStore((state) => state.profileId)
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const [activeTab, setActiveTab] = useState<Tab>('candidates') // Default to candidates tab
  
  // Jobs Module State
  const [jobs, setJobs] = useState<any[]>([])
  const [loadingJobs, setLoadingJobs] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingJob, setEditingJob] = useState<any | null>(null)
  const [viewingJob, setViewingJob] = useState<any | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  // Candidates Module State
  const [candidates, setCandidates] = useState<any[]>([])
  const [loadingCandidates, setLoadingCandidates] = useState(false)
  const [candidateSearchQuery, setCandidateSearchQuery] = useState('')
  const [isCandidateFormOpen, setIsCandidateFormOpen] = useState(false)
  const [editingCandidate, setEditingCandidate] = useState<any | null>(null)
  const [viewingCandidate, setViewingCandidate] = useState<any | null>(null)
  const [candidateFormLoading, setCandidateFormLoading] = useState(false)
  const [candidateActionError, setCandidateActionError] = useState<string | null>(null)

  // Candidates Pagination State
  const [candidatePage, setCandidatePage] = useState(0)
  const [candidatePageSize] = useState(5)
  const [candidateTotalCount, setCandidateTotalCount] = useState(0)

  // Candidates Stats State
  const [candidateStats, setCandidateStats] = useState({
    totalActive: 0,
    draft: 0,
    submitted: 0,
    interviewPending: 0
  })

  // Candidates Custom Deactivation Confirmation Modal State
  const [deactivatingCandidate, setDeactivatingCandidate] = useState<any | null>(null)

  // Archived/Deactivated Candidates view states
  const [showArchivedCandidates, setShowArchivedCandidates] = useState(false)
  const [deletingCandidatePermanently, setDeletingCandidatePermanently] = useState<any | null>(null)

  // Fetch jobs
  const fetchJobs = async () => {
    setLoadingJobs(true)
    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      setJobs(data || [])
    } catch (err: any) {
      console.error('Error fetching jobs:', err)
      setActionError(err.message || 'Failed to load jobs.')
    } finally {
      setLoadingJobs(false)
    }
  }

  // Fetch candidates (with backend pagination and search, and creator join)
  const fetchCandidates = async () => {
    setLoadingCandidates(true)
    try {
      const start = candidatePage * candidatePageSize
      const end = start + candidatePageSize - 1

      let query = supabase
        .from('candidates')
        .select('*, jobs(job_title, job_code), creator:profiles!created_by(full_name, email)', { count: 'exact' })
        .eq('is_active', !showArchivedCandidates)

      if (candidateSearchQuery.trim()) {
        const term = `%${candidateSearchQuery.trim()}%`
        query = query.or(`first_name.ilike.${term},last_name.ilike.${term},email.ilike.${term},candidate_code.ilike.${term}`)
      }

      const { data, count, error } = await query
        .order('created_at', { ascending: false })
        .range(start, end)

      if (error) throw error
      setCandidates(data || [])
      setCandidateTotalCount(count || 0)
    } catch (err: any) {
      console.error('Error fetching candidates:', err)
      setCandidateActionError(err.message || 'Failed to load candidates.')
    } finally {
      setLoadingCandidates(false)
    }
  }

  // Fetch candidate statistics dynamically from the database
  const fetchCandidateStats = async () => {
    try {
      const { count: totalActive, error: err1 } = await supabase
        .from('candidates')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true)
      
      const { count: draftCount, error: err2 } = await supabase
        .from('candidates')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true)
        .eq('status', CANDIDATE_STATUS.DRAFT)

      const { count: submittedCount, error: err3 } = await supabase
        .from('candidates')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true)
        .eq('status', CANDIDATE_STATUS.SUBMITTED)

      const { count: pendingCount, error: err4 } = await supabase
        .from('candidates')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true)
        .eq('status', CANDIDATE_STATUS.INTERVIEW_PENDING)

      if (err1 || err2 || err3 || err4) throw err1 || err2 || err3 || err4

      setCandidateStats({
        totalActive: totalActive || 0,
        draft: draftCount || 0,
        submitted: submittedCount || 0,
        interviewPending: pendingCount || 0
      })
    } catch (err) {
      console.error('Error fetching candidate statistics:', err)
    }
  }

  useEffect(() => {
    fetchJobs()
  }, [])

  useEffect(() => {
    fetchCandidates()
    fetchCandidateStats()
  }, [candidatePage, candidateSearchQuery, showArchivedCandidates])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  // Close Job helper
  const handleCloseJob = async (jobId: string) => {
    if (!confirm('Are you sure you want to close this job opening?')) return
    try {
      const { error } = await supabase
        .from('jobs')
        .update({ status: JOB_STATUS.CLOSED, updated_at: new Date().toISOString() })
        .eq('id', jobId)

      if (error) throw error
      fetchJobs()
    } catch (err: any) {
      alert(err.message || 'Failed to close the job.')
    }
  }

  // Delete Job helper
  const handleDeleteJob = async (jobId: string) => {
    if (!confirm('Are you sure you want to delete this job permanently?')) return
    try {
      const { error } = await supabase
        .from('jobs')
        .delete()
        .eq('id', jobId)

      if (error) throw error
      fetchJobs()
    } catch (err: any) {
      alert(err.message || 'Failed to delete the job.')
    }
  }

  // Deactivate Candidate helper (Soft delete using is_active field)
  const handleDeactivateCandidate = async (candidateId: string) => {
    try {
      const { error } = await supabase
        .from('candidates')
        .update({
          is_active: false,
          updated_at: new Date().toISOString()
        })
        .eq('id', candidateId)

      if (error) throw error
      fetchCandidates()
      fetchCandidateStats()
    } catch (err: any) {
      alert(err.message || 'Failed to deactivate candidate profile.')
    }
  }

  // Reactivate Candidate helper
  const handleReactivateCandidate = async (candidateId: string) => {
    try {
      const { error } = await supabase
        .from('candidates')
        .update({
          is_active: true,
          updated_at: new Date().toISOString()
        })
        .eq('id', candidateId)

      if (error) throw error
      fetchCandidates()
      fetchCandidateStats()
    } catch (err: any) {
      alert(err.message || 'Failed to reactivate candidate profile.')
    }
  }

  // Delete Candidate Permanently helper
  const handleDeleteCandidatePermanently = async (candidateId: string) => {
    try {
      const { error } = await supabase
        .from('candidates')
        .delete()
        .eq('id', candidateId)

      if (error) throw error
      fetchCandidates()
      fetchCandidateStats()
    } catch (err: any) {
      alert(err.message || 'Failed to delete candidate permanently.')
    }
  }

  // Send Portal Invite helper
  const handleSendPortalInvite = async (candidate: any) => {
    if (!candidate.email) {
      alert('Candidate email is required to send portal invite.')
      return
    }

    if (!confirm(`Are you sure you want to send a portal invitation to ${candidate.first_name} ${candidate.last_name} (${candidate.email})?`)) {
      return
    }

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token

      if (!token) {
        alert('Authentication session not found. Please log in again.')
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050';
      const response = await fetch(`${backendUrl}/api/invite/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          candidateId: candidate.id
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send portal invitation.')
      }

      alert('Portal invitation sent successfully via email!')
    } catch (err: any) {
      console.error('Error sending portal invite:', err)
      alert(err.message || 'Failed to send portal invitation.')
    }
  }

  // Create or Update Job submit handler
  const handleFormSubmit = async (values: any) => {
    setFormLoading(true)
    setActionError(null)

    try {
      if (editingJob) {
        // Edit Mode
        const { error } = await supabase
          .from('jobs')
          .update({
            job_code: values.job_code,
            job_title: values.job_title,
            department: values.department,
            location: values.location,
            employment_type: values.employment_type,
            required_skills: values.required_skills,
            min_experience: values.min_experience,
            max_experience: values.max_experience,
            min_salary: values.min_salary,
            max_salary: values.max_salary,
            description: values.description,
            status: values.status,
            updated_at: new Date().toISOString()
          })
          .eq('id', editingJob.id)

        if (error) throw error
      } else {
        // Create Mode
        const { error } = await supabase
          .from('jobs')
          .insert([
            {
              job_code: values.job_code,
              job_title: values.job_title,
              department: values.department,
              location: values.location,
              employment_type: values.employment_type,
              required_skills: values.required_skills,
              min_experience: values.min_experience,
              max_experience: values.max_experience,
              min_salary: values.min_salary,
              max_salary: values.max_salary,
              description: values.description,
              status: values.status,
              created_by: profileId
            }
          ])

        if (error) throw error
      }

      setIsFormOpen(false)
      setEditingJob(null)
      setActiveTab('jobs')
      fetchJobs()
    } catch (err: any) {
      console.error('Submit error:', err)
      setActionError(err.message || 'Failed to save job.')
    } finally {
      setFormLoading(false)
    }
  }

  // Helper to generate sequential Candidate Code (e.g. CAN0001, CAN0002)
  const generateNextCandidateCode = async (): Promise<string> => {
    try {
      const { data, error } = await supabase
        .from('candidates')
        .select('candidate_code')
        .order('candidate_code', { ascending: false })
        .limit(1)

      if (error) throw error

      let nextNum = 1
      if (data && data.length > 0) {
        const latestCode = data[0].candidate_code
        const match = latestCode?.match(/CAN(\d+)/)
        if (match) {
          nextNum = parseInt(match[1], 10) + 1
        }
      }
      return `CAN${String(nextNum).padStart(4, '0')}`
    } catch (err) {
      console.error('Error generating candidate code:', err)
      return `CAN${Math.floor(1000 + Math.random() * 9000)}`
    }
  }

  // Create or Update Candidate submit handler
  const handleCandidateSubmit = async (values: any) => {
    setCandidateFormLoading(true)
    setCandidateActionError(null)

    try {
      if (editingCandidate) {
        // Edit Mode
        const { error } = await supabase
          .from('candidates')
          .update({
            first_name: values.first_name,
            middle_name: values.middle_name || null,
            last_name: values.last_name,
            email: values.email,
            phone: values.phone,
            job_id: values.job_id,
            status: values.status,
            updated_at: new Date().toISOString()
          })
          .eq('id', editingCandidate.id)

        if (error) throw error
      } else {
        // Create Mode - generate code and insert shell
        const candidateCode = await generateNextCandidateCode()
        const { error } = await supabase
          .from('candidates')
          .insert([
            {
              candidate_code: candidateCode,
              first_name: values.first_name,
              middle_name: values.middle_name || null,
              last_name: values.last_name,
              email: values.email,
              phone: values.phone,
              job_id: values.job_id,
              status: values.status,
              created_by: profileId
            }
          ])

        if (error) throw error
      }

      setIsCandidateFormOpen(false)
      setEditingCandidate(null)
      setActiveTab('candidates')
      fetchCandidates()
      fetchCandidateStats()
    } catch (err: any) {
      console.error('Candidate Submit Error:', err)
      setCandidateActionError(err.message || 'Failed to save candidate profile.')
    } finally {
      setCandidateFormLoading(false)
    }
  }

  // Filters
  const filteredJobs = jobs.filter((job) => {
    const searchLower = searchQuery.toLowerCase()
    return (
      job.job_title?.toLowerCase().includes(searchLower) ||
      job.job_code?.toLowerCase().includes(searchLower) ||
      job.department?.toLowerCase().includes(searchLower)
    )
  })

  const filteredCandidates = candidates

  // Format currency
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(val)
  }

  return (
    <div className="dashboard-layout" style={styles.container}>
      <header style={styles.header}>
        <div style={styles.logoSec}>
          <div style={styles.avatar}>HR</div>
          <div>
            <h1 style={styles.title}>HR Recruiter Portal</h1>
            <p style={styles.subtitle}>Logged in as: {user?.email}</p>
          </div>
        </div>

        {/* Tab Controls */}
        <div style={styles.tabGroup}>
          <button
            onClick={() => setActiveTab('candidates')}
            style={activeTab === 'candidates' ? styles.tabActive : styles.tab}
          >
            <Users size={16} />
            <span>Candidates</span>
          </button>
          <button
            onClick={() => setActiveTab('jobs')}
            style={activeTab === 'jobs' ? styles.tabActive : styles.tab}
          >
            <Briefcase size={16} />
            <span>Jobs Management</span>
          </button>
        </div>

        <button onClick={handleLogout} style={styles.logoutBtn} aria-label="Sign Out">
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </header>

      {/* Main Console Content */}
      <main style={styles.main}>
        {activeTab === 'candidates' ? (
          // Candidates Console (CRUD List, Add, Edit, Archive)
          <section style={styles.jobsSection}>
            <div style={styles.jobsHeader}>
              <div style={styles.searchBarContainer}>
                <Search size={18} style={styles.searchIcon} />
                <input
                  type="text"
                  placeholder="Search by Name, Email, or Code..."
                  style={styles.searchInput}
                  value={candidateSearchQuery}
                  onChange={(e) => {
                    setCandidateSearchQuery(e.target.value)
                    setCandidatePage(0)
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  onClick={() => {
                    setShowArchivedCandidates(prev => !prev)
                    setCandidatePage(0)
                  }}
                  style={styles.archiveToggleBtn}
                >
                  {showArchivedCandidates ? <Users size={18} /> : <FolderMinus size={18} />}
                  <span>{showArchivedCandidates ? 'View Active' : 'View Archived'}</span>
                </button>

                {!showArchivedCandidates && (
                  <button
                    onClick={() => {
                      setEditingCandidate(null)
                      setCandidateActionError(null)
                      setIsCandidateFormOpen(true)
                    }}
                    style={styles.createBtn}
                  >
                    <Plus size={18} />
                    <span>Create Candidate Profile</span>
                  </button>
                )}
              </div>
            </div>

            {/* Statistics Cards */}
            <div style={styles.statsGrid}>
              <div style={styles.card}>
                <span style={styles.cardTitle}>Total Active Candidates</span>
                <span style={styles.cardVal}>{candidateStats.totalActive}</span>
              </div>
              <div style={styles.card}>
                <span style={styles.cardTitle}>Draft Status</span>
                <span style={styles.cardVal}>{candidateStats.draft}</span>
              </div>
              <div style={styles.card}>
                <span style={styles.cardTitle}>Submitted Profiles</span>
                <span style={styles.cardVal}>{candidateStats.submitted}</span>
              </div>
              <div style={styles.card}>
                <span style={styles.cardTitle}>Interview Pending</span>
                <span style={styles.cardVal}>{candidateStats.interviewPending}</span>
              </div>
            </div>

            {loadingCandidates ? (
              <div style={styles.loaderSec}>Loading candidate profiles...</div>
            ) : filteredCandidates.length === 0 ? (
              <div style={styles.emptySec}>No candidates found in active recruitment.</div>
            ) : (
              <>
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Code</th>
                      <th style={styles.th}>Name</th>
                      <th style={styles.th}>Email</th>
                      <th style={styles.th}>Job Applied</th>
                      <th style={styles.th}>Created Date</th>
                      <th style={styles.th}>Status</th>
                      <th style={styles.th}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCandidates.map((c) => {
                      const name = [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(' ')
                      return (
                        <tr key={c.id} style={styles.tr}>
                          <td style={styles.tdCode}>{c.candidate_code}</td>
                          <td style={styles.tdBold}>{name}</td>
                          <td style={styles.td}>{c.email}</td>
                          <td style={styles.td}>
                            {c.jobs ? `[${c.jobs.job_code}] ${c.jobs.job_title}` : 'N/A'}
                          </td>
                          <td style={styles.td}>
                            {new Date(c.created_at).toLocaleDateString('en-US')}
                          </td>
                          <td style={styles.td}>
                            {(() => {
                              const statusKey = (c.status || 'DRAFT') as keyof typeof CANDIDATE_STATUS_STYLES
                              const badge = CANDIDATE_STATUS_STYLES[statusKey] || {
                                label: c.status || 'Draft',
                                color: '#cbd5e1',
                                bgColor: 'rgba(255,255,255,0.05)',
                                borderColor: 'rgba(255,255,255,0.1)'
                              }
                              return (
                                <span style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: badge.color,
                                  backgroundColor: badge.bgColor,
                                  border: `1px solid ${badge.borderColor}`,
                                  padding: '4px 10px',
                                  borderRadius: '20px',
                                  display: 'inline-block'
                                }}>
                                  {badge.label}
                                </span>
                              )
                            })()}
                          </td>
                          <td style={styles.td}>
                            <div style={styles.actionsCell}>
                               <button
                                data-tooltip="View"
                                onClick={() => setViewingCandidate(c)}
                                style={styles.actionIconButton}
                              >
                                <Eye size={16} />
                              </button>
                              {!showArchivedCandidates ? (
                                <>
                                  <button
                                    data-tooltip="Edit"
                                    onClick={() => {
                                      setEditingCandidate(c)
                                      setCandidateActionError(null)
                                      setIsCandidateFormOpen(true)
                                    }}
                                    style={styles.actionIconButton}
                                  >
                                    <Edit2 size={16} />
                                  </button>
                                  <button
                                    data-tooltip="Send Portal Invite"
                                    onClick={() => handleSendPortalInvite(c)}
                                    style={styles.actionIconButton}
                                  >
                                    <Send size={16} />
                                  </button>
                                  <button
                                    data-tooltip="Deactivate"
                                    onClick={() => setDeactivatingCandidate(c)}
                                    style={styles.actionIconButtonDanger}
                                  >
                                    <FolderMinus size={16} />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    data-tooltip="Reactivate"
                                    onClick={() => handleReactivateCandidate(c.id)}
                                    style={styles.actionIconButtonSuccess}
                                  >
                                    <FolderPlus size={16} />
                                  </button>
                                  <button
                                    data-tooltip="Delete"
                                    onClick={() => setDeletingCandidatePermanently(c)}
                                    style={styles.actionIconButtonDanger}
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {/* Pagination Controls */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', padding: '0 8px' }}>
                <span style={{ fontSize: '0.85rem', color: '#475569' }}>
                  Showing {candidates.length > 0 ? candidatePage * candidatePageSize + 1 : 0} to {Math.min((candidatePage + 1) * candidatePageSize, candidateTotalCount)} of {candidateTotalCount} candidates
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    disabled={candidatePage === 0 || loadingCandidates}
                    onClick={() => setCandidatePage(prev => Math.max(0, prev - 1))}
                    style={{
                      padding: '6px 12px',
                      backgroundColor: candidatePage === 0 ? 'transparent' : '#ffffff',
                      border: '1px solid #cbd5e1',
                      color: candidatePage === 0 ? '#94a3b8' : '#334155',
                      borderRadius: '8px',
                      cursor: candidatePage === 0 ? 'not-allowed' : 'pointer',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      transition: 'all 0.2s'
                    }}
                  >
                    Previous
                  </button>
                  <button
                    disabled={(candidatePage + 1) * candidatePageSize >= candidateTotalCount || loadingCandidates}
                    onClick={() => setCandidatePage(prev => prev + 1)}
                    style={{
                      padding: '6px 12px',
                      backgroundColor: (candidatePage + 1) * candidatePageSize >= candidateTotalCount ? 'transparent' : '#ffffff',
                      border: '1px solid #cbd5e1',
                      color: (candidatePage + 1) * candidatePageSize >= candidateTotalCount ? '#94a3b8' : '#334155',
                      borderRadius: '8px',
                      cursor: (candidatePage + 1) * candidatePageSize >= candidateTotalCount ? 'not-allowed' : 'pointer',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      transition: 'all 0.2s'
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
              </>
            )}
          </section>
        ) : (
          // Jobs Management Console (CRUD)
          <section style={styles.jobsSection}>
            <div style={styles.jobsHeader}>
              <div style={styles.searchBarContainer}>
                <Search size={18} style={styles.searchIcon} />
                <input
                  type="text"
                  placeholder="Search by Title, Code, or Department..."
                  style={styles.searchInput}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <button
                onClick={() => {
                  setEditingJob(null)
                  setActionError(null)
                  setIsFormOpen(true)
                }}
                style={styles.createBtn}
              >
                <Plus size={18} />
                <span>Create Job Listing</span>
              </button>
            </div>

            {loadingJobs ? (
              <div style={styles.loaderSec}>Loading jobs list...</div>
            ) : filteredJobs.length === 0 ? (
              <div style={styles.emptySec}>No jobs found matching your search.</div>
            ) : (
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Code</th>
                      <th style={styles.th}>Title</th>
                      <th style={styles.th}>Department</th>
                      <th style={styles.th}>Location</th>
                      <th style={styles.th}>Skills Required</th>
                      <th style={styles.th}>Status</th>
                      <th style={styles.th}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredJobs.map((job) => (
                      <tr key={job.id} style={styles.tr}>
                        <td style={styles.tdCode}>{job.job_code}</td>
                        <td style={styles.tdBold}>{job.job_title}</td>
                        <td style={styles.td}>{job.department}</td>
                        <td style={styles.td}>{job.location}</td>
                        <td style={styles.td}>
                          <div style={styles.tagContainer}>
                            {job.required_skills?.map((skill: string, index: number) => (
                              <span key={index} style={styles.skillTag}>
                                {skill}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={styles.td}>
                          <span
                            style={
                              job.status === JOB_STATUS.OPEN
                                ? styles.statusActive
                                : styles.statusClosed
                            }
                          >
                            {job.status}
                          </span>
                        </td>
                        <td style={styles.td}>
                          <div style={styles.actionsCell}>
                             <button
                              data-tooltip="View"
                              onClick={() => setViewingJob(job)}
                              style={styles.actionIconButton}
                            >
                              <Eye size={16} />
                            </button>
                            <button
                              data-tooltip="Edit"
                              onClick={() => {
                                setEditingJob(job)
                                setActionError(null)
                                setIsFormOpen(true)
                              }}
                              style={styles.actionIconButton}
                            >
                              <Edit2 size={16} />
                            </button>
                            {job.status === JOB_STATUS.OPEN && (
                              <button
                                data-tooltip="Close"
                                onClick={() => handleCloseJob(job.id)}
                                style={styles.actionIconButtonDanger}
                              >
                                <Power size={16} />
                              </button>
                            )}
                            <button
                              data-tooltip="Delete"
                              onClick={() => handleDeleteJob(job.id)}
                              style={styles.actionIconButtonDanger}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* CRUD Job Form Modal */}
      {isFormOpen && (
        <JobForm
          title={editingJob ? 'Edit Job Opening' : 'Launch New Job Opening'}
          initialData={editingJob}
          onSubmit={handleFormSubmit}
          onCancel={() => {
            setIsFormOpen(false)
            setEditingJob(null)
            setActionError(null)
          }}
          loading={formLoading}
          error={actionError}
        />
      )}

      {/* Read-only Job Details Modal */}
      {viewingJob && (
        <div style={styles.overlay}>
          <div style={styles.detailModal}>
            <header style={styles.modalHeader}>
              <div>
                <span style={styles.modalEyebrow}>{viewingJob.job_code}</span>
                <h2 style={styles.modalTitle}>{viewingJob.job_title}</h2>
              </div>
              <button
                onClick={() => setViewingJob(null)}
                style={styles.closeModalBtn}
                data-tooltip="Close"
              >
                Close
              </button>
            </header>
            <div style={styles.modalBody}>
              <div style={styles.metaRow}>
                <div style={styles.metaCol}>
                  <Building size={16} style={{ color: '#a855f7' }} />
                  <span><strong>Department:</strong> {viewingJob.department}</span>
                </div>
                <div style={styles.metaCol}>
                  <MapPin size={16} style={{ color: '#a855f7' }} />
                  <span><strong>Location:</strong> {viewingJob.location}</span>
                </div>
                <div style={styles.metaCol}>
                  <Clock size={16} style={{ color: '#a855f7' }} />
                  <span><strong>Employment:</strong> {viewingJob.employment_type}</span>
                </div>
              </div>

              <div style={styles.metaRow}>
                <div style={styles.metaCol}>
                  <Briefcase size={16} style={{ color: '#a855f7' }} />
                  <span>
                    <strong>Exp Required:</strong> {viewingJob.min_experience} -{' '}
                    {viewingJob.max_experience} years
                  </span>
                </div>
                <div style={styles.metaCol}>
                  <DollarSign size={16} style={{ color: '#a855f7' }} />
                  <span>
                    <strong>Salary:</strong> {formatCurrency(viewingJob.min_salary)} -{' '}
                    {formatCurrency(viewingJob.max_salary)}
                  </span>
                </div>
              </div>

              <div style={styles.detailSection}>
                <h3>Required Skills</h3>
                <div style={styles.tagContainer}>
                  {viewingJob.required_skills?.map((skill: string, index: number) => (
                    <span key={index} style={styles.detailSkillTag}>
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div style={styles.detailSection}>
                <h3>Description</h3>
                <p style={styles.descParagraph}>{viewingJob.description}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CRUD Candidate Form Modal */}
      {isCandidateFormOpen && (
        <CandidateForm
          title={editingCandidate ? 'Edit Candidate Profile' : 'Register New Candidate'}
          initialData={editingCandidate}
          onSubmit={handleCandidateSubmit}
          onCancel={() => {
            setIsCandidateFormOpen(false)
            setEditingCandidate(null)
            setCandidateActionError(null)
          }}
          loading={candidateFormLoading}
          error={candidateActionError}
        />
      )}

      {/* Read-only Candidate Details Modal */}
      {viewingCandidate && (
        <CandidateDetailsModal
          candidate={viewingCandidate}
          onClose={() => setViewingCandidate(null)}
        />
      )}

      {/* Custom Deactivation Confirmation Modal */}
      {deactivatingCandidate && (
        <div style={styles.overlay}>
          <div style={styles.confirmModal}>
            <header style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>Deactivate Candidate</h2>
            </header>
            <div style={styles.modalBody}>
              <p style={{ margin: 0, fontSize: '0.95rem', color: '#334155', lineHeight: '1.5' }}>
                Are you sure you want to deactivate candidate{' '}
                <strong style={{ color: '#7c3aed' }}>
                  {deactivatingCandidate.first_name} {deactivatingCandidate.last_name}
                </strong>{' '}
                ({deactivatingCandidate.candidate_code})?
              </p>
              <p style={{ margin: '8px 0 0 0', fontSize: '0.825rem', color: '#475569', lineHeight: '1.4' }}>
                All associated records (interviews, documents, etc.) will be preserved, but the candidate will be hidden from the active list.
              </p>
            </div>
            <footer style={{ ...styles.footer, borderTop: '1px solid #e2e8f0', paddingTop: '16px', marginTop: '8px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setDeactivatingCandidate(null)}
                style={styles.cancelBtn}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const id = deactivatingCandidate.id
                  setDeactivatingCandidate(null)
                  await handleDeactivateCandidate(id)
                }}
                style={{ ...styles.submitBtn, backgroundColor: '#ef4444' }}
              >
                Confirm Deactivation
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Custom Permanent Deletion Confirmation Modal */}
      {deletingCandidatePermanently && (
        <div style={styles.overlay}>
          <div style={styles.confirmModal}>
            <header style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>Delete Candidate Permanently</h2>
            </header>
            <div style={styles.modalBody}>
              <p style={{ margin: 0, fontSize: '0.95rem', color: '#334155', lineHeight: '1.5' }}>
                Are you sure you want to delete candidate{' '}
                <strong style={{ color: '#ef4444' }}>
                  {deletingCandidatePermanently.first_name} {deletingCandidatePermanently.last_name}
                </strong>{' '}
                ({deletingCandidatePermanently.candidate_code}) permanently?
              </p>
              <p style={{ margin: '8px 0 0 0', fontSize: '0.825rem', color: '#ef4444', fontWeight: 600, lineHeight: '1.4' }}>
                WARNING: This action is irreversible. All associated application records and history will be completely deleted from the database.
              </p>
            </div>
            <footer style={{ ...styles.footer, borderTop: '1px solid #e2e8f0', paddingTop: '16px', marginTop: '8px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setDeletingCandidatePermanently(null)}
                style={styles.cancelBtn}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const id = deletingCandidatePermanently.id
                  setDeletingCandidatePermanently(null)
                  await handleDeleteCandidatePermanently(id)
                }}
                style={{ ...styles.submitBtn, backgroundColor: '#ef4444' }}
              >
                Delete Permanently
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}

const styles = {
  container: {
    minHeight: '100vh',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontFamily: 'Inter, system-ui, sans-serif',
    padding: '2rem',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '1.5rem',
    marginBottom: '2rem',
    gap: '24px',
    flexWrap: 'wrap' as const,
  },
  logoSec: {
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
  },
  avatar: {
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    backgroundColor: '#7c3aed',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 'bold',
    fontSize: '1.2rem',
    color: '#ffffff',
  },
  title: {
    fontSize: '1.5rem',
    margin: 0,
    fontWeight: 700,
  },
  subtitle: {
    margin: 0,
    color: '#475569',
    fontSize: '0.9rem',
  },
  tabGroup: {
    display: 'flex',
    backgroundColor: '#f1f5f9',
    padding: '4px',
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
    gap: '4px',
  },
  tab: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: 'transparent',
    border: 'none',
    color: '#475569',
    padding: '8px 16px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '0.9rem',
    fontWeight: 500,
    transition: 'all 0.2s',
  },
  tabActive: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#7c3aed',
    border: 'none',
    color: '#ffffff',
    padding: '8px 16px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '0.9rem',
    fontWeight: 600,
  },
  logoutBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    color: '#334155',
    padding: '0.6rem 1.2rem',
    borderRadius: '10px',
    cursor: 'pointer',
    fontWeight: 500,
    transition: 'all 0.2s',
  },
  main: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2rem',
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '1.5rem',
    marginBottom: '2rem',
  },
  card: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '1.5rem',
    borderRadius: '16px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '0.5rem',
    boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.03)',
  },
  cardTitle: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#475569',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
  cardVal: {
    fontSize: '1.75rem',
    fontWeight: 700,
    color: '#0f172a',
  },
  confirmModal: {
    width: 'min(440px, 100%)',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '20px',
    padding: '24px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px',
    color: '#0f172a',
    boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.05), 0 8px 10px -6px rgba(15, 23, 42, 0.05)',
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
  },
  cancelBtn: {
    padding: '8px 16px',
    backgroundColor: 'transparent',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    color: '#334155',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  submitBtn: {
    padding: '8px 16px',
    border: 'none',
    borderRadius: '10px',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  placeholderSec: {
    backgroundColor: '#ffffff',
    border: '1px dashed #cbd5e1',
    borderRadius: '16px',
    padding: '4rem 2rem',
    textAlign: 'center' as const,
    color: '#475569',
    maxWidth: '600px',
    margin: '2rem auto 0 auto',
  },
  jobsSection: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '20px',
  },
  jobsHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '16px',
    flexWrap: 'wrap' as const,
  },
  searchBarContainer: {
    position: 'relative' as const,
    flex: '1 1 300px',
    maxWidth: '460px',
  },
  searchIcon: {
    position: 'absolute' as const,
    left: '14px',
    top: '50%',
    transform: 'translateY(-50%)',
    color: '#64748b',
  },
  searchInput: {
    width: '100%',
    padding: '10px 14px 10px 42px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '12px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
  },
  createBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#7c3aed',
    border: 'none',
    color: '#ffffff',
    padding: '10px 20px',
    borderRadius: '12px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.9rem',
    transition: 'all 0.2s',
  },
  loaderSec: {
    textAlign: 'center' as const,
    padding: '40px',
    color: '#475569',
    fontSize: '1rem',
  },
  emptySec: {
    textAlign: 'center' as const,
    padding: '60px 20px',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    color: '#475569',
  },
  tableWrapper: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    overflow: 'hidden',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    textAlign: 'left' as const,
  },
  th: {
    backgroundColor: '#f8fafc',
    padding: '16px 20px',
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#475569',
    borderBottom: '1px solid #e2e8f0',
  },
  tr: {
    borderBottom: '1px solid #e2e8f0',
    ':hover': {
      backgroundColor: 'rgba(241, 245, 249, 0.5)',
    },
  },
  td: {
    padding: '16px 20px',
    fontSize: '0.9rem',
    color: '#334155',
    verticalAlign: 'middle',
  },
  tdCode: {
    padding: '16px 20px',
    fontSize: '0.875rem',
    fontFamily: 'Consolas, monospace',
    color: '#7c3aed',
    fontWeight: 600,
    verticalAlign: 'middle',
  },
  tdBold: {
    padding: '16px 20px',
    fontSize: '0.9rem',
    fontWeight: 600,
    color: '#0f172a',
    verticalAlign: 'middle',
  },
  tagContainer: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: '6px',
  },
  skillTag: {
    fontSize: '0.75rem',
    backgroundColor: '#f1f5f9',
    border: '1px solid #e2e8f0',
    color: '#475569',
    padding: '2px 8px',
    borderRadius: '6px',
  },
  statusActive: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    border: '1px solid rgba(16, 185, 129, 0.2)',
    padding: '4px 10px',
    borderRadius: '20px',
  },
  statusClosed: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#ef4444',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    border: '1px solid rgba(239, 68, 68, 0.2)',
    padding: '4px 10px',
    borderRadius: '20px',
  },
  candidateBadge: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#7c3aed',
    backgroundColor: 'rgba(124, 58, 237, 0.1)',
    border: '1px solid rgba(124, 58, 237, 0.2)',
    padding: '4px 10px',
    borderRadius: '20px',
  },
  actionsCell: {
    display: 'flex',
    gap: '8px',
  },
  actionIconButton: {
    background: 'none',
    border: '1px solid #cbd5e1',
    color: '#475569',
    padding: '6px',
    borderRadius: '8px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
  actionIconButtonDanger: {
    background: 'none',
    border: '1px solid rgba(239, 68, 68, 0.3)',
    color: '#ef4444',
    padding: '6px',
    borderRadius: '8px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
    ':hover': {
      backgroundColor: 'rgba(239, 68, 68, 0.08)',
      color: '#dc2626',
    },
  },
  actionIconButtonSuccess: {
    background: 'none',
    border: '1px solid rgba(16, 185, 129, 0.3)',
    color: '#10b981',
    padding: '6px',
    borderRadius: '8px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
    ':hover': {
      backgroundColor: 'rgba(16, 185, 129, 0.08)',
      color: '#059669',
    },
  },
  archiveToggleBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#334155',
    padding: '10px 20px',
    borderRadius: '12px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.9rem',
    transition: 'all 0.2s',
  },
  errorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    border: '1px solid rgba(239, 68, 68, 0.15)',
    borderRadius: '12px',
    color: '#ef4444',
    padding: '12px 20px',
    marginBottom: '20px',
    fontSize: '0.9rem',
  },
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    backdropFilter: 'blur(8px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    padding: '20px',
  },
  detailModal: {
    width: 'min(580px, 100%)',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '20px',
    padding: '32px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px',
    color: '#0f172a',
    boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.05), 0 8px 10px -6px rgba(15, 23, 42, 0.05)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '16px',
  },
  modalEyebrow: {
    fontSize: '0.85rem',
    fontFamily: 'Consolas, monospace',
    color: '#7c3aed',
    fontWeight: 600,
  },
  modalTitle: {
    margin: '4px 0 0 0',
    fontSize: '1.5rem',
    fontWeight: 700,
  },
  closeModalBtn: {
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    color: '#334155',
    padding: '8px 16px',
    cursor: 'pointer',
    fontSize: '0.875rem',
    fontWeight: 600,
  },
  modalBody: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '20px',
  },
  metaRow: {
    display: 'flex',
    gap: '24px',
    flexWrap: 'wrap' as const,
    fontSize: '0.9rem',
    color: '#475569',
  },
  metaCol: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  detailSection: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    textAlign: 'left' as const,
  },
  detailSkillTag: {
    fontSize: '0.8rem',
    backgroundColor: 'rgba(124, 58, 237, 0.08)',
    border: '1px solid rgba(124, 58, 237, 0.2)',
    color: '#7c3aed',
    padding: '4px 12px',
    borderRadius: '8px',
    fontWeight: 500,
  },
  descParagraph: {
    margin: 0,
    fontSize: '0.925rem',
    lineHeight: '1.6',
    color: '#334155',
    whiteSpace: 'pre-wrap' as const,
  },
}
