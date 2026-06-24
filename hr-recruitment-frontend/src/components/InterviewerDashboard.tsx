import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import { LogOut, ClipboardList, CheckCircle, Clock } from 'lucide-react'

export function InterviewerDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  return (
    <div className="dashboard-layout" style={styles.container}>
      <header style={styles.header}>
        <div style={styles.logoSec}>
          <div style={styles.avatar}>INT</div>
          <div>
            <h1 style={styles.title}>Interviewer Workspace</h1>
            <p style={styles.subtitle}>Welcome back, {user?.email ?? 'Interviewer'}</p>
          </div>
        </div>
        <button onClick={handleLogout} style={styles.logoutBtn} aria-label="Sign Out">
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </header>

      <main style={styles.main}>
        <section style={styles.statsGrid}>
          <div style={styles.card}>
            <ClipboardList size={24} style={{ color: '#8b5cf6' }} />
            <h3>3 Scheduled</h3>
            <p>Interviews waiting</p>
          </div>
          <div style={styles.card}>
            <Clock size={24} style={{ color: '#3b82f6' }} />
            <h3>1 In Progress</h3>
            <p>Evaluation pending</p>
          </div>
          <div style={styles.card}>
            <CheckCircle size={24} style={{ color: '#10b981' }} />
            <h3>8 Completed</h3>
            <p>Feedback submitted</p>
          </div>
        </section>

        <section style={styles.placeholderSec}>
          <h2>Interview Evaluation Workspace</h2>
          <p>
            You can review candidate files, enter evaluation remarks, and mark candidates as accepted/rejected.
            Full interview submission dashboard will be implemented in the next phase.
          </p>
        </section>
      </main>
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
    flexDirection: 'column' as const,
    gap: '2rem',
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
    flexDirection: 'column' as const,
    gap: '0.5rem',
    boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.03)',
  },
  placeholderSec: {
    backgroundColor: '#ffffff',
    border: '1px dashed #cbd5e1',
    borderRadius: '12px',
    padding: '3rem',
    textAlign: 'center' as const,
    color: '#475569',
    maxWidth: '600px',
    margin: '2rem auto 0 auto',
  },
}
