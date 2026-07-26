import { useNavigate } from 'react-router-dom'
import { UserPlus, AlertCircle } from 'lucide-react'

export function InterviewerRegisterInfo() {
  const navigate = useNavigate()

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#f8fafc',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '24px',
      fontFamily: 'Inter, sans-serif'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        width: '100%',
        maxWidth: '560px',
        boxShadow: '0 10px 15px -3px rgba(0,0,0,0.05), 0 4px 6px -2px rgba(0,0,0,0.05)',
        padding: '40px',
        textAlign: 'center'
      }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          backgroundColor: '#eff6ff',
          color: '#3b82f6',
          marginBottom: '24px'
        }}>
          <UserPlus size={32} />
        </div>

        <h2 style={{
          fontSize: '1.75rem',
          fontWeight: 800,
          color: '#0f172a',
          margin: '0 0 12px 0',
          letterSpacing: '-0.025em'
        }}>
          Interviewer Accounts
        </h2>

        <p style={{
          fontSize: '1rem',
          color: '#475569',
          lineHeight: '1.6',
          margin: '0 0 24px 0'
        }}>
          To maintain portal security, interviewer accounts cannot be created via self-registration.
          An HR administrator must create your account and send an invitation.
        </p>

        <div style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fca5a5',
          borderRadius: '12px',
          padding: '16px',
          display: 'flex',
          gap: '12px',
          textAlign: 'left',
          marginBottom: '28px'
        }}>
          <AlertCircle size={20} style={{ color: '#ef4444', flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: '#991b1b' }}>
              Are you an Interviewer?
            </h4>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#7f1d1d', lineHeight: '1.4' }}>
              Please request the recruitment coordinator or HR administrator to invite you through the <strong>HR Recruitment Dashboard &gt; Interviewers</strong> panel.
            </p>
          </div>
        </div>

        <div style={{
          borderTop: '1px solid #e2e8f0',
          paddingTop: '24px',
          textAlign: 'left',
          fontSize: '0.9rem',
          color: '#64748b',
          lineHeight: '1.5'
        }}>
          <p style={{ margin: '0 0 12px 0', fontWeight: 600, color: '#334155' }}>
            Verification Requirements
          </p>
          <p style={{ margin: '0 0 12px 0' }}>
            When registering, you will receive an invitation email with a confirmation link. The key fields required for a complete profile include:
          </p>
          <ul style={{ margin: '0 0 20px 0', paddingLeft: '20px' }}>
            <li style={{ marginBottom: '6px' }}><strong>Authentication Email</strong> (used for logging in and system updates)</li>
            <li style={{ marginBottom: '6px' }}><strong>Full Name</strong> (displays on your dashboard and evaluations)</li>
            <li style={{ marginBottom: '6px' }}><strong>Designation &amp; Department</strong> (classifies your recruitment domain)</li>
            <li><strong>Skills</strong> (assists HR in selecting interview panel slots matching candidate technologies)</li>
          </ul>

          <div style={{
            display: 'flex',
            justifyContent: 'center',
            marginTop: '2rem',
            gap: '1.25rem'
          }}>
            <button
              onClick={() => navigate('/login')}
              style={{
                background: '#4F5BD5',
                color: '#ffffff',
                border: 'none',
                padding: '12px 28px',
                borderRadius: '8px',
                fontSize: '0.95rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: '0 4px 6px -1px rgba(79, 91, 213, 0.2)'
              }}
            >
              Sign In to Your Account
            </button>
            <button
              onClick={() => navigate('/')}
              style={{
                background: 'transparent',
                color: '#475569',
                border: '1px solid #cbd5e1',
                padding: '12px 28px',
                borderRadius: '8px',
                fontSize: '0.95rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
