import { X, User, Mail, Phone, Briefcase, Calendar, Info } from 'lucide-react'
import { CANDIDATE_STATUS_STYLES } from '../constants/status'

interface CandidateDetailsModalProps {
  candidate: any
  onClose: () => void
}

export function CandidateDetailsModal({ candidate, onClose }: CandidateDetailsModalProps) {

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
