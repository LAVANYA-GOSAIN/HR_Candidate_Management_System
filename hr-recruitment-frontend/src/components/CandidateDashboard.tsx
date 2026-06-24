import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import {
  LogOut,
  User,
  FileText,
  GraduationCap,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  AlertCircle,
  HelpCircle,
  LayoutDashboard
} from 'lucide-react'
import { CANDIDATE_STATUS_STYLES } from '../constants/status'

interface CandidateRecord {
  id: string
  first_name: string
  last_name: string
  email: string
  phone?: string
  dob?: string
  gender?: string
  address?: string
  nationality?: string
  marital_status?: string
  status: string
  candidate_code: string
}

export function CandidateDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const [loading, setLoading] = useState(true)
  const [candidate, setCandidate] = useState<CandidateRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Fetch candidate details on mount
  useEffect(() => {
    const fetchCandidateData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token

        if (!token) {
          setError('Authentication session not found. Please log in again.')
          setLoading(false)
          return
        }

        const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
        const response = await fetch(`${backendUrl}/api/candidate/profile`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || 'Failed to retrieve candidate information.')
        }

        setCandidate(data)
      } catch (err: any) {
        console.error('Error fetching candidate:', err)
        setError(err.message || 'Failed to retrieve candidate information.')
      } finally {
        setLoading(false)
      }
    }

    fetchCandidateData()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  // Completeness Calculation
  const getCompletenessDetails = () => {
    const basicFields = [
      'first_name',
      'last_name',
      'email',
      'phone',
      'dob',
      'gender',
      'address',
      'nationality',
      'marital_status'
    ] as const

    const filledFields = basicFields.filter(
      (field) => candidate && candidate[field] !== null && candidate[field] !== undefined && candidate[field] !== ''
    )

    const basicInfoScore = candidate
      ? Math.round((filledFields.length / basicFields.length) * 20)
      : 0

    const isBasicInfoComplete = basicInfoScore === 20

    const sections = [
      { name: 'Basic Information', score: basicInfoScore, maxScore: 20, complete: isBasicInfoComplete },
      { name: 'Profile Photo', score: 0, maxScore: 20, complete: false },
      { name: 'Resume', score: 0, maxScore: 20, complete: false },
      { name: 'Education', score: 0, maxScore: 20, complete: false },
      { name: 'Experience', score: 0, maxScore: 20, complete: false }
    ]

    const totalPercentage = sections.reduce((sum, sec) => sum + sec.score, 0)
    const missingSections = sections.filter((sec) => !sec.complete).map((sec) => sec.name)

    return {
      totalPercentage,
      missingSections,
      sections
    }
  }

  // Loading Screen
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Loading dashboard details...</p>
      </div>
    )
  }

  // Error Screen
  if (error || !candidate) {
    return (
      <div style={styles.errorContainer}>
        <div style={styles.errorCard}>
          <AlertCircle size={48} style={styles.errorIcon} />
          <h2 style={styles.errorTitle}>Account Setup Issue</h2>
          <p style={styles.errorText}>{error || 'Candidate profile not found.'}</p>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    )
  }

  const candidateName = [candidate.first_name, candidate.last_name].filter(Boolean).join(' ')
  const statusKey = (candidate.status || 'DRAFT') as keyof typeof CANDIDATE_STATUS_STYLES
  const statusBadge = CANDIDATE_STATUS_STYLES[statusKey] || {
    label: candidate.status || 'Draft',
    color: '#cbd5e1',
    bgColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(255,255,255,0.1)'
  }

  const { totalPercentage, missingSections } = getCompletenessDetails()

  return (
    <div className="dashboard-layout" style={styles.container}>
      {/* Left Sidebar Panel */}
      <aside style={styles.sidebar}>
        <div style={styles.sidebarBrand}>
          <div style={styles.avatar}>
            {candidate.first_name[0]}
            {candidate.last_name[0]}
          </div>
          <div>
            <h1 style={styles.sidebarTitle}>Candidate Portal</h1>
            <p style={styles.sidebarSubtitle}>{candidateName}</p>
          </div>
        </div>

        <nav style={styles.navGroup}>
          <div style={styles.navLinkActive}>
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </div>

          <div 
            onClick={() => navigate('/candidate/profile')}
            style={styles.navLink}
            className="nav-link-hover"
            title="Complete Profile"
          >
            <User size={18} />
            <span>Complete Profile</span>
          </div>

          <div style={styles.navLinkDisabled} title="Upload Resume (Coming Soon)">
            <FileText size={18} />
            <span>Upload Resume</span>
            <span style={styles.comingSoonTag}>Soon</span>
          </div>

          <div style={styles.navLinkDisabled} title="Education (Coming Soon)">
            <GraduationCap size={18} />
            <span>Education</span>
            <span style={styles.comingSoonTag}>Soon</span>
          </div>

          <div style={styles.navLinkDisabled} title="Experience (Coming Soon)">
            <Briefcase size={18} />
            <span>Experience</span>
            <span style={styles.comingSoonTag}>Soon</span>
          </div>

          <div style={styles.navLinkDisabled} title="Profile Photo (Coming Soon)">
            <Camera size={18} />
            <span>Profile Photo</span>
            <span style={styles.comingSoonTag}>Soon</span>
          </div>

          <div style={styles.navLinkDisabled} title="Application Status (Coming Soon)">
            <Clock size={18} />
            <span>Status Audit</span>
            <span style={styles.comingSoonTag}>Soon</span>
          </div>
        </nav>

        <button onClick={handleLogout} style={styles.logoutBtnSidebar}>
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </aside>

      {/* Right Content Panel */}
      <main style={styles.main}>
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            <h2 style={styles.welcomeText}>Welcome back, {candidate.first_name}!</h2>
            <p style={styles.headerSubtitle}>Logged in as: {user?.email}</p>
          </div>
        </header>

        {/* Dashboard Grid */}
        <div style={styles.dashboardGrid}>
          {/* Progress / Completion Card */}
          <div style={styles.card}>
            <div style={styles.cardHeader}>
              <h3 style={styles.cardTitle}>Profile Completeness</h3>
              <span style={styles.percentageVal}>{totalPercentage}%</span>
            </div>
            
            {/* Progress Bar */}
            <div style={styles.progressTrack}>
              <div 
                style={{ 
                  ...styles.progressFill, 
                  width: `${totalPercentage}%` 
                }} 
              />
            </div>

            {/* Checklist */}
            <div style={styles.checklistSection}>
              <h4 style={styles.checklistHeader}>Missing Requirements:</h4>
              <ul style={styles.checklist}>
                {missingSections.map((sec, index) => (
                  <li key={index} style={styles.checklistItem}>
                    <Clock size={14} style={{ color: '#f59e0b', flexShrink: 0 }} />
                    <span>{sec}</span>
                  </li>
                ))}
                {missingSections.length === 0 && (
                  <li style={styles.checklistItem}>
                    <CheckCircle2 size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                    <span>All sections completed!</span>
                  </li>
                )}
              </ul>
            </div>

            <button 
              onClick={() => navigate('/candidate/profile')}
              style={styles.actionBtn}
              className="action-btn-hover"
            >
              {totalPercentage === 100 ? 'Update Profile' : 'Complete Profile'}
            </button>
          </div>

          {/* Application Status Card */}
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Application Details</h3>
            <div style={styles.statusSection}>
              <div style={styles.statusRow}>
                <span style={styles.statusLabel}>Candidate Code:</span>
                <span style={styles.codeVal}>{candidate.candidate_code}</span>
              </div>
              <div style={styles.statusRow}>
                <span style={styles.statusLabel}>Status:</span>
                <span style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: statusBadge.color,
                  backgroundColor: statusBadge.bgColor,
                  border: `1px solid ${statusBadge.borderColor}`,
                  padding: '6px 12px',
                  borderRadius: '20px',
                  display: 'inline-block'
                }}>
                  {statusBadge.label}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Informational Panel */}
        <section style={styles.infoBanner}>
          <HelpCircle size={24} style={{ color: '#4F5BD5', flexShrink: 0 }} />
          <div>
            <h4 style={styles.infoTitle}>Registration Stage Completed</h4>
            <p style={styles.infoText}>
              Your base recruiter registration is complete. Additional modules (Resume parsing, Education, Experience upload, and Profile Photo capture) will be enabled by the HR recruiter in the subsequent stage.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

