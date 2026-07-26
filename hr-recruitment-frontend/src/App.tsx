import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { useAuthStore } from './store/useAuthStore'
import { LoginPage } from './components/LoginPage'
import { HrDashboard } from './components/HrDashboard'
import { InterviewerDashboard } from './components/InterviewerDashboard'
import { CandidateDashboard } from './components/CandidateDashboard'
import { CandidateProfile } from './components/CandidateProfile'
import { CandidateDocuments } from './components/CandidateDocuments'
import { CandidateStatusAudit } from './components/CandidateStatusAudit'
import { CandidateRegisterPage } from './components/CandidateRegisterPage'
import { InterviewerRegisterInfo } from './components/InterviewerRegisterInfo'
import { ForgotPasswordPage } from './components/ForgotPasswordPage'
import { ResetPasswordPage } from './components/ResetPasswordPage'
import { Loader2 } from 'lucide-react'
import { USER_ROLES } from './constants/status'
import { useConfigStore } from './store/useConfigStore'
import './App.css'

function App() {
  const { user, role, loading, setAuth, clearAuth, setLoading } = useAuthStore()
  const fetchConfig = useConfigStore((state) => state.fetchConfig)

  useEffect(() => {
    fetchConfig()
  }, [fetchConfig])

  useEffect(() => {
    const THIRTY_MINUTES_MS = 30 * 60 * 1000


    // Check active session on mount — preserve valid sessions on reload (< 30 mins old)
    const initializeAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const loginTimeStr = localStorage.getItem('login_timestamp')
        const loginTime = loginTimeStr ? parseInt(loginTimeStr, 10) : 0
        const isSessionExpired = !loginTime || isNaN(loginTime) || (Date.now() - loginTime > THIRTY_MINUTES_MS)

        if (session?.user && !isSessionExpired) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id, role, is_password_change_required')
            .eq('auth_user_id', session.user.id)
            .maybeSingle()

          setAuth(session.user, profile?.role || null, profile?.id || null, !!profile?.is_password_change_required)
        } else {
          // Expiry or no active session: sign out cleanly
          localStorage.removeItem('login_timestamp')
          await supabase.auth.signOut()
          clearAuth()
        }
      } catch (err) {
        console.error('Error initializing authentication:', err)
        localStorage.removeItem('login_timestamp')
        clearAuth()
      } finally {
        setLoading(false)
      }
    }

    initializeAuth()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (session?.user) {
          if (event === 'SIGNED_IN' || !localStorage.getItem('login_timestamp')) {
            localStorage.setItem('login_timestamp', Date.now().toString())
          }
          const { data: profile } = await supabase
            .from('profiles')
            .select('id, role, is_password_change_required')
            .eq('auth_user_id', session.user.id)
            .maybeSingle()

          setAuth(session.user, profile?.role || null, profile?.id || null, !!profile?.is_password_change_required)
        } else {
          localStorage.removeItem('login_timestamp')
          clearAuth()
        }
        setLoading(false)
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [setAuth, clearAuth, setLoading])

  // Session timeout check (30 minutes after login)
  useEffect(() => {
    const THIRTY_MINUTES_MS = 30 * 60 * 1000

    const checkSessionTimeout = async () => {
      if (!user) return

      const loginTimeStr = localStorage.getItem('login_timestamp')
      if (loginTimeStr) {
        const loginTime = parseInt(loginTimeStr, 10)
        if (!isNaN(loginTime) && Date.now() - loginTime > THIRTY_MINUTES_MS) {
          console.log('Session expired (30 minutes elapsed). Logging out...')
          localStorage.removeItem('login_timestamp')
          await supabase.auth.signOut()
          clearAuth()
        }
      }
    }

    // Check immediately
    checkSessionTimeout()

    // Periodically check every 10 seconds
    const interval = setInterval(checkSessionTimeout, 10000)
    return () => clearInterval(interval)
  }, [user, clearAuth])

  const handleLogout = async () => {
    localStorage.removeItem('login_timestamp')
    await supabase.auth.signOut()
    clearAuth()
  }

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Initializing portal...</p>
      </div>
    )
  }

  // Determine if a valid role is present
  const upperRole = role?.toUpperCase() || ''
  const hasValidRole = Object.values(USER_ROLES).includes(upperRole as any)
  const isAuthRecoveryPath = window.location.pathname === '/forgot-password' || window.location.pathname === '/reset-password'

  // Fallback state if user is authenticated but does not have a valid role in profiles table
  if (user && !hasValidRole && !isAuthRecoveryPath) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.errorCard}>
          <h2 style={styles.errorTitle}>Access Denied</h2>
          <p style={styles.errorText}>
            Your account ({user.email}) is authenticated but does not have an active workspace role assigned yet (Current: {role || 'None'}).
          </p>
          <p style={styles.errorDesc}>
            Please request an HR admin or developer to configure your user profile role.
          </p>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  // Get current active redirect route
  const getHomeRoute = () => {
    if (upperRole === USER_ROLES.HR) return '/hr/dashboard'
    if (upperRole === USER_ROLES.INTERVIEWER) return '/interviewer/dashboard'
    return '/candidate/dashboard'
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Guest Routes: redirect to home dashboard if logged in */}
        <Route
          path="/"
          element={user ? <Navigate to={getHomeRoute()} replace /> : <LoginPage />}
        />
        <Route
          path="/signup"
          element={<Navigate to="/" replace />}
        />
        <Route
          path="/candidate/register"
          element={<CandidateRegisterPage />}
        />
        <Route
          path="/interviewer/register"
          element={<InterviewerRegisterInfo />}
        />
        <Route
          path="/forgot-password"
          element={<ForgotPasswordPage />}
        />
        <Route
          path="/reset-password"
          element={<ResetPasswordPage />}
        />

        {/* Dashboard Routes: Protected strictly by role */}
        <Route
          path="/hr/dashboard"
          element={
            user && upperRole === USER_ROLES.HR ? (
              <HrDashboard />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/interviewer/dashboard"
          element={
            user && upperRole === USER_ROLES.INTERVIEWER ? (
              <InterviewerDashboard />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/candidate/dashboard"
          element={
            user && upperRole === USER_ROLES.CANDIDATE ? (
              <CandidateDashboard />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/candidate/profile"
          element={
            user && upperRole === USER_ROLES.CANDIDATE ? (
              <CandidateProfile />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/candidate/documents"
          element={
            user && upperRole === USER_ROLES.CANDIDATE ? (
              <CandidateDocuments />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/candidate/status"
          element={
            user && upperRole === USER_ROLES.CANDIDATE ? (
              <CandidateStatusAudit />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />

        {/* Catch-all Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

const styles = {
  loadingContainer: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontFamily: 'Inter, system-ui, sans-serif',
    gap: '16px',
    padding: '24px',
    boxSizing: 'border-box' as const,
  },
  spinner: {
    color: '#7c3aed',
  },
  loadingText: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 500,
    color: '#334155',
  },
  errorCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '40px 32px',
    borderRadius: '24px',
    textAlign: 'center' as const,
    maxWidth: '480px',
    width: '100%',
    boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.1)',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '16px',
  },
  errorTitle: {
    margin: 0,
    fontSize: '1.75rem',
    fontWeight: 700,
    color: '#ef4444',
  },
  errorText: {
    margin: 0,
    fontSize: '0.95rem',
    lineHeight: '1.5',
    color: '#334155',
  },
  errorDesc: {
    margin: 0,
    fontSize: '0.875rem',
    lineHeight: '1.5',
    color: '#64748b',
  },
  logoutBtn: {
    marginTop: '8px',
    padding: '12px 24px',
    backgroundColor: '#ef4444',
    color: '#ffffff',
    border: 'none',
    borderRadius: '12px',
    fontSize: '0.95rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
}

export default App
