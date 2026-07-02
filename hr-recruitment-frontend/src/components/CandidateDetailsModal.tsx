import { useState, useEffect } from 'react'
import { X, User, Mail, Phone, Briefcase, Calendar, Info, FileText, Download, Loader2, AlertCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CANDIDATE_STATUS_STYLES } from '../constants/status'

interface CandidateDetailsModalProps {
  candidate: any
  onClose: () => void
}

export function CandidateDetailsModal({ candidate, onClose }: CandidateDetailsModalProps) {

  const [resume, setResume] = useState<any | null>(null)
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [errorDocs, setErrorDocs] = useState<string | null>(null)

  useEffect(() => {
    const fetchDocs = async () => {
      setLoadingDocs(true)
      setErrorDocs(null)
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token
        if (!token) {
          setErrorDocs('Authentication session not found.')
          return
        }

        const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
        const res = await fetch(`${backendUrl}/api/candidate/resume?candidateId=${candidate.id}`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })
        const data = await res.json()
        if (res.ok) {
          setResume(data)
        } else {
          setErrorDocs(data?.error || 'Failed to retrieve resume details.')
        }
      } catch (err: any) {
        console.error('Error fetching resume:', err)
        setErrorDocs('Failed to fetch resume from server.')
      } finally {
        setLoadingDocs(false)
      }
    }

    if (candidate?.id) {
      fetchDocs()
    }
  }, [candidate.id])

  const handleDownload = () => {
    if (resume?.download_url) {
      window.open(resume.download_url, '_blank')
    } else {
      alert('Download URL not found.')
    }
  }

  const getFullName = () => {
    const parts = [candidate.first_name, candidate.middle_name, candidate.last_name]
    return parts.filter(Boolean).join(' ')
  }

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A'
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        <header style={styles.header}>
          <div>
            <span style={styles.eyebrow}>{candidate.candidate_code}</span>
            <h2 style={styles.title}>{getFullName()}</h2>
          </div>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close" data-tooltip="Close">
            <X size={20} />
          </button>
        </header>

        <div style={styles.body}>
          <div style={styles.section}>
            <h3 style={styles.secTitle}>
              <User size={16} style={{ color: '#a855f7' }} />
              <span>Contact Information</span>
            </h3>
            <div style={styles.grid}>
              <div style={styles.infoRow}>
                <Mail size={16} style={styles.icon} />
                <span><strong>Email:</strong> {candidate.email}</span>
              </div>
              <div style={styles.infoRow}>
                <Phone size={16} style={styles.icon} />
                <span><strong>Phone:</strong> {candidate.phone}</span>
              </div>
            </div>
          </div>

          <div style={styles.section}>
            <h3 style={styles.secTitle}>
              <Briefcase size={16} style={{ color: '#a855f7' }} />
              <span>Job Details</span>
            </h3>
            <div style={styles.grid}>
              <div style={styles.infoRow}>
                <Briefcase size={16} style={styles.icon} />
                <span>
                  <strong>Applied Position:</strong>{' '}
                  {candidate.jobs?.job_title ? (
                    `[${candidate.jobs.job_code}] ${candidate.jobs.job_title}`
                  ) : (
                    'N/A'
                  )}
                </span>
              </div>
              <div style={styles.infoRow}>
                <Info size={16} style={styles.icon} />
                <span>
                  <strong>Current Status:</strong>{' '}
                  {(() => {
                    const statusKey = (candidate.status || 'DRAFT') as keyof typeof CANDIDATE_STATUS_STYLES
                    const badge = CANDIDATE_STATUS_STYLES[statusKey] || {
                      label: candidate.status || 'Draft',
                      color: '#cbd5e1',
                      bgColor: 'rgba(255,255,255,0.05)',
                      borderColor: 'rgba(255,255,255,0.1)'
                    }
                    return (
                      <span style={{
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: badge.color,
                        backgroundColor: badge.bgColor,
                        border: `1px solid ${badge.borderColor}`,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        marginLeft: '6px',
                        display: 'inline-block'
                      }}>
                        {badge.label}
                      </span>
                    )
                  })()}
                </span>
              </div>
            </div>
          </div>

          <div style={styles.section}>
            <h3 style={styles.secTitle}>
              <User size={16} style={{ color: '#a855f7' }} />
              <span>Portal Access</span>
            </h3>
            <div style={styles.grid}>
              <div style={styles.infoRow}>
                <User size={16} style={styles.icon} />
                <span>
                  <strong>Portal Profile ID:</strong>{' '}
                  <span style={{ fontFamily: 'Consolas, monospace', fontSize: '0.85rem', color: candidate.candidate_user_id ? '#7c3aed' : '#64748b' }}>
                    {candidate.candidate_user_id || 'Not Linked (Auto-created when candidate registers)'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div style={styles.section}>
            <h3 style={styles.secTitle}>
              <Calendar size={16} style={{ color: '#a855f7' }} />
              <span>Audit & Recruiter Info</span>
            </h3>
            <div style={styles.grid}>
              <div style={styles.infoRow}>
                <User size={16} style={styles.icon} />
                <span>
                  <strong>Created By:</strong>{' '}
                  {candidate.creator ? (
                    `${candidate.creator.full_name} (${candidate.creator.email})`
                  ) : (
                    'System / External'
                  )}
                </span>
              </div>
              <div style={styles.infoRow}>
                <Calendar size={16} style={styles.icon} />
                <span><strong>Created Date:</strong> {formatDate(candidate.created_at)}</span>
              </div>
              <div style={styles.infoRow}>
                <Calendar size={16} style={styles.icon} />
                <span><strong>Last Updated:</strong> {formatDate(candidate.updated_at)}</span>
              </div>
            </div>
          </div>

          <div style={styles.section}>
            <h3 style={styles.secTitle}>
              <FileText size={16} style={{ color: '#a855f7' }} />
              <span>Candidate Resume</span>
            </h3>
            
            {loadingDocs ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 0' }}>
                <Loader2 size={16} className="spinner" style={{ color: '#7c3aed' }} />
                <span style={{ fontSize: '0.9rem', color: '#64748b' }}>Loading resume...</span>
              </div>
            ) : errorDocs ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', padding: '8px 0' }}>
                <AlertCircle size={16} />
                <span style={{ fontSize: '0.9rem' }}>{errorDocs}</span>
              </div>
            ) : !resume ? (
              <div style={{ fontSize: '0.9rem', color: '#64748b', fontStyle: 'italic', padding: '4px 0' }}>
                No resume uploaded by this candidate.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  fontSize: '0.9rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                    <FileText size={16} style={{ color: '#7c3aed', flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span style={{ fontWeight: 600, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {resume.file_name}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Uploaded: {new Date(resume.uploaded_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={handleDownload}
                    style={{
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#475569',
                      borderRadius: '8px',
                      width: '28px',
                      height: '28px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                    title="Download/View Resume"
                  >
                    <Download size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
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
    width: 'min(560px, 100%)',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '20px',
    padding: '32px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px',
    color: '#0f172a',
    boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.05), 0 8px 10px -6px rgba(15, 23, 42, 0.05)',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '16px',
  },
  eyebrow: {
    fontSize: '0.85rem',
    fontFamily: 'Consolas, monospace',
    color: '#7c3aed',
    fontWeight: 600,
  },
  title: {
    margin: '4px 0 0 0',
    fontSize: '1.5rem',
    fontWeight: 700,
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
  body: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px',
  },
  section: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '12px',
    textAlign: 'left' as const,
  },
  secTitle: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 600,
    color: '#334155',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '8px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '12px',
  },
  infoRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '0.925rem',
    color: '#475569',
  },
  icon: {
    color: '#7c3aed',
    flexShrink: 0,
  },
  statusBadge: {
    fontSize: '0.8rem',
    fontWeight: 600,
    color: '#7c3aed',
    backgroundColor: 'rgba(124, 58, 237, 0.1)',
    border: '1px solid rgba(124, 58, 237, 0.2)',
    padding: '2px 8px',
    borderRadius: '12px',
    marginLeft: '6px',
  },
}