function Loader2({ size, className, style }: { size: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  )
}

// Inject fonts and grid class
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style')
  styleSheet.type = 'text/css'
  styleSheet.innerText = `
    @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300..900&family=Inter:wght@300..900&display=swap');
    
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .spinner {
      animation: spin 1s linear infinite;
    }
    .nav-link-hover {
      transition: all 0.2s;
    }
    .nav-link-hover:hover {
      background-color: rgba(79, 91, 213, 0.04) !important;
      color: #4F5BD5 !important;
    }
    .action-btn-hover {
      transition: all 0.2s;
    }
    .action-btn-hover:hover {
      background-color: #3b46b8 !important;
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(79, 91, 213, 0.2);
    }
    .action-btn-hover:active {
      transform: translateY(0);
    }
    @media (max-width: 900px) {
      .dashboard-layout {
        flex-direction: column !important;
      }
      aside {
        width: 100% !important;
        border-right: none !important;
        border-bottom: 1px solid #e2e8f0 !important;
        padding: 1.5rem !important;
        gap: 1.5rem !important;
      }
      main {
        padding: 1.5rem !important;
      }
    }
  `
  document.head.appendChild(styleSheet)
}

const styles = {
  container: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontFamily: "'Inter', sans-serif",
  },
  sidebar: {
    width: '280px',
    borderRight: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    padding: '2.5rem 1.5rem',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2.5rem',
    flexShrink: 0,
    boxSizing: 'border-box' as const,
  },
  sidebarBrand: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    textAlign: 'left' as const,
  },
  avatar: {
    width: '40px',
    height: '40px',
    borderRadius: '10px',
    backgroundColor: '#4F5BD5',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 'bold',
    fontSize: '0.9rem',
    color: '#ffffff',
    textTransform: 'uppercase' as const,
  },
  sidebarTitle: {
    fontSize: '1.2rem',
    margin: 0,
    fontWeight: 700,
    fontFamily: "'Fraunces', serif",
    color: '#0f172a',
  },
  sidebarSubtitle: {
    margin: '2px 0 0 0',
    color: '#64748b',
    fontSize: '0.8rem',
    fontWeight: 500,
  },
  navGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    flexGrow: 1,
  },
  navLinkActive: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    backgroundColor: 'rgba(79, 91, 213, 0.08)',
    color: '#4F5BD5',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    fontWeight: 600,
    cursor: 'default',
    textAlign: 'left' as const,
  },
  navLink: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    color: '#475569',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    fontWeight: 500,
    cursor: 'pointer',
    textAlign: 'left' as const,
  },
  navLinkDisabled: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    color: '#94a3b8',
    padding: '12px 16px',
    borderRadius: '10px',
    fontSize: '0.9rem',
    fontWeight: 500,
    cursor: 'not-allowed',
    position: 'relative' as const,
    textAlign: 'left' as const,
  },
  comingSoonTag: {
    position: 'absolute' as const,
    right: '12px',
    fontSize: '0.65rem',
    fontWeight: 600,
    color: '#94a3b8',
    backgroundColor: '#f1f5f9',
    padding: '2px 6px',
    borderRadius: '8px',
  },
  logoutBtnSidebar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#475569',
    padding: '0.75rem',
    borderRadius: '10px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.9rem',
    transition: 'all 0.2s',
    width: '100%',
  },
  main: {
    flexGrow: 1,
    padding: '2.5rem 3rem',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2.5rem',
    overflowY: 'auto' as const,
    boxSizing: 'border-box' as const,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '1.5rem',
    boxSizing: 'border-box' as const,
  },
  headerLeft: {
    textAlign: 'left' as const,
  },
  welcomeText: {
    margin: 0,
    fontSize: '1.8rem',
    fontWeight: 700,
    fontFamily: "'Fraunces', serif",
    color: '#0f172a',
  },
  headerSubtitle: {
    margin: '4px 0 0 0',
    color: '#64748b',
    fontSize: '0.9rem',
  },
  dashboardGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '2rem',
  },
  card: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '2rem',
    borderRadius: '16px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '1.5rem',
    boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.03)',
    textAlign: 'left' as const,
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    margin: 0,
    fontSize: '1.1rem',
    fontWeight: 700,
    color: '#0f172a',
  },
  percentageVal: {
    fontSize: '1.25rem',
    fontWeight: 700,
    color: '#4F5BD5',
  },
  progressTrack: {
    width: '100%',
    height: '8px',
    backgroundColor: '#f1f5f9',
    borderRadius: '4px',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#4F5BD5',
    borderRadius: '4px',
    transition: 'width 0.4s ease-out',
  },
  checklistSection: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
  },
  checklistHeader: {
    margin: 0,
    fontSize: '0.85rem',
    fontWeight: 700,
    color: '#64748b',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
  checklist: {
    margin: 0,
    padding: 0,
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
  },
  checklistItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '0.9rem',
    color: '#475569',
  },
  statusSection: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px',
    height: '100%',
    justifyContent: 'center',
  },
  statusRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #f1f5f9',
    paddingBottom: '12px',
  },
  statusLabel: {
    fontSize: '0.9rem',
    fontWeight: 500,
    color: '#64748b',
  },
  codeVal: {
    fontSize: '0.95rem',
    fontWeight: 700,
    fontFamily: 'Consolas, monospace',
    color: '#0f172a',
  },
  infoBanner: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '1.5rem',
    display: 'flex',
    gap: '16px',
    alignItems: 'flex-start',
    textAlign: 'left' as const,
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02)',
  },
  infoTitle: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 700,
    color: '#1e293b',
  },
  infoText: {
    margin: '4px 0 0 0',
    fontSize: '0.85rem',
    color: '#64748b',
    lineHeight: '1.5',
  },
  loadingContainer: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    gap: '16px',
  },
  spinner: {
    color: '#4F5BD5',
  },
  loadingText: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 500,
    color: '#334155',
  },
  errorContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    padding: '24px',
  },
  errorCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '40px 32px',
    borderRadius: '24px',
    textAlign: 'center' as const,
    maxWidth: '480px',
    width: '100%',
    boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.08)',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '16px',
  },
  errorIcon: {
    color: '#ef4444',
  },
  errorTitle: {
    margin: 0,
    fontSize: '1.5rem',
    fontWeight: 700,
    color: '#0f172a',
    fontFamily: "'Fraunces', serif",
  },
  errorText: {
    margin: 0,
    fontSize: '0.95rem',
    lineHeight: '1.5',
    color: '#475569',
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
  actionBtn: {
    padding: '10px 20px',
    backgroundColor: '#4F5BD5',
    border: 'none',
    borderRadius: '10px',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.9rem',
    cursor: 'pointer',
    transition: 'all 0.2s',
    marginTop: '12px',
    textAlign: 'center' as const,
    width: '100%',
    boxSizing: 'border-box' as const,
  },
}
