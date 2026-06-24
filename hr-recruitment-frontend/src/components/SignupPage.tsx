import { useState } from 'react'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Linkedin, ShieldCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import './SignupPage.css'

function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ marginRight: '8px' }}>
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.53-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-8.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.97-1.08 7.96-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.08 1.16-3.14 0-5.8-2.11-6.75-4.96H1.31v3.15C3.29 22.31 7.37 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.24a7.18 7.18 0 0 1 0-4.48V6.61H1.31a12 12 0 0 0 0 10.78l3.94-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.22 0 12 0 7.37 0 3.29 1.69 1.31 5.3l3.94 3.15c.95-2.85 3.61-4.95 6.75-4.95z"
      />
    </svg>
  )
}

interface SignupFormValues {
  fullName: string
  email: string
  company: string
  password: string
  confirmPassword: string
  terms: boolean
}

export function SignupPage() {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting }
  } = useForm<SignupFormValues>({
    mode: 'onTouched',
    defaultValues: {
      fullName: '',
      email: '',
      company: '',
      password: '',
      confirmPassword: '',
      terms: false
    }
  })

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [statusType, setStatusType] = useState<'success' | 'error' | null>(null)

  const onSubmit = async (values: SignupFormValues) => {
    setStatusMessage(null)
    setStatusType(null)

    await new Promise((resolve) => setTimeout(resolve, 800))

    if (values.password !== values.confirmPassword) {
      setStatusMessage('Passwords do not match.')
      setStatusType('error')
      return
    }

    setStatusMessage('Account created successfully. Check your email to verify.')
    setStatusType('success')
  }

  return (
    <div className="signup-shell">
      <motion.section
        className="signup-hero"
        initial={{ opacity: 0, x: -60 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      >
        <div className="hero-content">
          <span className="hero-badge">
            <ShieldCheck size={18} /> AI Recruiting
          </span>
          <h1>Build smarter hiring workflows with AI.</h1>
          <p>
            Launch candidate profiles, automate verification checks, and manage interviews with a premium AI recruiting experience.
          </p>
          <div className="hero-highlights">
            <div>
              <strong>Automated candidate vetting</strong>
              <span>Smart validations, resume parsing, and secured document uploads.</span>
            </div>
            <div>
              <strong>Interview-ready workflows</strong>
              <span>Assign reviewers, track statuses, and move candidates smoothly.</span>
            </div>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-glow" />
          <div className="hero-card">
            <div className="hero-card-header">AI Candidate Insights</div>
            <div className="hero-card-body">
              <div className="hero-stat">
                <span>86%</span>
                <small>AI match rate</small>
              </div>
              <div className="hero-stat">
                <span>12</span>
                <small>Live interviews</small>
              </div>
              <div className="hero-stat">
                <span>24h</span>
                <small>Avg review time</small>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      <motion.section
        className="signup-panel"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: 'easeOut', delay: 0.1 }}
      >
        <div className="panel-header">
          <div>
            <p className="panel-eyebrow">Welcome to the future of hiring</p>
            <h2>Create your recruiter account</h2>
          </div>
          <p className="panel-copy">
            Gain instant access to the candidate dashboard, verification tools, and interview workflows.
          </p>
        </div>

        <div className="social-grid">
          <button type="button" className="social-button google">
            <GoogleIcon size={18} /> Sign up with Google
          </button>
          <button type="button" className="social-button linkedin">
            <Linkedin size={18} /> Sign up with LinkedIn
          </button>
        </div>

        <div className="divider">
          <span>or sign up with email</span>
        </div>

        <form className="signup-form" onSubmit={handleSubmit(onSubmit)}>
          <label>
            Full Name
            <input
              type="text"
              placeholder="Jane Doe"
              {...register('fullName', { required: 'Full name is required' })}
            />
            {errors.fullName && <span className="field-error">{errors.fullName.message}</span>}
          </label>

          <label>
            Email Address
            <input
              type="email"
              placeholder="jane@example.com"
              {...register('email', {
                required: 'Email is required',
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: 'Enter a valid email'
                }
              })}
            />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </label>

          <label>
            Company Name
            <input
              type="text"
              placeholder="Acme Talent"
              {...register('company', { required: 'Company name is required' })}
            />
            {errors.company && <span className="field-error">{errors.company.message}</span>}
          </label>

          <div className="password-grid">
            <label>
              Password
              <div className="password-field">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Create password"
                  {...register('password', {
                    required: 'Password is required',
                    minLength: { value: 8, message: 'Minimum 8 characters' }
                  })}
                />
                <button
                  type="button"
                  className="visibility-toggle"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <span className="field-error">{errors.password.message}</span>}
            </label>

            <label>
              Confirm Password
              <div className="password-field">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Confirm password"
                  {...register('confirmPassword', {
                    required: 'Confirm your password',
                    validate: (value) =>
                      value === watch('password') || 'Passwords must match'
                  })}
                />
                <button
                  type="button"
                  className="visibility-toggle"
                  onClick={() => setShowConfirmPassword((current) => !current)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.confirmPassword && <span className="field-error">{errors.confirmPassword.message}</span>}
            </label>
          </div>

          <label className="terms-checkbox">
            <input
              type="checkbox"
              {...register('terms', { required: 'You must accept the terms' })}
            />
            <span>
              I agree to the <a href="#">Terms & Conditions</a> and <a href="#">Privacy Policy</a>.
            </span>
          </label>
          {errors.terms && <span className="field-error">{errors.terms.message}</span>}

          <button type="submit" className="submit-button" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </button>

          {statusMessage && (
            <div className={`status-message ${statusType === 'success' ? 'success' : 'error'}`}>
              {statusMessage}
            </div>
          )}
        </form>

        <p className="login-link">
          Already have an account? <Link to="/">Login</Link>
        </p>
      </motion.section>
    </div>
  )
}
