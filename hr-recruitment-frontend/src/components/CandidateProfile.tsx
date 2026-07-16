import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import {
  LogOut,
  User,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  LayoutDashboard,
  Save,
  FileCheck,
  GraduationCap
} from 'lucide-react'

interface CandidateRecord {
  id: string
  first_name: string
  middle_name?: string
  last_name: string
  email: string
  phone?: string
  dob?: string
  gender?: string
  address?: string
  nationality?: string
  marital_status?: string
  passport_number?: string
  pan_number?: string
  status: string
  candidate_code: string
  verificationStatus?: string
  overallConfidence?: string
  passportNumber?: string
  verificationErrors?: string[]
  lastVerificationTime?: string
  verificationSummary?: {
    ocrPassed: boolean
    mrzPassed: boolean
    faceMatched: boolean
  }
}

interface ProfileFormValues {
  first_name: string
  middle_name?: string
  last_name: string
  phone: string
  dob: string
  gender: string
  address: string
  nationality: string
  marital_status: string
  passport_number?: string
  pan_number?: string
}

export function CandidateProfile() {
  const navigate = useNavigate()
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [candidate, setCandidate] = useState<CandidateRecord | null>(null)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<ProfileFormValues>()

  // Fetch candidate profile on mount
  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token

        if (!token) {
          setFetchError('Authentication session not found. Please log in again.')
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
          throw new Error(data.error || 'Failed to fetch candidate profile.')
        }

        setCandidate(data)
        // Populate the form fields with backend data, defaulting optional fields to empty strings
        reset({
          first_name: data.first_name || '',
          middle_name: data.middle_name || '',
          last_name: data.last_name || '',
          phone: data.phone || '',
          dob: data.dob ? data.dob.substring(0, 10) : '', // extract YYYY-MM-DD
          gender: data.gender || '',
          address: data.address || '',
          nationality: data.nationality || '',
          marital_status: data.marital_status || '',
          passport_number: data.passport_number || '',
          pan_number: data.pan_number || ''
        })
      } catch (err: any) {
        console.error('Error fetching candidate profile:', err)
        setFetchError(err.message || 'Failed to retrieve candidate profile information.')
      } finally {
        setLoading(false)
      }
    }

    fetchProfileData()
  }, [reset])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  // Handle Form Submission
  const onSubmit = async (values: ProfileFormValues) => {
    setSaving(true)
    setSaveError(null)
    setSuccessMessage(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token

      if (!token) {
        setSaveError('Authentication session not found. Please log in again.')
        setSaving(false)
        return
      }

      // Convert empty strings to null for optional database fields
      const payload = {
        ...values,
        middle_name: values.middle_name?.trim() || null,
        passport_number: values.passport_number?.trim() || null,
        pan_number: values.pan_number?.trim() || null
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update profile.')
      }

      setSuccessMessage('Profile updated successfully! Redirecting to resume onboarding...')
      
      // Auto redirect to resume onboarding after 1.5 seconds
      setTimeout(() => {
        navigate('/candidate/dashboard', { state: { activeTab: 'documents' } })
      }, 1500)
    } catch (err: any) {
      console.error('Error saving profile:', err)
      setSaveError(err.message || 'Failed to save profile changes.')
    } finally {
      setSaving(false)
    }
  }

  // Loading Screen
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Loading profile details...</p>
      </div>
    )
  }

  // Error Screen
  if (fetchError || !candidate) {
    return (
      <div style={styles.errorContainer}>
        <div style={styles.errorCard}>
          <AlertCircle size={48} style={styles.errorIcon} />
          <h2 style={styles.errorTitle}>Account Setup Issue</h2>
          <p style={styles.errorCardText}>{fetchError || 'Candidate profile not found.'}</p>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    )
  }

  const candidateName = [candidate.first_name, candidate.last_name].filter(Boolean).join(' ')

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
          <div 
            onClick={() => navigate('/candidate/dashboard', { state: { activeTab: 'dashboard' } })} 
            style={styles.navLink} 
            className="nav-link-hover"
            title="Dashboard Overview"
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </div>

          <div style={styles.navLinkActive} title="Complete Profile">
            <User size={18} />
            <span>Complete Profile</span>
          </div>

          <div 
            onClick={() => navigate('/candidate/dashboard', { state: { activeTab: 'documents' } })} 
            style={styles.navLink} 
            className="nav-link-hover"
            title="Resume"
          >
            <FileText size={18} />
            <span>Resume</span>
          </div>
          <div
            onClick={() => navigate('/candidate/documents')}
            style={styles.navLink}
            className="nav-link-hover"
            title="Documents & Verification"
          >
            <FileCheck size={18} />
            <span>Documents & Verification</span>
          </div>

          <div 
            onClick={() => navigate('/candidate/status')}
            style={styles.navLink} 
            className="nav-link-hover"
            title="Application Status Timeline"
          >
            <Clock size={18} />
            <span>Status Audit</span>
          </div>
        </nav>
      </aside>

      {/* Right Content Panel */}
      <main style={styles.main}>
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            <h2 style={styles.welcomeText}>Update Your Profile</h2>
            <p style={styles.headerSubtitle}>Please complete all the required fields below to verify and update your candidate information.</p>
          </div>
          <button onClick={handleLogout} style={styles.logoutBtnHeader}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </header>

        {successMessage && (
          <div style={styles.successBanner}>
            <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
            <span>{successMessage}</span>
          </div>
        )}

        {saveError && (
          <div style={styles.errorBanner}>
            <AlertCircle size={20} style={{ flexShrink: 0 }} />
            <span>{saveError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} style={styles.form}>
          {/* Section 1: Personal Info */}
          <div style={styles.card}>
            <h3 style={styles.sectionTitle}>
              <User size={20} style={{ color: '#4F5BD5' }} />
              <span>Personal Information</span>
            </h3>
            
            <div style={styles.formGrid}>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>First Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="text"
                  placeholder="First Name"
                  style={errors.first_name ? styles.inputError : styles.formInput}
                  {...register('first_name', { required: 'First name is required' })}
                />
                {errors.first_name && <span style={styles.errorText}>{errors.first_name.message}</span>}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Middle Name</label>
                <input
                  type="text"
                  placeholder="Middle Name"
                  style={styles.formInput}
                  {...register('middle_name')}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Last Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="text"
                  placeholder="Last Name"
                  style={errors.last_name ? styles.inputError : styles.formInput}
                  {...register('last_name', { required: 'Last name is required' })}
                />
                {errors.last_name && <span style={styles.errorText}>{errors.last_name.message}</span>}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Date of Birth <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="date"
                  style={errors.dob ? styles.inputError : styles.formInput}
                  {...register('dob', { required: 'Date of birth is required' })}
                />
                {errors.dob && <span style={styles.errorText}>{errors.dob.message}</span>}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Gender <span style={{ color: '#ef4444' }}>*</span></label>
                <select
                  style={errors.gender ? styles.selectError : styles.formSelect}
                  {...register('gender', { required: 'Gender is required' })}
                >
                  <option value="">Select Gender</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
                {errors.gender && <span style={styles.errorText}>{errors.gender.message}</span>}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Marital Status <span style={{ color: '#ef4444' }}>*</span></label>
                <select
                  style={errors.marital_status ? styles.selectError : styles.formSelect}
                  {...register('marital_status', { required: 'Marital status is required' })}
                >
                  <option value="">Select Marital Status</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                </select>
                {errors.marital_status && <span style={styles.errorText}>{errors.marital_status.message}</span>}
              </div>
            </div>
          </div>

          {/* Section 2: Contact Info */}
          <div style={styles.card}>
            <h3 style={styles.sectionTitle}>
              <FileText size={20} style={{ color: '#4F5BD5' }} />
              <span>Contact Information</span>
            </h3>

            <div style={styles.formGrid}>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Email Address <span style={{ fontSize: '0.75rem', color: '#64748b' }}>(Read-only)</span></label>
                <input
                  type="email"
                  value={candidate.email}
                  disabled
                  style={styles.disabledInput}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Phone Number <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="text"
                  placeholder="Phone Number"
                  style={errors.phone ? styles.inputError : styles.formInput}
                  {...register('phone', { 
                    required: 'Phone number is required',
                    pattern: {
                      value: /^\+?[\d\s-]{8,15}$/,
                      message: 'Please enter a valid phone number'
                    }
                  })}
                />
                {errors.phone && <span style={styles.errorText}>{errors.phone.message}</span>}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Nationality <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="text"
                  placeholder="e.g. Indian, American"
                  style={errors.nationality ? styles.inputError : styles.formInput}
                  {...register('nationality', { required: 'Nationality is required' })}
                />
                {errors.nationality && <span style={styles.errorText}>{errors.nationality.message}</span>}
              </div>
            </div>

            <div style={{ ...styles.formGroup, marginTop: '16px' }}>
              <label style={styles.formLabel}>Residential Address <span style={{ color: '#ef4444' }}>*</span></label>
              <textarea
                rows={3}
                placeholder="Full Address"
                style={errors.address ? styles.textareaError : styles.formTextarea}
                {...register('address', { required: 'Residential address is required' })}
              />
              {errors.address && <span style={styles.errorText}>{errors.address.message}</span>}
            </div>
          </div>

          {/* Section 3: Identity Details */}
          <div style={styles.card}>
            <h3 style={styles.sectionTitle}>
              <GraduationCap size={20} style={{ color: '#4F5BD5' }} />
              <span>Identity Information</span>
            </h3>

            <div style={styles.formGrid}>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Passport Number</label>
                <input
                  type="text"
                  placeholder="Passport Number"
                  style={styles.formInput}
                  {...register('passport_number')}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.formLabel}>PAN Number</label>
                <input
                  type="text"
                  placeholder="PAN Number"
                  style={styles.formInput}
                  {...register('pan_number')}
                />
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div style={styles.actions}>
            <button
              type="button"
              onClick={() => navigate('/candidate/dashboard')}
              style={styles.cancelBtn}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={styles.submitBtn}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="spinner" style={{ color: '#ffffff' }} />
                  <span>Saving Profile...</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Save Profile</span>
                </>
              )}
            </button>
          </div>
        </form>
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

