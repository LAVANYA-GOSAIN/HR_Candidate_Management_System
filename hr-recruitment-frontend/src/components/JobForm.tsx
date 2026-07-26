import { useForm } from 'react-hook-form'
import { X } from 'lucide-react'
import { JOB_STATUS } from '../constants/status'

export interface JobFormValues {
  job_code: string
  job_title: string
  department: string
  location: string
  employment_type: string
  required_skills: string // Comma-separated in form, parsed to array on submit
  min_experience: number
  max_experience: number
  min_salary: number
  max_salary: number
  description: string
  status: string
}

interface JobFormProps {
  initialData?: any
  onSubmit: (values: any) => Promise<void>
  onCancel: () => void
  loading: boolean
  title: string
  error?: string | null
}

export function JobForm({ initialData, onSubmit, onCancel, loading, title, error }: JobFormProps) {
  // Map array of skills back to comma-separated string for editing
  const getFormattedSkills = () => {
    if (!initialData?.required_skills) return ''
    if (Array.isArray(initialData.required_skills)) {
      return initialData.required_skills.join(', ')
    }
    return initialData.required_skills
  }

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors }
  } = useForm<JobFormValues>({
    defaultValues: {
      job_code: initialData?.job_code || '',
      job_title: initialData?.job_title || '',
      department: initialData?.department || '',
      location: initialData?.location || '',
      employment_type: initialData?.employment_type || 'Full-time',
      required_skills: getFormattedSkills(),
      min_experience: initialData?.min_experience ?? 0,
      max_experience: initialData?.max_experience ?? 0,
      min_salary: initialData?.min_salary ?? 0,
      max_salary: initialData?.max_salary ?? 0,
      description: initialData?.description || '',
      status: initialData?.status || JOB_STATUS.OPEN,
    }
  })

  const watchMinExperience = watch('min_experience')
  const watchMinSalary = watch('min_salary')

  const handleFormSubmit = (values: JobFormValues) => {
    // Convert comma-separated skills to string array
    const skillsArray = values.required_skills
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0)

    onSubmit({
      ...values,
      required_skills: skillsArray,
      min_experience: Number(values.min_experience),
      max_experience: Number(values.max_experience),
      min_salary: Number(values.min_salary),
      max_salary: Number(values.max_salary),
    })
  }

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        <header style={styles.header}>
          <h2 style={styles.title}>{title}</h2>
          <button onClick={onCancel} style={styles.closeBtn} aria-label="Close" data-tooltip="Close">
            <X size={20} />
          </button>
        </header>

        <form onSubmit={handleSubmit(handleFormSubmit)} style={styles.form}>
          <div style={styles.grid}>
            {/* Job Code */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Job Code</label>
              <input
                type="text"
                placeholder="e.g. JOB-2026-001"
                style={{ ...styles.input, backgroundColor: '#f1f5f9', cursor: 'not-allowed' }}
                readOnly={true}
                {...register('job_code', { required: 'Job Code is required' })}
              />
              {errors.job_code && <span style={styles.errorText}>{errors.job_code.message}</span>}
            </div>

            {/* Job Title */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Job Title</label>
              <input
                type="text"
                placeholder="e.g. Senior Backend Engineer"
                style={styles.input}
                {...register('job_title', { required: 'Job Title is required' })}
              />
              {errors.job_title && <span style={styles.errorText}>{errors.job_title.message}</span>}
            </div>

            {/* Department */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Department</label>
              <input
                type="text"
                placeholder="e.g. Engineering"
                style={styles.input}
                {...register('department', { required: 'Department is required' })}
              />
              {errors.department && <span style={styles.errorText}>{errors.department.message}</span>}
            </div>

            {/* Location */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Location</label>
              <input
                type="text"
                placeholder="e.g. San Francisco, CA (Hybrid)"
                style={styles.input}
                {...register('location', { required: 'Location is required' })}
              />
              {errors.location && <span style={styles.errorText}>{errors.location.message}</span>}
            </div>

            {/* Employment Type */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Employment Type</label>
              <select style={styles.select} {...register('employment_type')}>
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>

            {/* Status */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Status</label>
              <select style={styles.select} {...register('status')}>
                <option value={JOB_STATUS.OPEN}>Open</option>
                <option value={JOB_STATUS.CLOSED}>Closed</option>
                <option value={JOB_STATUS.ON_HOLD}>On Hold</option>
              </select>
            </div>
          </div>

          {/* Required Skills */}
          <div style={styles.fieldGroup}>
            <label style={styles.label}>Required Skills (Comma separated)</label>
            <input
              type="text"
              placeholder="e.g. Python, FastAPI, PostgreSQL, AWS"
              style={styles.input}
              {...register('required_skills', { required: 'At least one skill is required' })}
            />
            {errors.required_skills && (
              <span style={styles.errorText}>{errors.required_skills.message}</span>
            )}
          </div>

          <div style={styles.grid}>
            {/* Experience Bounds */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Min Experience (Years)</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                {...register('min_experience', {
                  required: 'Required',
                  min: { value: 0, message: 'Cannot be negative' }
                })}
              />
              {errors.min_experience && (
                <span style={styles.errorText}>{errors.min_experience.message}</span>
              )}
            </div>

            <div style={styles.fieldGroup}>
              <label style={styles.label}>Max Experience (Years)</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                {...register('max_experience', {
                  required: 'Required',
                  validate: (val) =>
                    Number(val) >= Number(watchMinExperience) ||
                    'Max experience must be greater than or equal to min experience'
                })}
              />
              {errors.max_experience && (
                <span style={styles.errorText}>{errors.max_experience.message}</span>
              )}
            </div>

            {/* Salary Bounds */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>Min Salary (₹ / Year)</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                {...register('min_salary', {
                  required: 'Required',
                  min: { value: 0, message: 'Cannot be negative' }
                })}
              />
              {errors.min_salary && (
                <span style={styles.errorText}>{errors.min_salary.message}</span>
              )}
            </div>

            <div style={styles.fieldGroup}>
              <label style={styles.label}>Max Salary (₹ / Year)</label>
              <input
                type="number"
                min="0"
                style={styles.input}
                {...register('max_salary', {
                  required: 'Required',
                  validate: (val) =>
                    Number(val) >= Number(watchMinSalary) ||
                    'Max salary must be greater than or equal to min salary'
                })}
              />
              {errors.max_salary && (
                <span style={styles.errorText}>{errors.max_salary.message}</span>
              )}
            </div>
          </div>

          {/* Description */}
          <div style={styles.fieldGroup}>
            <label style={styles.label}>Job Description</label>
            <textarea
              placeholder="Provide a detailed description of the job duties and qualifications..."
              rows={4}
              style={styles.textarea}
              {...register('description', { required: 'Job description is required' })}
            />
            {errors.description && (
              <span style={styles.errorText}>{errors.description.message}</span>
            )}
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
              {loading ? 'Saving...' : 'Save Job'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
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
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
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
  textarea: {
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
  errorText: {
    fontSize: '0.75rem',
    color: '#ef4444',
    marginTop: '2px',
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
}
