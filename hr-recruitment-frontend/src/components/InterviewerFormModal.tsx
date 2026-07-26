import { useState, useEffect } from 'react'
import { X, Loader2 } from 'lucide-react'

interface InterviewerFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: () => void
  interviewer?: any // If editing
}

export function InterviewerFormModal({ isOpen, onClose, onSave, interviewer }: InterviewerFormModalProps) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [department, setDepartment] = useState('')
  const [designation, setDesignation] = useState('')
  const [phone, setPhone] = useState('')
  const [skills, setSkills] = useState('')

  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [createdDetails, setCreatedDetails] = useState<{ email: string; password: string } | null>(null)

  useEffect(() => {
    if (interviewer) {
      setFullName(interviewer.full_name || '')
      setEmail(interviewer.email || '')
      setDepartment(interviewer.department || '')
      setDesignation(interviewer.designation || '')
      setPhone(interviewer.phone || '')
      setSkills(interviewer.skills || '')
    } else {
      setFullName('')
      setEmail('')
      setDepartment('')
      setDesignation('')
      setPhone('')
      setSkills('')
    }
    setErrorMsg(null)
    setCreatedDetails(null)
  }, [interviewer, isOpen])


  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!fullName.trim()) return setErrorMsg('Full Name is required.')
    if (!email.trim()) return setErrorMsg('Email address is required.')
    if (!department.trim()) return setErrorMsg('Department is required.')
    if (!designation.trim()) return setErrorMsg('Designation is required.')

    setLoading(true)

    try {
      const { data: { session } } = await import('../lib/supabase').then(m => m.supabase.auth.getSession())
      const token = session?.access_token

      if (!token) {
        throw new Error('Authentication session not found. Please log in again.')
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const url = interviewer 
        ? `${backendUrl}/api/hr/interviewers/${interviewer.id}`
        : `${backendUrl}/api/hr/interviewers`

      const method = interviewer ? 'PUT' : 'POST'

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          fullName,
          email,
          department,
          designation,
          phone,
          skills
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to save interviewer details.')
      }

      if (data.temporaryPassword) {
        setCreatedDetails({
          email: data.interviewer?.email || email,
          password: data.temporaryPassword
        })
      } else {
        onSave()
        onClose()
      }
    } catch (err: any) {
      console.error('Error saving interviewer:', err)
      setErrorMsg(err.message || 'Error occurred while saving.')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  if (createdDetails) {
    return (
      <div style={styles.backdrop}>
        <div style={styles.modal}>
          <div style={styles.header}>
            <h3 style={styles.title}>Account Created Successfully</h3>
          </div>
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', backgroundColor: '#f8fafc', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Email</label>
                <div style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginTop: '6px' }}>{createdDetails.email}</div>
              </div>
              
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Temporary Password</label>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                  <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', fontFamily: 'monospace' }}>{createdDetails.password}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`Email: ${createdDetails.email}\nTemporary Password: ${createdDetails.password}`)
                      alert('Credentials copied to clipboard!')
                    }}
                    style={{ padding: '6px 12px', backgroundColor: '#eff6ff', color: '#3b82f6', border: '1px solid #bfdbfe', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Copy Credentials
                  </button>
                </div>
              </div>
            </div>

            <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fef3c7', padding: '16px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ color: '#b45309', fontSize: '0.88rem', fontWeight: 600 }}>
                ⚠ These credentials are displayed only once.
              </div>
              <div style={{ color: '#78350f', fontSize: '0.825rem', lineHeight: '1.4' }}>
                Please securely share them with the interviewer. After the first login the interviewer must change the password before accessing the dashboard.
              </div>
            </div>

            <div style={styles.footer}>
              <button
                type="button"
                onClick={() => {
                  onSave()
                  onClose()
                }}
                style={styles.submitBtn}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={styles.backdrop}>
      <div style={styles.modal}>
        <div style={styles.header}>
          <h3 style={styles.title}>{interviewer ? 'Edit Interviewer' : 'Add Interviewer'}</h3>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close dialog">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.fieldRow}>
            <div style={styles.field}>
              <label style={styles.label}>Full Name *</label>
              <input
                type="text"
                placeholder="Ananya Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                style={styles.input}
                required
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Email Address *</label>
              <input
                type="email"
                placeholder="ananya@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={styles.input}
                disabled={!!interviewer}
                required
              />
            </div>
          </div>

          <div style={styles.fieldRow}>
            <div style={styles.field}>
              <label style={styles.label}>Department *</label>
              <input
                type="text"
                placeholder="Engineering"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                style={styles.input}
                required
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Designation *</label>
              <input
                type="text"
                placeholder="Senior Backend Engineer"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                style={styles.input}
                required
              />
            </div>
          </div>

          <div style={styles.fieldRow}>
            <div style={styles.field}>
              <label style={styles.label}>Phone (optional)</label>
              <input
                type="text"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={styles.input}
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Expertise / Primary Skills (optional)</label>
              <input
                type="text"
                placeholder="Java, Spring Boot, Microservices"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                style={styles.input}
              />
            </div>
          </div>

          {errorMsg && <div style={styles.errorAlert}>{errorMsg}</div>}

          <div style={styles.footer}>
            <button type="button" onClick={onClose} style={styles.cancelBtn} disabled={loading}>
              Cancel
            </button>
            <button type="submit" style={styles.submitBtn} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 size={16} className="spinner" style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Saving...</span>
                </>
              ) : (
                interviewer ? 'Update Interviewer' : 'Create Interviewer'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

const styles = {
  backdrop: {
    position: 'fixed' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
    padding: '20px',
    boxSizing: 'border-box' as const
  },
  modal: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    width: '100%',
    maxWidth: '680px',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column' as const
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid #f1f5f9'
  },
  title: {
    fontSize: '1.15rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0
  },
  closeBtn: {
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    color: '#64748b',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '4px',
    borderRadius: '8px',
    transition: 'all 0.2s'
  },
  form: {
    padding: '24px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '20px'
  },
  fieldRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '16px'
  },
  field: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px'
  },
  label: {
    fontSize: '0.825rem',
    fontWeight: 600,
    color: '#475569',
    textAlign: 'left' as const
  },
  input: {
    width: '100%',
    padding: '10px 14px',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    fontSize: '0.9rem',
    outline: 'none',
    boxSizing: 'border-box' as const,
    color: '#0f172a',
    transition: 'border-color 0.2s'
  },
  errorAlert: {
    padding: '12px 16px',
    backgroundColor: '#fef2f2',
    border: '1px solid rgba(239, 68, 68, 0.15)',
    borderRadius: '8px',
    color: '#ef4444',
    fontSize: '0.85rem',
    textAlign: 'left' as const
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    borderTop: '1px solid #f1f5f9',
    paddingTop: '20px',
    marginTop: '4px'
  },
  cancelBtn: {
    padding: '10px 20px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#475569',
    borderRadius: '8px',
    fontSize: '0.88rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s'
  },
  submitBtn: {
    padding: '10px 20px',
    backgroundColor: '#4F5BD5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.88rem',
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    transition: 'all 0.2s'
  }
}