const styles = {
  container: {
    display: 'flex',
    height: '100vh',
    overflow: 'hidden',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontFamily: "'Inter', sans-serif",
  },
  sidebar: {
    width: '280px',
    height: '100vh',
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
    transition: 'all 0.2s',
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
  logoutBtnHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#ef4444',
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.85rem',
    transition: 'all 0.2s',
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
    lineHeight: '1.4',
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
  sectionTitle: {
    margin: 0,
    fontSize: '1.1rem',
    fontWeight: 700,
    color: '#0f172a',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    borderBottom: '1px solid #f1f5f9',
    paddingBottom: '12px',
  },
  form: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2rem',
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '1.5rem',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '6px',
    textAlign: 'left' as const,
  },
  formLabel: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#334155',
  },
  formInput: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
    transition: 'border-color 0.2s',
  },
  disabledInput: {
    padding: '10px 14px',
    backgroundColor: '#f1f5f9',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#64748b',
    cursor: 'not-allowed',
    outline: 'none',
  },
  inputError: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #ef4444',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
  },
  formSelect: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
    cursor: 'pointer',
    height: '42px',
  },
  selectError: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #ef4444',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
    cursor: 'pointer',
    height: '42px',
  },
  formTextarea: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
    fontFamily: 'inherit',
    resize: 'vertical' as const,
  },
  textareaError: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #ef4444',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
    fontFamily: 'inherit',
    resize: 'vertical' as const,
  },
  errorText: {
    fontSize: '0.75rem',
    color: '#ef4444',
    fontWeight: 500,
  },
  actions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    marginTop: '1rem',
  },
  cancelBtn: {
    padding: '10px 20px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    color: '#334155',
    fontWeight: 600,
    fontSize: '0.9rem',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  submitBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 24px',
    backgroundColor: '#4F5BD5',
    border: 'none',
    borderRadius: '10px',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.9rem',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  successBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    border: '1px solid rgba(16, 185, 129, 0.15)',
    borderRadius: '12px',
    color: '#10b981',
    padding: '12px 20px',
    fontSize: '0.9rem',
    fontWeight: 500,
    textAlign: 'left' as const,
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    border: '1px solid rgba(239, 68, 68, 0.15)',
    borderRadius: '12px',
    color: '#ef4444',
    padding: '12px 20px',
    fontSize: '0.9rem',
    fontWeight: 500,
    textAlign: 'left' as const,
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
  errorCardText: {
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
}
