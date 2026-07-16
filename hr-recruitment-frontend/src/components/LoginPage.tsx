import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Loader2, Eye, EyeOff } from 'lucide-react'
import { useAuthStore } from '../store/useAuthStore'
import { USER_ROLES } from '../constants/status'

interface LoginFormValues {
  email: string
  password: string
}

export function LoginPage() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((state) => state.setAuth)
  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<LoginFormValues>({
    defaultValues: {
      email: '',
      password: ''
    }
  })

  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const onSubmit = async (values: LoginFormValues) => {
    setLoading(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      // 1. Sign in using Supabase Auth
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password
      })

      if (error) {
        throw new Error(error.message)
      }

      if (!data?.user) {
        throw new Error('No user data returned from authentication.')
      }

      // 2. Fetch the user's role from the profiles table
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('auth_user_id', data.user.id)
        .maybeSingle()

      if (profileError) {
        console.error('Profile fetch error:', profileError)
        throw new Error('Error retrieving user profile role.')
      }

      if (!profile || !profile.role) {
        throw new Error('No role defined for this user account.')
      }

      const userRole = profile.role.toUpperCase()

      // 3. Set Zustand state immediately
      setAuth(data.user, profile.role, profile.id)
      setSuccessMessage('Login successful! Redirecting...')

      // 4. Redirect automatically based on user's database role
      if (userRole === USER_ROLES.HR) {
        navigate('/hr/dashboard', { replace: true })
      } else if (userRole === USER_ROLES.INTERVIEWER) {
        navigate('/interviewer/dashboard', { replace: true })
      } else if (userRole === USER_ROLES.CANDIDATE) {
        navigate('/candidate/dashboard', { replace: true })
      } else {
        throw new Error(`Unknown account role: ${profile.role}`)
      }

    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred during login. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page" style={styles.page}>
      <div className="login-container">
        {/* Left white panel with form */}
        <section className="login-left-panel" style={styles.leftPanel}>
          <h1 style={styles.title}>SIGN IN</h1>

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

            <div style={styles.fieldGroup}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                <label htmlFor="password" style={styles.label}>
                  Password
                </label>
                <Link to="/forgot-password" style={styles.forgotLink}>Forgot your password?</Link>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  style={{ ...styles.input, paddingRight: '48px' }}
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
                  onClick={() => setShowPassword(prev => !prev)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '4px',
                    outline: 'none',
                  }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <p style={styles.errorText}>{errors.password.message}</p>}
            </div>

            {errorMessage && <div style={styles.alertError}>{errorMessage}</div>}
            {successMessage && <div style={styles.alertSuccess}>{successMessage}</div>}

            <button type="submit" disabled={loading} style={styles.submitBtn}>
              {loading ? (
                <span style={styles.btnContent}>
                  <Loader2 size={18} className="spinner" style={styles.spinner} />
                  <span>Signing in...</span>
                </span>
              ) : (
                'SIGN IN'
              )}
            </button>
          </form>
        </section>

        {/* Right Indigo/Navy panel with Welcome message */}
        <section className="login-right-panel" style={styles.rightPanel}>
          <div style={styles.rightContent}>
            <h2 style={styles.rightHeading}>Welcome Back!</h2>
            <p style={styles.rightSubtext}>
              Access your centralized workspace to oversee open job positions, manage candidate listings, trigger smart credential verifications, and evaluate scheduled interviews.
            </p>
            <button
              type="button"
              onClick={() => navigate('/signup')}
              style={styles.signUpBtn}
            >
              SIGN UP (HR ONLY)
            </button>
          </div>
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
    .spinner {
      animation: spin 1s linear infinite;
    }
    .login-container {
      display: grid;
      grid-template-columns: 1.1fr 1fr;
      width: min(980px, 95vw);
      min-height: 600px;
      background: #ffffff;
      border-radius: 24px;
      overflow: hidden;
      box-shadow: 0 30px 60px -15px rgba(15, 23, 42, 0.08);
      border: 1px solid #e2e8f0;
      z-index: 10;
    }
    @media (max-width: 900px) {
      .login-container {
        grid-template-columns: 1fr;
        min-height: auto;
      }
      .login-right-panel {
        display: none !important;
      }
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
    backgroundColor: '#ffffff',
    position: 'relative' as const,
    overflow: 'hidden',
    fontFamily: "'Inter', sans-serif",
  },
  leftPanel: {
    backgroundColor: '#ffffff',
    padding: '48px 44px',
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'center',
  },
  title: {
    fontSize: '2.4rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: '0 0 32px 0',
    fontFamily: "'Fraunces', serif",
    textAlign: 'center' as const,
  },
  form: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px',
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    width: '100%',
  },
  label: {
    fontSize: '0.85rem',
    fontWeight: 700,
    color: '#334155',
    textAlign: 'left' as const,
  },
  forgotLink: {
    fontSize: '0.825rem',
    color: '#64748b',
    textDecoration: 'none',
    fontWeight: 500,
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
    padding: '12px 16px',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    border: '1px solid rgba(239, 68, 68, 0.15)',
    borderRadius: '8px',
    color: '#ef4444',
    fontSize: '0.875rem',
    lineHeight: '1.4',
    textAlign: 'left' as const,
  },
  alertSuccess: {
    padding: '12px 16px',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    border: '1px solid rgba(16, 185, 129, 0.15)',
    borderRadius: '8px',
    color: '#10b981',
    fontSize: '0.875rem',
    lineHeight: '1.4',
    textAlign: 'left' as const,
  },
  submitBtn: {
    marginTop: '8px',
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
  spinner: {
    color: '#ffffff',
  },
  rightPanel: {
    background: 'linear-gradient(135deg, #4F5BD5 0%, #1e1b4b 100%)',
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'center',
    alignItems: 'center',
    padding: '48px 44px',
    textAlign: 'center' as const,
    color: '#ffffff',
  },
  rightContent: {
    maxWidth: '380px',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '24px',
  },
  rightHeading: {
    fontSize: '2.6rem',
    fontWeight: 700,
    margin: 0,
    fontFamily: "'Fraunces', serif",
  },
  rightSubtext: {
    fontSize: '0.95rem',
    lineHeight: '1.65',
    color: 'rgba(255, 255, 255, 0.85)',
    margin: 0,
    fontWeight: 400,
  },
  signUpBtn: {
    padding: '12px 28px',
    backgroundColor: 'transparent',
    border: '2px solid #ffffff',
    color: '#ffffff',
    borderRadius: '8px',
    fontSize: '0.9rem',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
}
