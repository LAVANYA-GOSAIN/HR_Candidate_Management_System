import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import { JobForm } from './JobForm'
import { CandidateForm } from './CandidateForm'
import { CandidateDetailsModal } from './CandidateDetailsModal'
import { ScheduleInterviewModal } from './ScheduleInterviewModal'
import { InterviewerFormModal } from './InterviewerFormModal'
import { useConfigStore } from '../store/useConfigStore'
import { JOB_STATUS, CANDIDATE_STATUS, CANDIDATE_STATUS_STYLES, INTERVIEW_EVENT_STATUS } from '../constants/status'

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
  Send,
  Calendar,
  CheckCircle,
  UserCheck,
  RefreshCw,
  Mail,
  X
} from 'lucide-react'

type Tab = 'candidates' | 'jobs' | 'interviews' | 'interviewers'

export function HrDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const profileId = useAuthStore((state) => state.profileId)
  const clearAuth = useAuthStore((state) => state.clearAuth)
  const useTempPasswordOnboarding = useConfigStore((state) => state.useTempPasswordOnboarding)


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
  const [nextJobCode, setNextJobCode] = useState<string | null>(null)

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

  // Interview Management Module State
  const [interviews, setInterviews] = useState<any[]>([])
  const [loadingInterviews, setLoadingInterviews] = useState(false)
  const [interviewSearchQuery, setInterviewSearchQuery] = useState('')
  const [interviewFilterStatus, setInterviewFilterStatus] = useState<string>('ALL')
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false)
  const [schedulingCandidate, setSchedulingCandidate] = useState<any | null>(null)
  const [editingInterview, setEditingInterview] = useState<any | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  // Interviewers Module State
  const [interviewers, setInterviewers] = useState<any[]>([])
  const [loadingInterviewers, setLoadingInterviewers] = useState(false)
  const [interviewerSearchQuery, setInterviewerSearchQuery] = useState('')
  const [interviewerFilterDept, setInterviewerFilterDept] = useState('')
  const [interviewerFilterDesignation, setInterviewerFilterDesignation] = useState('')
  const [interviewerFilterSkills, setInterviewerFilterSkills] = useState('')
  const [isInterviewerModalOpen, setIsInterviewerModalOpen] = useState(false)
  const [selectedInterviewer, setSelectedInterviewer] = useState<any | null>(null)
  
  // Assigned Interviews Modal State
  const [assignedInterviewsModalOpen, setAssignedInterviewsModalOpen] = useState(false)
  const [assignedInterviewsList, setAssignedInterviewsList] = useState<any[]>([])
  const [assignedInterviewerName, setAssignedInterviewerName] = useState('')
  const [assignedInterviewerEmail, setAssignedInterviewerEmail] = useState('')

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 4000)
  }

  const fetchInterviews = async () => {
    setLoadingInterviews(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/hr/interviews`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (data.success && data.interviews) {
        setInterviews(data.interviews)
      }
    } catch (err) {
      console.error('Error fetching interviews:', err)
    } finally {
      setLoadingInterviews(false)
    }
  }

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
    fetchInterviews()
  }, [])

  useEffect(() => {
    fetchCandidates()
    fetchCandidateStats()
  }, [candidatePage, candidateSearchQuery, showArchivedCandidates])

  const fetchInterviewers = async () => {
    setLoadingInterviewers(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/hr/interviewers`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (data.success && data.interviewers) {
        setInterviewers(data.interviewers)
      }
    } catch (err) {
      console.error('Error fetching interviewers:', err)
    } finally {
      setLoadingInterviewers(false)
    }
  }

  const handleToggleInterviewerStatus = async (id: string) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/hr/interviewers/${id}/toggle-status`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to toggle interviewer status.')
      }
      showToast('Interviewer status updated successfully.')
      fetchInterviewers()
    } catch (err: any) {
      alert(err.message || 'Failed to toggle interviewer status.')
    }
  }

  const handleResendInterviewerInvite = async (id: string) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/hr/interviewers/${id}/resend-invitation`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to resend invitation.')
      }
      showToast('Interviewer invitation email resent successfully.')
      fetchInterviewers()
    } catch (err: any) {
      alert(err.message || 'Failed to resend invitation.')
    }
  }

  const handleSendInterviewerReset = async (id: string) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/hr/interviewers/${id}/reset-password`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to send password reset email.')
      }
      showToast('Interviewer password reset email sent successfully.')
    } catch (err: any) {
      alert(err.message || 'Failed to send password reset.')
    }
  }

  const handleViewAssignedInterviews = async (interviewer: any) => {
    setAssignedInterviewerName(interviewer.full_name)
    setAssignedInterviewerEmail(interviewer.email)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/hr/interviewers/${interviewer.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (data.success && data.interviews) {
        setAssignedInterviewsList(data.interviews)
        setAssignedInterviewsModalOpen(true)
      } else {
        alert(data.error || 'Failed to load assigned interviews.')
      }
    } catch (err) {
      console.error('Error loading assigned interviews:', err)
      alert('Error occurred while loading assigned interviews.')
    }
  }

  useEffect(() => {
    if (activeTab === 'interviews') {
      fetchInterviews()
    } else if (activeTab === 'interviewers') {
      fetchInterviewers()
    }
  }, [activeTab])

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

  // Generate next job code: JOB-year-number (e.g. JOB-2026-001)
  const getNextJobCode = async (): Promise<string> => {
    const year = new Date().getFullYear()
    const prefix = `JOB-${year}-`
    
    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('job_code')
        .like('job_code', `${prefix}%`)
        .order('job_code', { ascending: false })
        .limit(1)

      if (error) {
        console.error('Error fetching latest job code:', error)
        return `${prefix}001`
      }

      if (!data || data.length === 0) {
        return `${prefix}001`
      }

      const latestCode = data[0].job_code
      const parts = latestCode.split('-')
      const sequenceStr = parts[parts.length - 1]
      const nextSeq = parseInt(sequenceStr, 10) + 1
      const nextSeqStr = String(nextSeq).padStart(3, '0')
      
      return `${prefix}${nextSeqStr}`
    } catch (err) {
      console.error('Error in getNextJobCode:', err)
      return `${prefix}001`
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
      setNextJobCode(null)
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
              status: 'INVITED',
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
          <button
            onClick={() => setActiveTab('interviews')}
            style={activeTab === 'interviews' ? styles.tabActive : styles.tab}
          >
            <Calendar size={16} />
            <span>Interview Management</span>
          </button>
          <button
            onClick={() => setActiveTab('interviewers')}
            style={activeTab === 'interviewers' ? styles.tabActive : styles.tab}
          >
            <UserCheck size={16} />
            <span>Interviewer Management</span>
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
                                  {c.status === CANDIDATE_STATUS.APPROVED_FOR_INTERVIEW && (
                                    <button
                                      data-tooltip="Schedule Interview"
                                      onClick={() => {
                                        setSchedulingCandidate(c)
                                        setEditingInterview(null)
                                        setIsScheduleModalOpen(true)
                                      }}
                                      style={{
                                        ...styles.actionIconButtonSuccess,
                                        backgroundColor: 'rgba(5, 150, 105, 0.15)',
                                        color: '#059669',
                                        border: '1px solid rgba(5, 150, 105, 0.3)'
                                      }}
                                    >
                                      <Calendar size={16} />
                                    </button>
                                  )}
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
        ) : activeTab === 'jobs' ? (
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
                onClick={async () => {
                  setEditingJob(null)
                  setActionError(null)
                  setFormLoading(true)
                  try {
                    const nextCode = await getNextJobCode()
                    setNextJobCode(nextCode)
                    setIsFormOpen(true)
                  } catch (err: any) {
                    console.error('Error opening job form:', err)
                    setActionError(err.message || 'Failed to auto-generate next job code.')
                    setNextJobCode(`JOB-${new Date().getFullYear()}-001`)
                    setIsFormOpen(true)
                  } finally {
                    setFormLoading(false)
                  }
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
        ) : activeTab === 'interviews' ? (
          <section style={styles.jobsSection}>
            <div style={styles.jobsHeader}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>Interview Management Console</h2>
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0 0' }}>Schedule, reschedule, or cancel candidate interviews and review panel feedback</p>
              </div>
              <button
                onClick={() => {
                  setSchedulingCandidate(null)
                  setEditingInterview(null)
                  setIsScheduleModalOpen(true)
                }}
                style={styles.createBtn}
              >
                <Plus size={16} />
                <span>Schedule Interview</span>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', margin: '1rem 0' }}>
              <div style={styles.searchBarContainer}>
                <Search size={18} style={styles.searchIcon} />
                <input
                  type="text"
                  placeholder="Search by candidate name or job title..."
                  value={interviewSearchQuery}
                  onChange={(e) => setInterviewSearchQuery(e.target.value)}
                  style={styles.searchInput}
                />
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>Status Filter:</span>
                <select
                  value={interviewFilterStatus}
                  onChange={(e) => setInterviewFilterStatus(e.target.value)}
                  style={{ padding: '0.5rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', outline: 'none', backgroundColor: '#ffffff' }}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="UPCOMING">Upcoming / Scheduled</option>
                  <option value="TODAY">Today's Interviews</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="NO_SHOW">No Show</option>
                </select>
              </div>
            </div>

            {toastMessage && (
              <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 500 }}>
                <CheckCircle size={18} />
                <span>{toastMessage}</span>
              </div>
            )}

            {loadingInterviews ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>Loading interviews console...</div>
            ) : interviews.length === 0 ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', backgroundColor: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: '12px' }}>
                <Calendar size={40} style={{ color: '#94a3b8', marginBottom: '8px' }} />
                <h3>No Interviews Scheduled Yet</h3>
                <p>Approve candidate applications to enable interview scheduling or click 'Schedule Interview' above.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', marginTop: '1rem' }}>
                {interviews.filter(item => {
                  const intStatus = item.interview?.status || 'SCHEDULED'
                  const candidateName = item.candidate?.full_name || ''
                  const jobTitle = item.job?.job_title || ''
                  const matchesSearch = candidateName.toLowerCase().includes(interviewSearchQuery.toLowerCase()) || jobTitle.toLowerCase().includes(interviewSearchQuery.toLowerCase())
                  
                  if (!matchesSearch) return false
                  if (interviewFilterStatus === 'ALL') return true
                  if (interviewFilterStatus === 'UPCOMING') return intStatus === 'SCHEDULED' || intStatus === 'RESCHEDULED'
                  if (interviewFilterStatus === 'TODAY') {
                    const todayStr = new Date().toISOString().slice(0, 10)
                    const dateStr = new Date(item.interview?.scheduled_date).toISOString().slice(0, 10)
                    return dateStr === todayStr
                  }
                  return intStatus === interviewFilterStatus
                }).map(item => {
                  const { interview: intObj, candidate: candObj, job: jobObj, panel: panelList } = item
                  const statusKey = (intObj?.status || 'SCHEDULED') as keyof typeof INTERVIEW_EVENT_STATUS
                  const styleConfig = INTERVIEW_EVENT_STATUS[statusKey] || INTERVIEW_EVENT_STATUS.SCHEDULED

                  const isCompleted = intObj?.status === 'COMPLETED'
                  const isCancelled = intObj?.status === 'CANCELLED'

                  return (
                    <div key={intObj.id} style={{
                      backgroundColor: '#ffffff',
                      border: `1px solid ${styleConfig.borderColor || '#e2e8f0'}`,
                      borderRadius: '12px',
                      padding: '1.25rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.85rem',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                            {candObj?.full_name || 'Candidate'}
                          </h3>
                          <p style={{ margin: '2px 0 0 0', fontSize: '0.825rem', color: '#64748b' }}>
                            {jobObj?.job_title || 'Position'} ({candObj?.candidate_code || 'ID'})
                          </p>
                        </div>
                        <span style={{
                          backgroundColor: styleConfig.bgColor,
                          color: styleConfig.color,
                          border: `1px solid ${styleConfig.borderColor}`,
                          padding: '4px 10px',
                          borderRadius: '20px',
                          fontSize: '0.75rem',
                          fontWeight: 700
                        }}>
                          {styleConfig.label}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.85rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.35rem', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                        <div><strong>Date & Time:</strong> {new Date(intObj.scheduled_date).toLocaleString()} ({intObj.duration_minutes} mins)</div>
                        <div><strong>Mode:</strong> {intObj.mode === 'ONLINE' ? '🎥 Online Video Call' : `🏢 In-Person (${intObj.location || 'Office'})`}</div>
                        {intObj.meeting_link && <div><strong>Link:</strong> <a href={intObj.meeting_link} target="_blank" rel="noreferrer" style={{ color: '#3b82f6' }}>Join Meeting</a></div>}
                        <div><strong>Panel Members:</strong> {panelList && panelList.length > 0 ? panelList.map((p: any) => p.interviewer?.full_name || p.interviewer?.email).join(', ') : 'Assigned Panel'}</div>
                      </div>

                      {intObj.notes && (
                        <div style={{ fontSize: '0.825rem', color: '#475569', fontStyle: 'italic' }}>
                          <strong>Notes:</strong> {intObj.notes}
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9' }}>
                        {!isCompleted && !isCancelled && (
                          <>
                            <button
                              onClick={() => {
                                setEditingInterview(item)
                                setSchedulingCandidate(candObj)
                                setIsScheduleModalOpen(true)
                              }}
                              style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Reschedule
                            </button>
                            <button
                              onClick={async () => {
                                if (!confirm('Mark candidate as NO_SHOW? This will reset candidate status to Approved for Interview.')) return
                                const { data: sessionData } = await supabase.auth.getSession()
                                const token = sessionData.session?.access_token
                                if (!token) return
                                const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
                                const res = await fetch(`${backendUrl}/api/hr/interviews/${intObj.id}/no-show`, {
                                  method: 'POST',
                                  headers: { Authorization: `Bearer ${token}` }
                                })
                                const resData = await res.json()
                                if (resData.error) alert(resData.error)
                                else {
                                  showToast('Candidate marked as NO_SHOW successfully.')
                                  fetchInterviews()
                                }
                              }}
                              style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#64748b', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                            >
                              No Show
                            </button>
                            <button
                              onClick={async () => {
                                const reason = prompt('Please enter cancellation reason:')
                                if (!reason) return
                                const { data: sessionData } = await supabase.auth.getSession()
                                const token = sessionData.session?.access_token
                                if (!token) return
                                const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
                                const res = await fetch(`${backendUrl}/api/hr/interviews/${intObj.id}`, {
                                  method: 'DELETE',
                                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                  body: JSON.stringify({ reason })
                                })
                                const resData = await res.json()
                                if (resData.error) alert(resData.error)
                                else {
                                  showToast('Interview cancelled successfully.')
                                  fetchInterviews()
                                }
                              }}
                              style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#fef2f2', color: '#ef4444', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Cancel
                            </button>
                          </>
                        )}

                        {isCompleted && (
                          <span style={{ fontSize: '0.8rem', color: '#10b981', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <CheckCircle size={14} /> Feedback Submitted & Locked
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        ) : (
          /* Interviewers Management Console Tab */
          <section style={styles.jobsSection}>
            <div style={styles.jobsHeader}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>Interviewer Directory</h2>
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0 0' }}>Invite, manage, and configure interviewer profiles and credentials.</p>
              </div>
              <button
                onClick={() => {
                  setSelectedInterviewer(null)
                  setIsInterviewerModalOpen(true)
                }}
                style={styles.createBtn}
              >
                <Plus size={16} />
                <span>Add Interviewer</span>
              </button>
            </div>

            {/* Search & Filters */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', margin: '1.25rem 0', alignItems: 'center' }}>
              <div style={{ ...styles.searchBarContainer, flex: 1, minWidth: '220px' }}>
                <Search size={18} style={styles.searchIcon} />
                <input
                  type="text"
                  placeholder="Search by Name..."
                  value={interviewerSearchQuery}
                  onChange={(e) => setInterviewerSearchQuery(e.target.value)}
                  style={styles.searchInput}
                />
              </div>
              <input
                type="text"
                placeholder="Filter by Department..."
                value={interviewerFilterDept}
                onChange={(e) => setInterviewerFilterDept(e.target.value)}
                style={{ padding: '0.6rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', outline: 'none', backgroundColor: '#ffffff', minWidth: '150px' }}
              />
              <input
                type="text"
                placeholder="Filter by Designation..."
                value={interviewerFilterDesignation}
                onChange={(e) => setInterviewerFilterDesignation(e.target.value)}
                style={{ padding: '0.6rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', outline: 'none', backgroundColor: '#ffffff', minWidth: '150px' }}
              />
              <input
                type="text"
                placeholder="Filter by Skills..."
                value={interviewerFilterSkills}
                onChange={(e) => setInterviewerFilterSkills(e.target.value)}
                style={{ padding: '0.6rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', outline: 'none', backgroundColor: '#ffffff', minWidth: '150px' }}
              />
            </div>

            {toastMessage && (
              <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 500 }}>
                <CheckCircle size={18} />
                <span>{toastMessage}</span>
              </div>
            )}

            {loadingInterviewers ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>Loading interviewer directory...</div>
            ) : interviewers.length === 0 ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', backgroundColor: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: '12px' }}>
                <Users size={40} style={{ color: '#94a3b8', marginBottom: '8px' }} />
                <h3>No Interviewers Added Yet</h3>
                <p>Click 'Add Interviewer' to invite panel members to the recruitment portal.</p>
              </div>
            ) : (
              <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' as const }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Name</th>
                      <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Department</th>
                      <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Designation</th>
                      <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Primary Skills</th>
                      <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>Upcoming Interviews</th>
                      <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>Status</th>
                      {!useTempPasswordOnboarding && (
                        <>
                          <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>Invitation</th>
                          <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>Invitation Sent</th>
                        </>
                      )}
                      <th style={{ padding: '14px 20px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>

                    </tr>
                  </thead>
                  <tbody>
                    {interviewers
                      .filter(i => {
                        const matchesName = !interviewerSearchQuery || (i.full_name && i.full_name.toLowerCase().includes(interviewerSearchQuery.toLowerCase()))
                        const matchesDept = !interviewerFilterDept || (i.department && i.department.toLowerCase().includes(interviewerFilterDept.toLowerCase()))
                        const matchesDesig = !interviewerFilterDesignation || (i.designation && i.designation.toLowerCase().includes(interviewerFilterDesignation.toLowerCase()))
                        const matchesSkills = !interviewerFilterSkills || (i.skills && i.skills.toLowerCase().includes(interviewerFilterSkills.toLowerCase()))
                        return matchesName && matchesDept && matchesDesig && matchesSkills
                      })
                      .map((item) => {
                        const isAccepted = item.invitation_status === 'ACCEPTED'
                        const isExpired = item.invitation_status === 'EXPIRED'
                        const isActive = item.is_active

                        return (
                          <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.full_name}</div>
                            </td>
                            <td style={{ padding: '14px 20px', color: '#334155', fontWeight: 500 }}>{item.department}</td>
                            <td style={{ padding: '14px 20px', color: '#334155' }}>{item.designation}</td>
                            <td style={{ padding: '14px 20px' }}>
                              {item.skills ? (
                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                  {item.skills.split(',').map((skill: string, index: number) => (
                                    <span key={index} style={{ padding: '3px 8px', backgroundColor: '#f1f5f9', color: '#475569', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 500 }}>
                                      {skill.trim()}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span style={{ color: '#94a3b8', fontSize: '0.825rem', fontStyle: 'italic' }}>None specified</span>
                              )}
                            </td>
                            <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                              <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '12px', backgroundColor: item.activeInterviewsCount > 0 ? 'rgba(79, 91, 213, 0.08)' : '#f1f5f9', color: item.activeInterviewsCount > 0 ? '#4F5BD5' : '#64748b', fontSize: '0.82rem', fontWeight: 700 }}>
                                {item.activeInterviewsCount}
                              </span>
                            </td>
                            <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: '12px', backgroundColor: isActive ? '#ecfdf5' : '#fef2f2', color: isActive ? '#10b981' : '#ef4444', fontSize: '0.78rem', fontWeight: 700 }}>
                                {isActive ? 'Active' : 'Disabled'}
                              </span>
                            </td>
                            {!useTempPasswordOnboarding && (
                              <>
                                <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: '12px', backgroundColor: isAccepted ? '#eff6ff' : (isExpired ? '#fef2f2' : '#fefaf0'), color: isAccepted ? '#3b82f6' : (isExpired ? '#ef4444' : '#f59e0b'), fontSize: '0.78rem', fontWeight: 700 }}>
                                    {item.invitation_status || 'PENDING'}
                                  </span>
                                </td>
                                <td style={{ padding: '14px 20px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                                  {item.invitation_sent_at ? new Date(item.invitation_sent_at).toLocaleDateString('en-US', {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric'
                                  }) : '—'}
                                </td>
                              </>
                            )}
                            <td style={{ padding: '14px 20px', textAlign: 'right' }}>

                              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                                <button
                                  onClick={() => handleViewAssignedInterviews(item)}
                                  style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                                  title="View Assigned Interviews"
                                >
                                  Interviews
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedInterviewer(item)
                                    setIsInterviewerModalOpen(true)
                                  }}
                                  style={{ padding: '5px', borderRadius: '6px', border: 'none', backgroundColor: '#f1f5f9', color: '#475569', cursor: 'pointer' }}
                                  title="Edit Profile"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  onClick={() => handleToggleInterviewerStatus(item.id)}
                                  style={{ padding: '5px', borderRadius: '6px', border: 'none', backgroundColor: isActive ? '#fef2f2' : '#ecfdf5', color: isActive ? '#ef4444' : '#10b981', cursor: 'pointer' }}
                                  title={isActive ? 'Disable Account' : 'Enable Account'}
                                >
                                  <Power size={14} />
                                </button>
                                {!useTempPasswordOnboarding && (
                                  <button
                                    onClick={() => handleResendInterviewerInvite(item.id)}
                                    disabled={isAccepted}
                                    style={{ padding: '5px', borderRadius: '6px', border: 'none', backgroundColor: isAccepted ? '#f1f5f9' : '#fffbeb', color: isAccepted ? '#94a3b8' : '#f59e0b', cursor: isAccepted ? 'not-allowed' : 'pointer' }}
                                    title={isAccepted ? 'Invitation already accepted' : 'Resend Invitation'}
                                  >
                                    <RefreshCw size={14} />
                                  </button>
                                )}

                                <button
                                  onClick={() => handleSendInterviewerReset(item.id)}
                                  style={{ padding: '5px', borderRadius: '6px', border: 'none', backgroundColor: '#f0fdf4', color: '#10b981', cursor: 'pointer' }}
                                  title="Send Password Reset Email"
                                >
                                  <Mail size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Schedule / Edit Interview Modal */}
      {isScheduleModalOpen && (
        <ScheduleInterviewModal
          isOpen={isScheduleModalOpen}
          onClose={() => {
            setIsScheduleModalOpen(false)
            setSchedulingCandidate(null)
            setEditingInterview(null)
          }}
          candidate={schedulingCandidate}
          existingInterview={editingInterview}
          onSuccess={() => {
            showToast(editingInterview ? 'Interview rescheduled successfully.' : 'Interview scheduled successfully.')
            fetchInterviews()
            fetchCandidates()
          }}
        />
      )}

      {/* CRUD Job Form Modal */}
      {isFormOpen && (
        <JobForm
          title={editingJob ? 'Edit Job Opening' : 'Launch New Job Opening'}
          initialData={editingJob || (nextJobCode ? { job_code: nextJobCode } : null)}
          onSubmit={handleFormSubmit}
          onCancel={() => {
            setIsFormOpen(false)
            setEditingJob(null)
            setNextJobCode(null)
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
          onClose={() => {
            setViewingCandidate(null)
            fetchCandidates()
          }}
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

      {/* Interviewer Form Modal */}
      {isInterviewerModalOpen && (
        <InterviewerFormModal
          isOpen={isInterviewerModalOpen}
          onClose={() => {
            setIsInterviewerModalOpen(false)
            setSelectedInterviewer(null)
          }}
          onSave={() => {
            showToast(selectedInterviewer ? 'Interviewer details updated.' : 'Interviewer invited successfully.')
            fetchInterviewers()
          }}
          interviewer={selectedInterviewer}
        />
      )}

      {/* Assigned Interviews Detail Modal */}
      {assignedInterviewsModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '20px' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', width: '100%', maxWidth: '600px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid #f1f5f9' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>Assigned Interviews — {assignedInterviewerName}</h3>
                {assignedInterviewerEmail && (
                  <p style={{ fontSize: '0.825rem', color: '#64748b', margin: '4px 0 0 0', fontWeight: 500 }}>Email: {assignedInterviewerEmail}</p>
                )}
              </div>
              <button onClick={() => setAssignedInterviewsModalOpen(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex', alignItems: 'center', padding: '4px' }}>
                <X size={20} />
              </button>
            </header>
            <div style={{ padding: '24px', maxHeight: '400px', overflowY: 'auto' }}>
              {assignedInterviewsList.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                  <p style={{ margin: 0, fontSize: '0.95rem' }}>No interviews currently assigned to this interviewer.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {assignedInterviewsList.map((item) => {
                    const candName = item.candidates ? `${item.candidates.first_name} ${item.candidates.last_name}` : 'Unknown Candidate'
                    const jobTitle = item.jobs?.job_title || 'Unknown Position'
                    const dateStr = item.scheduled_date ? new Date(item.scheduled_date).toLocaleString() : 'Not set'
                    const statusBadgeBg = item.status === 'COMPLETED' ? '#ecfdf5' : (item.status === 'CANCELLED' || item.status === 'NO_SHOW' ? '#fef2f2' : '#eff6ff')
                    const statusBadgeColor = item.status === 'COMPLETED' ? '#10b981' : (item.status === 'CANCELLED' || item.status === 'NO_SHOW' ? '#ef4444' : '#3b82f6')

                    return (
                      <div key={item.id} style={{ padding: '16px', border: '1px solid #f1f5f9', backgroundColor: '#f8fafc', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.92rem' }}>{candName}</div>
                          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>Position: {jobTitle}</div>
                          <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '4px', fontWeight: 500 }}>Time: {dateStr}</div>
                        </div>
                        <span style={{ padding: '4px 10px', borderRadius: '9999px', backgroundColor: statusBadgeBg, color: statusBadgeColor, fontSize: '0.78rem', fontWeight: 700, border: '1px solid rgba(0,0,0,0.02)' }}>
                          {item.status}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <footer style={{ borderTop: '1px solid #f1f5f9', padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', backgroundColor: '#f8fafc' }}>
              <button onClick={() => setAssignedInterviewsModalOpen(false)} style={{ padding: '8px 16px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>
                Close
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
    border: '1px solid rgba(239, 68, 68, 0.3)',
    color: '#ef4444',
    padding: '0.6rem 1.2rem',
    borderRadius: '10px',
    cursor: 'pointer',
    fontWeight: 600,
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
