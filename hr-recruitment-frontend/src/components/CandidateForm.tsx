import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { X, Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CANDIDATE_STATUS, JOB_STATUS } from '../constants/status'

export interface CandidateFormValues {
  first_name: string
  middle_name: string
  last_name: string
  email: string
  phone: string
  job_id: string
  status: string
}

interface CandidateFormProps {
  initialData?: any
  onSubmit: (values: any) => Promise<void>
  onCancel: () => void
  loading: boolean
  title: string
  error?: string | null
}

export function CandidateForm({ initialData, onSubmit, onCancel, loading, title, error }: CandidateFormProps) {
  const [jobs, setJobs] = useState<any[]>([])
  const [loadingJobs, setLoadingJobs] = useState(false)

  // Fetch active jobs for the select dropdown
  useEffect(() => {
    const fetchOpenJobs = async () => {
      setLoadingJobs(true)
      try {
        const { data, error: jobsErr } = await supabase
          .from('jobs')
          .select('id, job_title, job_code')
          .eq('status', JOB_STATUS.OPEN)

        if (jobsErr) throw jobsErr
        setJobs(data || [])
      } catch (err) {
        console.error('Error fetching jobs for candidate form:', err)
      } finally {
        setLoadingJobs(false)
      }
    }
    fetchOpenJobs()
  }, [])

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<CandidateFormValues>({
    defaultValues: {
      first_name: initialData?.first_name || '',
      middle_name: initialData?.middle_name || '',
      last_name: initialData?.last_name || '',
      email: initialData?.email || '',
      phone: initialData?.phone || '',
      job_id: initialData?.job_id || '',
      status: initialData?.status || CANDIDATE_STATUS.DRAFT,
    }
  })

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        <header style={styles.header}>
          <h2 style={styles.title}>{title}</h2>
          <button onClick={onCancel} style={styles.closeBtn} aria-label="Close" data-tooltip="Close">
            <X size={20} />
          </button>
        </header>

        <form onSubmit={handleSubmit(onSubmit)} style={styles.form}>
          <div style={styles.grid}>
            {/* First Name */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>First Name</label>
              <input
                type="text"
                placeholder="Jane"
                style={styles.input}
                {...register('first_name', { required: 'First Name is required' })}
              />
              {errors.first_name && <span style={styles.errorText}>{errors.first_name.message}</span>}
            </div>

            {/* Middle Name */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Middle Name (Optional)</label>
              <input
                type="text"
                placeholder="Marie"
                style={styles.input}
                {...register('middle_name')}
              />
            </div>

            {/* Last Name */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Last Name</label>
              <input
                type="text"
                placeholder="Doe"
                style={styles.input}
                {...register('last_name', { required: 'Last Name is required' })}
              />
              {errors.last_name && <span style={styles.errorText}>{errors.last_name.message}</span>}
            </div>
          </div>

          <div style={styles.grid}>
            {/* Email */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Email Address</label>
              <input
                type="email"
                placeholder="jane.doe@example.com"
                style={styles.input}
                {...register('email', {
                  required: 'Email address is required',
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: 'Please enter a valid email address'
                  }
                })}
              />
              {errors.email && <span style={styles.errorText}>{errors.email.message}</span>}
            </div>

            {/* Phone */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Phone Number</label>
              <input
                type="tel"
                placeholder="+1 (555) 000-0000"
                style={styles.input}
                {...register('phone', { required: 'Phone number is required' })}
              />
              {errors.phone && <span style={styles.errorText}>{errors.phone.message}</span>}
            </div>
          </div>

          <div style={styles.grid}>
            {/* Assigned Job */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Assigned Job Position</label>
              {loadingJobs ? (
                <div style={styles.loadingText}>
                  <Loader2 size={16} className="spinner" /> Loading active jobs...
                </div>
              ) : (
                <select
                  style={styles.select}
                  {...register('job_id', { required: 'Please select a job position' })}
                >
                  <option value="">Select a job...</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      [{job.job_code}] {job.job_title}
                    </option>
                  ))}
                </select>
              )}
              {errors.job_id && <span style={styles.errorText}>{errors.job_id.message}</span>}
            </div>

            {/* Status */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Candidate Status</label>
              <select style={styles.select} {...register('status')}>
                {Object.values(CANDIDATE_STATUS).map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Candidate Portal Access Placeholder */}
          <div style={styles.fieldGroup}>
            <label style={styles.label}>Candidate Portal Access</label>
            <input
              type="text"
              readOnly
              disabled
              value={initialData?.candidate_user_id || 'Not Linked (Auto-created when candidate registers)'}
              style={{
                ...styles.input,
                backgroundColor: '#f8fafc',
                color: '#64748b',
                border: '1px dashed #cbd5e1',
                cursor: 'not-allowed',
                fontStyle: initialData?.candidate_user_id ? 'normal' : 'italic'
              }}
            />
          </div>


          {error && <div style={styles.formError}>{error}</div>}

          <footer style={styles.footer}>
            <button
              type="button"
              onClick={onCancel}
              style={styles.cancelBtn}
              disabled={loading}
            >
              Cancel
            </button>
            <button type="submit" style={styles.submitBtn} disabled={loading}>
              {loading ? 'Saving...' : 'Save Profile'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}

// Inject standard keyframes for spinner animation
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style')
  styleSheet.type = 'text/css'
  styleSheet.innerText = `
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
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    backdropFilter: 'blur(8px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    padding: '20px',
  },
  modal: {
    width: 'min(640px, 100%)',
    maxHeight: '90vh',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '20px',
    padding: '32px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px',
    overflowY: 'auto' as const,
    color: '#0f172a',
    boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.05), 0 8px 10px -6px rgba(15, 23, 42, 0.05)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '16px',
  },
  title: {
    margin: 0,
    fontSize: '1.5rem',
    fontWeight: 700,
    color: '#0f172a',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#475569',
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '6px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
  form: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '20px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: '16px',
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '6px',
  },
  label: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#334155',
  },
  input: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
    transition: 'border-color 0.2s',
  },
  select: {
    padding: '10px 14px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
    cursor: 'pointer',
  },
  loadingText: {
    fontSize: '0.9rem',
    color: '#475569',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 0',
  },
  errorText: {
    fontSize: '0.75rem',
    color: '#ef4444',
    marginTop: '2px',
  },
  formError: {
    padding: '12px 16px',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    border: '1px solid rgba(239, 68, 68, 0.15)',
    borderRadius: '10px',
    color: '#ef4444',
    fontSize: '0.875rem',
    lineHeight: '1.4',
    textAlign: 'left' as const,
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    borderTop: '1px solid #e2e8f0',
    paddingTop: '20px',
    marginTop: '10px',
  },
  cancelBtn: {
    padding: '10px 20px',
    backgroundColor: 'transparent',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    color: '#334155',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  submitBtn: {
    padding: '10px 20px',
    backgroundColor: '#7c3aed',
    border: 'none',
    borderRadius: '10px',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
}
