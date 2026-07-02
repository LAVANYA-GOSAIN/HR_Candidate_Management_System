import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Key, Eye, EyeOff, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react'

interface ResetFormValues {
  password: string
  confirmPassword: string
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  
  // State for session check
  const [verifyingSession, setVerifyingSession] = useState(true)
  const [isRecoveryValid, setIsRecoveryValid] = useState(false)
  const [sessionError, setSessionError] = useState<string | null>(null)

  // Form states
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors }
  } = useForm<ResetFormValues>({
    defaultValues: {
      password: '',
      confirmPassword: ''
    }
  })

  // 1. Verify recovery session
  useEffect(() => {
    let active = true

    // Check if recovery event is triggered
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryValid(true)
        setVerifyingSession(false)
      }
    })

    // Check if session is already present or set via redirect hash
    const checkSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession()
        
        if (!active) return

        if (error) {
          setSessionError(error.message)
          setVerifyingSession(false)
          return
        }

        // Supabase sets session on hash redirect. We double-check if hash contains recovery metadata
        const hash = window.location.hash
        const isRecoveryHash = hash.includes('type=recovery') || hash.includes('access_token=')
        
        if (session || isRecoveryHash) {
          setIsRecoveryValid(true)
        } else {
          setSessionError('No active recovery session was found. Your link may be invalid or expired.')
        }
      } catch (err) {
        console.error('Session check error:', err)
        if (active) {
          setSessionError('Failed to verify recovery session.')
        }
      } finally {
        if (active) {
          setVerifyingSession(false)
        }
      }
    }

    checkSession()

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const onSubmit = async (values: ResetFormValues) => {
    setSubmitting(true)
    setErrorMsg(null)
    setSuccess(false)

    try {
      // 2. Perform password update
      const { error } = await supabase.auth.updateUser({
        password: values.password
      })

      if (error) {
        throw error
      }

      setSuccess(true)

      // 3. Clear/Sign out the recovery session so they must log in with the new credentials
      await supabase.auth.signOut()

      // Redirect to login after 3 seconds
      setTimeout(() => {
        navigate('/', { replace: true })
      }, 3000)

    } catch (err: any) {
      console.error('Password reset update error:', err)
      setErrorMsg(err.message || 'Failed to update password. Please try again.')
      setSubmitting(false)
    }
  }

  // Verification Screen
  if (verifyingSession) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Verifying recovery session...</p>
      </div>
    )
  }

  // Error / Invalid Session Screen
  if (sessionError && !isRecoveryValid) {
    return (
      <main style={styles.page}>
        <div style={styles.card}>
          <AlertTriangle size={48} style={styles.errorIcon} />
          <h2 style={styles.title}>Session Invalid</h2>
          <p style={styles.errorText}>{sessionError}</p>
          <p style={styles.errorSubtext}>
            Password reset links are single-use and expire quickly. Please request a new recovery link.
          </p>
          <button onClick={() => navigate('/forgot-password')} style={styles.actionBtn}>
            Request New Link
          </button>
        </div>
      </main>
    )
  }

  return (
    <main style={styles.page}>
      <div style={styles.card}>
        {success ? (
          <div style={styles.successWrapper}>
            <CheckCircle2 size={64} style={styles.successIcon} />
            <h2 style={styles.title}>Password Reset Successfully</h2>
            <p style={styles.successText}>
              Your password has been successfully updated. Redirecting to login page...
            </p>
            <div className="progress-bar-container" style={styles.progressBarContainer}>
              <div className="progress-bar-fill" style={styles.progressBarFill} />
            </div>
          </div>
        ) : (
          <>
            <div style={styles.header}>
              <Key size={40} style={styles.icon} />
              <h1 style={styles.title}>Reset Password</h1>
              <p style={styles.subtitle}>
                Choose a new secure password for your account. Minimum 6 characters.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} style={styles.form}>
              <div style={styles.fieldGroup}>
                <label htmlFor="password" style={styles.label}>
                  New Password
                </label>
                <div style={styles.passwordField}>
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
                {errors.password && <p style={styles.errorText}>{errors.password.message}</p>}
              </div>

              <div style={styles.fieldGroup}>
                <label htmlFor="confirmPassword" style={styles.label}>
                  Confirm New Password
                </label>
                <div style={styles.passwordField}>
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
                  <p style={styles.errorText}>{errors.confirmPassword.message}</p>
                )}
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
                    <span>Resetting Password...</span>
                  </span>
                ) : (
                  'UPDATE PASSWORD'
                )}
              </button>
            </form>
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
    @keyframes progress {
      0% { width: 0%; }
      100% { width: 100%; }
    }
    .spinner {
      animation: spin 1s linear infinite;
    }
    .progress-bar-fill {
      animation: progress 3s linear forwards;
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
  errorText: {
    margin: '4px 0 0 0',
    fontSize: '0.8rem',
    color: '#ef4444',
    textAlign: 'left' as const,
  },
  errorIcon: {
    color: '#ef4444',
  },
  errorSubtext: {
    fontSize: '0.9rem',
    lineHeight: '1.6',
    color: '#64748b',
    margin: 0,
    textAlign: 'center' as const,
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
  progressBarContainer: {
    width: '100%',
    maxWidth: '240px',
    height: '4px',
    backgroundColor: '#e2e8f0',
    borderRadius: '2px',
    overflow: 'hidden',
    marginTop: '8px',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#10b981',
    width: '0%',
  },
  actionBtn: {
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
