import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import { INTERVIEW_EVENT_STATUS } from '../constants/status'
import { ChangePasswordOverlay } from './ChangePasswordOverlay'
import {
  LogOut,
  ClipboardList,
  CheckCircle,
  Clock,
  Calendar,
  FileText,
  User,
  Star,
  Lock,
  X,
  AlertCircle,
  Download
} from 'lucide-react'

type SubTab = 'TODAY' | 'UPCOMING' | 'COMPLETED'

export function InterviewerDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const isPasswordChangeRequired = useAuthStore((state) => state.isPasswordChangeRequired)
  const profileId = useAuthStore((state) => state.profileId)
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const [activeSubTab, setActiveSubTab] = useState<SubTab>('TODAY')
  const [interviews, setInterviews] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedInterview, setSelectedInterview] = useState<any | null>(null)
  const [fullName, setFullName] = useState('')

  if (isPasswordChangeRequired) {
    return <ChangePasswordOverlay />
  }
  
  // Feedback Form state
  const [technicalScore, setTechnicalScore] = useState(4)
  const [communicationScore, setCommunicationScore] = useState(4)
  const [problemSolvingScore, setProblemSolvingScore] = useState(4)
  const [cultureScore, setCultureScore] = useState(4)
  const [recommendation, setRecommendation] = useState('HIRE')
  const [feedbackText, setFeedbackText] = useState('')
  
  const [submittingFeedback, setSubmittingFeedback] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [toastMsg, setToastMsg] = useState('')

  const calculatedOverallScore = Math.round((technicalScore + communicationScore + problemSolvingScore + cultureScore) / 4)

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 4000)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  const fetchAssignedInterviews = async () => {
    setLoading(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      
      if (!token) return

      // Load full name of interviewer
      if (profileId) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', profileId)
          .maybeSingle()
        if (profile?.full_name) {
          setFullName(profile.full_name)
        }
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const res = await fetch(`${backendUrl}/api/interviewer/interviews`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.success && data.interviews) {
        setInterviews(data.interviews)
      }
    } catch (err) {
      console.error('Error fetching interviewer interviews:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAssignedInterviews()
  }, [profileId])

  const openEvaluationModal = (item: any) => {
    setSelectedInterview(item)
    setErrorMsg('')
    
    // Check if interviewer already submitted feedback
    const fb = item.feedback
    if (fb) {
      setTechnicalScore(fb.technical_score || 4)
      setCommunicationScore(fb.communication_score || 4)
      setProblemSolvingScore(fb.problem_solving_score || 4)
      setCultureScore(fb.culture_score || 4)
      setRecommendation(fb.recommendation || 'HIRE')
      setFeedbackText(fb.feedback || '')
    } else {
      setTechnicalScore(4)
      setCommunicationScore(4)
      setProblemSolvingScore(4)
      setCultureScore(4)
      setRecommendation('HIRE')
      setFeedbackText('')
    }
  }

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedInterview) return
    setErrorMsg('')

    if (!feedbackText.trim()) {
      setErrorMsg('Please enter detailed feedback evaluation comments.')
      return
    }

    setSubmittingFeedback(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) {
        setErrorMsg('Authentication missing.')
        setSubmittingFeedback(false)
        return
      }

      const payload = {
        technical_score: technicalScore,
        communication_score: communicationScore,
        problem_solving_score: problemSolvingScore,
        culture_score: cultureScore,
        overall_score: calculatedOverallScore,
        recommendation,
        feedback: feedbackText.trim()
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const res = await fetch(`${backendUrl}/api/interviewer/interviews/${selectedInterview.interview.id}/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      })

      const data = await res.json()
      if (!res.ok || data.error) {
        setErrorMsg(data.error || 'Failed to submit feedback.')
        setSubmittingFeedback(false)
        return
      }

      setSubmittingFeedback(false)
      setSelectedInterview(null)
      showToast('Feedback submitted successfully.')
      fetchAssignedInterviews()
    } catch (err: any) {
      console.error('Error submitting feedback:', err)
      setErrorMsg('Server connection error.')
      setSubmittingFeedback(false)
    }
  }

  // Filtered lists
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const todayInterviews = interviews.filter(item => {
    if (!item.interview?.scheduled_date) return false;
    try {
      const d = new Date(item.interview.scheduled_date);
      if (isNaN(d.getTime())) return false;
      const localYear = d.getFullYear();
      const localMonth = String(d.getMonth() + 1).padStart(2, '0');
      const localDay = String(d.getDate()).padStart(2, '0');
      const dStr = `${localYear}-${localMonth}-${localDay}`;
      const isCompleted = item.interview?.status === 'COMPLETED' || Boolean(item.feedback);
      const isCancelled = item.interview?.status === 'CANCELLED';
      // Include SCHEDULED and RESCHEDULED in today/past if not cancelled/completed
      return dStr <= todayStr && !isCompleted && !isCancelled;
    } catch (e) {
      return false;
    }
  })

  const upcomingInterviews = interviews.filter(item => {
    if (!item.interview?.scheduled_date) return false;
    try {
      const d = new Date(item.interview.scheduled_date);
      if (isNaN(d.getTime())) return false;
      const localYear = d.getFullYear();
      const localMonth = String(d.getMonth() + 1).padStart(2, '0');
      const localDay = String(d.getDate()).padStart(2, '0');
      const dStr = `${localYear}-${localMonth}-${localDay}`;
      const isCompleted = item.interview?.status === 'COMPLETED' || Boolean(item.feedback);
      const isCancelled = item.interview?.status === 'CANCELLED';
      return dStr > todayStr && !isCompleted && !isCancelled;
    } catch (e) {
      return false;
    }
  })

  const completedInterviews = interviews.filter(item => {
    return item.interview?.status === 'COMPLETED' || Boolean(item.feedback);
  })

  const displayedInterviews = activeSubTab === 'TODAY' 
    ? todayInterviews 
    : activeSubTab === 'UPCOMING' 
      ? upcomingInterviews 
      : completedInterviews

  return (
    <div className="dashboard-layout" style={styles.container}>
      <header style={styles.header}>
        <div style={styles.logoSec}>
          <div style={styles.avatar}>INT</div>
          <div>
            <h1 style={styles.title}>Interviewer Evaluation Workspace</h1>
            <p style={styles.subtitle}>Welcome, {fullName || user?.email}</p>
          </div>
        </div>
        <button onClick={handleLogout} style={styles.logoutBtn} aria-label="Sign Out">
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </header>

      <main style={styles.main}>
        {/* Toast */}
        {toastMsg && (
          <div style={styles.toastBox}>
            <CheckCircle size={18} />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Stats Section */}
        <section style={styles.statsGrid}>
          <div style={styles.card}>
            <Clock size={24} style={{ color: '#3b82f6' }} />
            <h3>{todayInterviews.length} Scheduled Today</h3>
            <p>Interviews set for today</p>
          </div>
          <div style={styles.card}>
            <ClipboardList size={24} style={{ color: '#8b5cf6' }} />
            <h3>{upcomingInterviews.length} Upcoming</h3>
            <p>Future assigned interviews</p>
          </div>
          <div style={styles.card}>
            <CheckCircle size={24} style={{ color: '#10b981' }} />
            <h3>{completedInterviews.length} Completed</h3>
            <p>Evaluations submitted</p>
          </div>
        </section>

        {/* Console Workspace */}
        <section style={styles.workspaceSec}>
          <div style={styles.subTabGroup}>
            <button
              onClick={() => setActiveSubTab('TODAY')}
              style={activeSubTab === 'TODAY' ? styles.subTabActive : styles.subTab}
            >
              <Clock size={16} />
              <span>Today's Interviews ({todayInterviews.length})</span>
            </button>
            <button
              onClick={() => setActiveSubTab('UPCOMING')}
              style={activeSubTab === 'UPCOMING' ? styles.subTabActive : styles.subTab}
            >
              <Calendar size={16} />
              <span>Upcoming ({upcomingInterviews.length})</span>
            </button>
            <button
              onClick={() => setActiveSubTab('COMPLETED')}
              style={activeSubTab === 'COMPLETED' ? styles.subTabActive : styles.subTab}
            >
              <CheckCircle size={16} />
              <span>Completed ({completedInterviews.length})</span>
            </button>
          </div>

          {loading ? (
            <div style={styles.loadingBox}>Loading assigned interviews...</div>
          ) : displayedInterviews.length === 0 ? (
            <div style={styles.emptyBox}>
              <Calendar size={40} style={{ color: '#94a3b8', marginBottom: '8px' }} />
              <h3>No Interviews in this Category</h3>
              <p>When HR assigns you to an interview panel, candidates will appear here.</p>
            </div>
          ) : (
            <div style={styles.interviewGrid}>
              {displayedInterviews.map((item) => {
                const { interview: intObj, candidate: candObj, job: jobObj, feedback: fbObj } = item
                const isSubmitted = Boolean(fbObj) || intObj?.status === 'COMPLETED'
                const statusKey = (intObj?.status || 'SCHEDULED') as keyof typeof INTERVIEW_EVENT_STATUS
                const styleConfig = INTERVIEW_EVENT_STATUS[statusKey] || INTERVIEW_EVENT_STATUS.SCHEDULED

                return (
                  <div key={intObj.id} style={styles.interviewCard}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                          {candObj?.full_name || 'Candidate'}
                        </h3>
                        <p style={{ margin: '2px 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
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

                    <div style={styles.infoBox}>
                      <div><strong>Date & Time:</strong> {new Date(intObj.scheduled_date).toLocaleString()} ({intObj.duration_minutes} mins)</div>
                      <div><strong>Mode:</strong> {intObj.mode === 'ONLINE' ? '🎥 Online Call' : `🏢 In-Person (${intObj.location || 'Office'})`}</div>
                      {intObj.meeting_link && (
                        <div><strong>Meeting Link:</strong> <a href={intObj.meeting_link} target="_blank" rel="noreferrer" style={{ color: '#3b82f6' }}>Join Video Call</a></div>
                      )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                      {isSubmitted ? (
                        <span style={{ fontSize: '0.825rem', color: '#10b981', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Lock size={14} /> Evaluation Submitted ({fbObj?.recommendation})
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.825rem', color: '#f59e0b', fontWeight: 600 }}>
                          Evaluation Pending
                        </span>
                      )}

                      <button
                        onClick={() => openEvaluationModal(item)}
                        style={isSubmitted ? styles.viewBtn : styles.evaluateBtn}
                      >
                        {isSubmitted ? 'View Feedback' : 'Open Evaluation'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </main>

      {/* Evaluation & Candidate Profile Modal */}
      {selectedInterview && (
        <div style={styles.overlay}>
          <div style={styles.modalContainer}>
            <header style={styles.modalHeader}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#0f172a' }}>
                  Candidate Evaluation & Feedback Form
                </h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.88rem', color: '#475569' }}>
                  Candidate: <strong>{selectedInterview.candidate?.full_name}</strong> ({selectedInterview.candidate?.email})
                </p>
              </div>
              <button onClick={() => setSelectedInterview(null)} style={styles.closeBtn}>
                <X size={20} />
              </button>
            </header>

            {errorMsg && (
              <div style={styles.errorBox}>
                <AlertCircle size={18} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div style={styles.modalGrid}>
              {/* Left Column: Candidate Files & Verification Overview */}
              <div style={styles.candidateDetailsCol}>
                <h3 style={{ fontSize: '1rem', margin: '0 0 0.75rem 0', color: '#1e293b' }}>
                  <User size={16} style={{ display: 'inline', marginRight: '6px' }} />
                  Candidate Background & Documents
                </h3>

                <div style={styles.detailRow}>
                  <strong>Candidate Code:</strong> {selectedInterview.candidate?.candidate_code}
                </div>
                <div style={styles.detailRow}>
                  <strong>Phone:</strong> {selectedInterview.candidate?.phone_number || 'N/A'}
                </div>
                <div style={styles.detailRow}>
                  <strong>Total Experience:</strong> {selectedInterview.candidate?.total_experience_years || 0} Years
                </div>
                <div style={styles.detailRow}>
                  <strong>AI Verification Status:</strong> {selectedInterview.candidate?.status === 'AI_VERIFIED' || selectedInterview.candidate?.status === 'UNDER_REVIEW' || selectedInterview.candidate?.status === 'APPROVED_FOR_INTERVIEW' || selectedInterview.candidate?.status === 'INTERVIEW_SCHEDULED' || selectedInterview.candidate?.status === 'INTERVIEW_COMPLETED' ? '✅ AI Verification Passed' : 'Pending AI Check'}
                </div>

                {selectedInterview.candidate?.resume_url && (
                  <div style={{ marginTop: '1rem' }}>
                    <a
                      href={selectedInterview.candidate.resume_url}
                      target="_blank"
                      rel="noreferrer"
                      style={styles.downloadBtn}
                    >
                      <Download size={14} />
                      <span>View Uploaded Resume PDF</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Right Column: Interactive Evaluation Feedback Form */}
              <div style={styles.feedbackFormCol}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ fontSize: '1rem', margin: 0, color: '#1e293b' }}>
                    <FileText size={16} style={{ display: 'inline', marginRight: '6px' }} />
                    Interviewer Scoring Form
                  </h3>
                  {Boolean(selectedInterview.feedback) && (
                    <span style={styles.lockedBadge}>
                      <Lock size={12} /> Feedback Locked
                    </span>
                  )}
                </div>

                <form onSubmit={handleFeedbackSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={styles.scoreRow}>
                    <label style={styles.scoreLabel}>Technical Competency (1-5)</label>
                    <select
                      value={technicalScore}
                      onChange={(e) => setTechnicalScore(Number(e.target.value))}
                      disabled={Boolean(selectedInterview.feedback)}
                      style={styles.scoreSelect}
                    >
                      {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} - {n === 1 ? 'Poor' : n === 5 ? 'Excellent' : 'Good'}</option>)}
                    </select>
                  </div>

                  <div style={styles.scoreRow}>
                    <label style={styles.scoreLabel}>Communication Skills (1-5)</label>
                    <select
                      value={communicationScore}
                      onChange={(e) => setCommunicationScore(Number(e.target.value))}
                      disabled={Boolean(selectedInterview.feedback)}
                      style={styles.scoreSelect}
                    >
                      {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} - {n === 1 ? 'Poor' : n === 5 ? 'Excellent' : 'Good'}</option>)}
                    </select>
                  </div>

                  <div style={styles.scoreRow}>
                    <label style={styles.scoreLabel}>Problem Solving (1-5)</label>
                    <select
                      value={problemSolvingScore}
                      onChange={(e) => setProblemSolvingScore(Number(e.target.value))}
                      disabled={Boolean(selectedInterview.feedback)}
                      style={styles.scoreSelect}
                    >
                      {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} - {n === 1 ? 'Poor' : n === 5 ? 'Excellent' : 'Good'}</option>)}
                    </select>
                  </div>

                  <div style={styles.scoreRow}>
                    <label style={styles.scoreLabel}>Culture & Value Fit (1-5)</label>
                    <select
                      value={cultureScore}
                      onChange={(e) => setCultureScore(Number(e.target.value))}
                      disabled={Boolean(selectedInterview.feedback)}
                      style={styles.scoreSelect}
                    >
                      {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} - {n === 1 ? 'Poor' : n === 5 ? 'Excellent' : 'Good'}</option>)}
                    </select>
                  </div>

                  <div style={styles.calculatedOverallBox}>
                    <span>Calculated Overall Score:</span>
                    <strong style={{ fontSize: '1.1rem', color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Star size={16} fill="#3b82f6" /> {calculatedOverallScore} / 5
                    </strong>
                  </div>

                  <div>
                    <label style={styles.scoreLabel}>Advisory Recommendation</label>
                    <select
                      value={recommendation}
                      onChange={(e) => setRecommendation(e.target.value)}
                      disabled={Boolean(selectedInterview.feedback)}
                      style={styles.selectInput}
                    >
                      <option value="STRONG_HIRE">🌟 Strong Hire</option>
                      <option value="HIRE">✅ Hire</option>
                      <option value="HOLD">⏸ Hold / Further Round Required</option>
                      <option value="REJECT">❌ Reject (Advisory Recommendation)</option>
                    </select>
                  </div>

                  <div>
                    <label style={styles.scoreLabel}>Detailed Interview Comments & Notes</label>
                    <textarea
                      rows={4}
                      placeholder="Enter detailed evaluation notes regarding technical skills, project experience..."
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      readOnly={Boolean(selectedInterview.feedback)}
                      style={styles.textareaInput}
                      required
                    />
                  </div>

                  {!Boolean(selectedInterview.feedback) && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedInterview(null)}
                        style={styles.cancelBtn}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submittingFeedback}
                        style={styles.submitBtn}
                      >
                        {submittingFeedback ? 'Submitting...' : 'Submit Evaluation Feedback'}
                      </button>
                    </div>
                  )}
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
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
    backgroundColor: '#8b5cf6',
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
  logoutBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#334155',
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: 500,
    transition: 'all 0.2s',
  },
  main: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2rem',
  },
  toastBox: {
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
    color: '#166534',
    padding: '0.75rem 1rem',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    fontWeight: 600,
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '1.5rem',
  },
  card: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '1.5rem',
    borderRadius: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.03)',
  },
  workspaceSec: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    padding: '1.5rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.5rem',
  },
  subTabGroup: {
    display: 'flex',
    gap: '0.75rem',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '0.75rem',
  },
  subTab: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    border: '1px solid transparent',
    backgroundColor: 'transparent',
    color: '#64748b',
    fontWeight: 600,
    cursor: 'pointer',
  },
  subTabActive: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    border: '1px solid #8b5cf6',
    backgroundColor: 'rgba(139, 92, 246, 0.08)',
    color: '#8b5cf6',
    fontWeight: 700,
    cursor: 'pointer',
  },
  loadingBox: {
    padding: '3rem',
    textAlign: 'center',
    color: '#64748b',
  },
  emptyBox: {
    padding: '3rem',
    textAlign: 'center',
    color: '#64748b',
    backgroundColor: '#f8fafc',
    borderRadius: '12px',
    border: '1px dashed #cbd5e1',
  },
  interviewGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
    gap: '1.25rem',
  },
  interviewCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    padding: '1.25rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
  },
  infoBox: {
    backgroundColor: '#f8fafc',
    padding: '0.75rem',
    borderRadius: '8px',
    fontSize: '0.85rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.35rem',
  },
  evaluateBtn: {
    padding: '0.5rem 1rem',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#8b5cf6',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.85rem',
    cursor: 'pointer',
  },
  viewBtn: {
    padding: '0.5rem 1rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#334155',
    fontWeight: 600,
    fontSize: '0.85rem',
    cursor: 'pointer',
  },
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '1rem',
  },
  modalContainer: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    maxWidth: '900px',
    width: '100%',
    maxHeight: '90vh',
    overflowY: 'auto',
    padding: '1.5rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.2rem',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #f1f5f9',
    paddingBottom: '1rem',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#64748b',
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '6px',
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#991b1b',
    borderRadius: '8px',
    padding: '0.75rem 1rem',
    fontSize: '0.85rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
  },
  modalGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
    gap: '1.5rem',
  },
  candidateDetailsCol: {
    backgroundColor: '#f8fafc',
    padding: '1.25rem',
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.65rem',
  },
  detailRow: {
    fontSize: '0.875rem',
    color: '#334155',
  },
  downloadBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.5rem 1rem',
    borderRadius: '8px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#3b82f6',
    fontWeight: 600,
    fontSize: '0.85rem',
    textDecoration: 'none',
  },
  feedbackFormCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
  },
  lockedBadge: {
    backgroundColor: '#f0fdf4',
    color: '#166534',
    border: '1px solid #bbf7d0',
    padding: '4px 8px',
    borderRadius: '6px',
    fontSize: '0.75rem',
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
  scoreRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scoreLabel: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#334155',
  },
  scoreSelect: {
    padding: '0.4rem 0.75rem',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    fontSize: '0.85rem',
    outline: 'none',
  },
  calculatedOverallBox: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(59, 130, 246, 0.05)',
    border: '1px solid rgba(59, 130, 246, 0.2)',
    padding: '0.75rem 1rem',
    borderRadius: '8px',
    fontSize: '0.9rem',
    fontWeight: 600,
    color: '#1e3a8a',
  },
  selectInput: {
    width: '100%',
    padding: '0.6rem 0.85rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '0.9rem',
    outline: 'none',
  },
  textareaInput: {
    width: '100%',
    padding: '0.6rem 0.85rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '0.88rem',
    outline: 'none',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  },
  cancelBtn: {
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#475569',
    fontWeight: 600,
    fontSize: '0.88rem',
    cursor: 'pointer',
  },
  submitBtn: {
    padding: '0.6rem 1.4rem',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#8b5cf6',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.88rem',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)',
  },
}
