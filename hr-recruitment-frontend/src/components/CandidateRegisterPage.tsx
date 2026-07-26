import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, Loader2, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'

interface RegisterFormValues {
  password: string
  confirmPassword: string
}

export function CandidateRegisterPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors }
  } = useForm<RegisterFormValues>({
    defaultValues: {
      password: '',
      confirmPassword: ''
    }
  })

  // Component States
  const [verifying, setVerifying] = useState(true)
  const [candidateInfo, setCandidateInfo] = useState<{ email: string; firstName: string; lastName: string } | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Verify invitation token on mount
  useEffect(() => {
    const verifyInvitation = async () => {
      // Clear any existing active session to prevent session pollution (e.g. logged in HR recruiter)
      try {
        await supabase.auth.signOut()
        useAuthStore.getState().clearAuth()
      } catch (err) {
        console.error('Error clearing active session:', err)
      }

      if (!token) {
        setErrorMessage('Invalid invitation link. No token was provided.')
        setVerifying(false)
        return
      }

      try {
        const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050';
        const response = await fetch(`${backendUrl}/api/invite/verify?token=${encodeURIComponent(token)}`)
        const data = await response.json()

        if (!response.ok || !data.valid) {
          setErrorMessage(data.message || 'Invitation is invalid or has expired.')
        } else {
          setCandidateInfo({
            email: data.email,
            firstName: data.firstName,
            lastName: data.lastName
          })
        }
      } catch (err) {
        console.error('Error verifying token:', err)
        setErrorMessage('Failed to connect to verification server. Please check your internet connection and try again.')
      } finally {
        setVerifying(false)
      }
    }

    verifyInvitation()
  }, [token])

  // Form submission handler
  const onSubmit = async (values: RegisterFormValues) => {
    if (!token) return
    setSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050';
      const response = await fetch(`${backendUrl}/api/invite/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          token,
          password: values.password
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to complete registration.')
      }

      setSuccessMessage('Registration successful! Redirecting to login page...')
      
      // Redirect to login page after 3 seconds
      setTimeout(() => {
        navigate('/', { replace: true })
      }, 3000)

    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred during registration. Please try again.')
      setSubmitting(false)
    }
  }

  // Loading Screen
  if (verifying) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Verifying your invitation...</p>
      </div>
    )
  }

  // Error/Invalid Token Screen
  if (errorMessage && !candidateInfo && !successMessage) {
    return (
      <main className="register-page" style={styles.page}>
        <div style={styles.errorCard}>
          <AlertTriangle size={48} style={styles.errorIcon} />
          <h2 style={styles.errorTitle}>Invitation Verification Failed</h2>
          <p style={styles.errorText}>{errorMessage}</p>
          <button onClick={() => navigate('/')} style={styles.loginRedirectBtn}>
            Go to Login
          </button>
        </div>
      </main>
    )
  }

  const candidateFullName = candidateInfo
    ? `${candidateInfo.firstName} ${candidateInfo.lastName}`
    : ''

  return (
    <main className="register-page" style={styles.page}>
      <div className="register-container">
        {/* Left Visual Banner */}
        <section className="register-left-panel" style={styles.leftPanel}>
          <div style={styles.leftContent}>
            <span style={styles.heroBadge}>
              <ShieldCheck size={18} /> Candidate Workspace
            </span>
            <h2 style={styles.leftHeading}>Register Your Account</h2>
            <p style={styles.leftSubtext}>
              Set up your secure password to access your candidate recruitment dashboard. Complete interviews, upload credentials, and review evaluations easily.
            </p>
          </div>
        </section>

        {/* Right Registration Form */}
        <section className="register-right-panel" style={styles.rightPanel}>
          <h1 style={styles.title}>Candidate Portal Registration</h1>

          {successMessage ? (
            <div style={styles.successWrapper}>
              <CheckCircle2 size={64} style={styles.successIcon} />
              <h3 style={styles.successTitle}>Account Registered!</h3>
              <p style={styles.successText}>{successMessage}</p>
              <div className="progress-bar-container" style={styles.progressBarContainer}>
                <div className="progress-bar-fill" style={styles.progressBarFill} />
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} style={styles.form}>
              <div style={styles.fieldGroup}>
                <label style={styles.label}>Full Name</label>
                <input
                  type="text"
                  value={candidateFullName}
                  readOnly
                  disabled
                  style={styles.disabledInput}
                />
              </div>

              <div style={styles.fieldGroup}>
                <label style={styles.label}>Email Address</label>
                <input
                  type="email"
                  value={candidateInfo?.email || ''}
                  readOnly
                  disabled
                  style={styles.disabledInput}
                />
              </div>

              <div style={styles.fieldGroup}>
                <label htmlFor="password" style={styles.label}>
                  Create Password
                </label>
                <div className="password-field" style={styles.passwordField}>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="At least 6 characters"
                    style={styles.input}
                    {...register('password', {
                      required: 'Password is required',
                      minLength: {
                        value: 6,
                        message: 'Password must be at least 6 characters'
                      }
                    })}
                  />
                  <button
                    type="button"
                    style={styles.visibilityToggle}
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.password && <p style={styles.errorLabel}>{errors.password.message}</p>}
              </div>

              <div style={styles.fieldGroup}>
                <label htmlFor="confirmPassword" style={styles.label}>
                  Confirm Password
                </label>
                <div className="password-field" style={styles.passwordField}>
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="Confirm your password"
                    style={styles.input}
                    {...register('confirmPassword', {
                      required: 'Please confirm your password',
                      validate: (value) =>
                        value === watch('password') || 'Passwords must match'
                    })}
                  />
                  <button
                    type="button"
                    style={styles.visibilityToggle}
                    onClick={() => setShowConfirmPassword((current) => !current)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p style={styles.errorLabel}>{errors.confirmPassword.message}</p>
                )}
              </div>

              {errorMessage && <div style={styles.alertError}>{errorMessage}</div>}

              <button type="submit" disabled={submitting} style={styles.submitBtn}>
                {submitting ? (
                  <span style={styles.btnContent}>
                    <Loader2 size={18} className="spinner" style={styles.spinnerIcon} />
                    <span>Registering Account...</span>
                  </span>
                ) : (
                  'REGISTER ACCOUNT'
                )}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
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
    @keyframes progress {
      0% { width: 0%; }
      100% { width: 100%; }
    }
    .spinner {
      animation: spin 1s linear infinite;
    }
    .register-container {
      display: grid;
      grid-template-columns: 1fr 1.1fr;
      width: min(980px, 95vw);
      min-height: 620px;
      background: #ffffff;
      border-radius: 24px;
      overflow: hidden;
      box-shadow: 0 30px 60px -15px rgba(15, 23, 42, 0.08);
      border: 1px solid #e2e8f0;
      z-index: 10;
    }
    .progress-bar-fill {
      animation: progress 3s linear forwards;
    }
    @media (max-width: 900px) {
      .register-container {
        grid-template-columns: 1fr;
        min-height: auto;
      }
      .register-left-panel {
        display: none !important;
      }
    }
  `
  document.head.appendChild(styleSheet)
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
    fontFamily: "'Inter', sans-serif",
    gap: '16px',
    padding: '24px',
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
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    backgroundColor: '#ffffff',
    position: 'relative' as const,
    overflow: 'hidden',
    fontFamily: "'Inter', sans-serif",
  },
  leftPanel: {
    background: 'linear-gradient(135deg, #4F5BD5 0%, #1e1b4b 100%)',
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'center',
    alignItems: 'center',
    padding: '48px 44px',
    textAlign: 'center' as const,
    color: '#ffffff',
  },
  leftContent: {
    maxWidth: '380px',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '24px',
  },
  heroBadge: {
    color: '#a5f3fc',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.08em',
    background: 'rgba(165, 243, 252, 0.15)',
    border: '1px solid rgba(165, 243, 252, 0.3)',
    borderRadius: '999px',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    fontSize: '0.75rem',
    fontWeight: 700,
    display: 'inline-flex',
  },
  leftHeading: {
    fontSize: '2.6rem',
    fontWeight: 700,
    margin: 0,
    fontFamily: "'Fraunces', serif",
    lineHeight: '1.1',
  },
  leftSubtext: {
    fontSize: '0.95rem',
    lineHeight: '1.65',
    color: 'rgba(255, 255, 255, 0.85)',
    margin: 0,
    fontWeight: 400,
  },
  rightPanel: {
    backgroundColor: '#ffffff',
    padding: '48px 44px',
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'center',
  },
  title: {
    fontSize: '2rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: '0 0 28px 0',
    fontFamily: "'Fraunces', serif",
    textAlign: 'center' as const,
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
  disabledInput: {
    width: '100%',
    padding: '12px 16px',
    backgroundColor: '#f1f5f9',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    fontSize: '0.95rem',
    color: '#475569',
    boxSizing: 'border-box' as const,
    cursor: 'not-allowed',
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
  passwordField: {
    position: 'relative' as const,
    display: 'flex',
    alignItems: 'center',
  },
  visibilityToggle: {
    background: 'none',
    border: 'none',
    position: 'absolute' as const,
    right: '16px',
    cursor: 'pointer',
    color: '#64748b',
    display: 'flex',
    alignItems: 'center',
    padding: 0,
  },
  errorLabel: {
    margin: '4px 0 0 0',
    fontSize: '0.8rem',
    color: '#ef4444',
    textAlign: 'left' as const,
  },
  alertError: {
    padding: '12px 16px',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    border: '1px solid rgba(239, 68, 68, 0.15)',
    borderRadius: '8px',
    color: '#ef4444',
    fontSize: '0.875rem',
    lineHeight: '1.4',
    textAlign: 'left' as const,
  },
  submitBtn: {
    marginTop: '12px',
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
  errorCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    padding: '48px 36px',
    borderRadius: '24px',
    textAlign: 'center' as const,
    maxWidth: '480px',
    width: '100%',
    boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.1)',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '20px',
  },
  errorIcon: {
    color: '#ef4444',
  },
  errorTitle: {
    margin: 0,
    fontSize: '1.6rem',
    fontWeight: 700,
    color: '#1e293b',
    fontFamily: "'Fraunces', serif",
  },
  errorText: {
    margin: 0,
    fontSize: '0.95rem',
    lineHeight: '1.6',
    color: '#475569',
  },
  loginRedirectBtn: {
    marginTop: '8px',
    padding: '12px 28px',
    backgroundColor: '#4F5BD5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.9rem',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'background-color 0.2s ease',
  },
  successWrapper: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    padding: '40px 20px',
    textAlign: 'center' as const,
  },
  successIcon: {
    color: '#10b981',
    marginBottom: '20px',
  },
  successTitle: {
    fontSize: '1.75rem',
    fontWeight: 700,
    color: '#1e293b',
    margin: '0 0 12px 0',
    fontFamily: "'Fraunces', serif",
  },
  successText: {
    margin: 0,
    fontSize: '0.95rem',
    lineHeight: '1.6',
    color: '#475569',
  },
  progressBarContainer: {
    width: '100%',
    maxWidth: '240px',
    height: '4px',
    backgroundColor: '#e2e8f0',
    borderRadius: '2px',
    overflow: 'hidden',
    marginTop: '24px',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#10b981',
    width: '0%',
  },
}
