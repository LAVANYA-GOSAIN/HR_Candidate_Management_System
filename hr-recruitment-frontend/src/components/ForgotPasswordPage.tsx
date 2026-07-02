import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Mail, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react'

interface ForgotFormValues {
  email: string
}

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<ForgotFormValues>({
    defaultValues: {
      email: ''
    }
  })

  const onSubmit = async (values: ForgotFormValues) => {
    setSubmitting(true)
    setErrorMsg(null)
    setSuccess(false)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: `${window.location.origin}/reset-password`
      })

      if (error) {
        throw error
      }

      setSuccess(true)
    } catch (err: any) {
      console.error('Password reset request error:', err)
      setErrorMsg(err.message || 'Failed to send password recovery email. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main style={styles.page}>
      <div style={styles.card}>
        {success ? (
          <div style={styles.successWrapper}>
            <CheckCircle2 size={64} style={styles.successIcon} />
            <h2 style={styles.title}>Recovery Email Sent</h2>
            <p style={styles.successText}>
              We have sent a secure password reset link to your email. Please check your inbox and spam folders.
            </p>
            <button onClick={() => navigate('/')} style={styles.redirectBtn}>
              Back to Login
            </button>
          </div>
        ) : (
          <>
            <div style={styles.header}>
              <Mail size={40} style={styles.icon} />
              <h1 style={styles.title}>Forgot Password</h1>
              <p style={styles.subtitle}>
                Enter your registered email address and we'll send you a link to reset your password.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} style={styles.form}>
              <div style={styles.fieldGroup}>
                <label htmlFor="email" style={styles.label}>
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="name@company.com"
                  style={styles.input}
                  {...register('email', {
                    required: 'Email address is required',
                    pattern: {
                      value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                      message: 'Please enter a valid email address'
                    }
                  })}
                />
                {errors.email && <p style={styles.errorText}>{errors.email.message}</p>}
              </div>

              {errorMsg && (
                <div style={styles.alertError}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button type="submit" disabled={submitting} style={styles.submitBtn}>
                {submitting ? (
                  <span style={styles.btnContent}>
                    <Loader2 size={18} className="spinner" style={styles.spinnerIcon} />
                    <span>Sending Link...</span>
                  </span>
                ) : (
                  'SEND RESET LINK'
                )}
              </button>
            </form>

            <div style={styles.footer}>
              <Link to="/" style={styles.backLink}>
                Remember your password? Login
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  )
}

// Inject fonts and keyframes dynamically if not present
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
  `
  document.head.appendChild(styleSheet)
}

const styles = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    backgroundColor: '#f8fafc',
    fontFamily: "'Inter', sans-serif",
  },
  card: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '48px 36px',
    borderRadius: '24px',
    maxWidth: '440px',
    width: '100%',
    boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.02)',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '24px',
    boxSizing: 'border-box' as const,
  },
  header: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    textAlign: 'center' as const,
    gap: '12px',
  },
  icon: {
    color: '#4F5BD5',
  },
  title: {
    fontSize: '2rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0,
    fontFamily: "'Fraunces', serif",
  },
  subtitle: {
    fontSize: '0.9rem',
    lineHeight: '1.5',
    color: '#64748b',
    margin: 0,
  },
  form: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '20px',
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '6px',
    width: '100%',
  },
  label: {
    fontSize: '0.85rem',
    fontWeight: 700,
    color: '#334155',
    textAlign: 'left' as const,
  },
  input: {
    width: '100%',
    padding: '12px 16px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    fontSize: '0.95rem',
    color: '#0f172a',
    outline: 'none',
    boxSizing: 'border-box' as const,
    transition: 'border-color 0.2s ease',
  },
  errorText: {
    margin: '4px 0 0 0',
    fontSize: '0.8rem',
    color: '#ef4444',
    textAlign: 'left' as const,
  },
  alertError: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 16px',
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    border: '1px solid rgba(239, 68, 68, 0.15)',
    borderRadius: '8px',
    color: '#ef4444',
    fontSize: '0.875rem',
    lineHeight: '1.4',
    textAlign: 'left' as const,
  },
  submitBtn: {
    padding: '14px',
    backgroundColor: '#4F5BD5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.95rem',
    fontWeight: 700,
    cursor: 'pointer',
    letterSpacing: '0.5px',
    transition: 'background-color 0.2s ease',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
  },
  spinnerIcon: {
    color: '#ffffff',
  },
  footer: {
    textAlign: 'center' as const,
  },
  backLink: {
    fontSize: '0.875rem',
    color: '#4F5BD5',
    textDecoration: 'none',
    fontWeight: 600,
  },
  successWrapper: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    textAlign: 'center' as const,
    gap: '16px',
  },
  successIcon: {
    color: '#10b981',
  },
  successText: {
    fontSize: '0.95rem',
    lineHeight: '1.65',
    color: '#475569',
    margin: 0,
  },
  redirectBtn: {
    padding: '12px 24px',
    backgroundColor: '#4F5BD5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.9rem',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'background-color 0.2s ease',
  },
}
