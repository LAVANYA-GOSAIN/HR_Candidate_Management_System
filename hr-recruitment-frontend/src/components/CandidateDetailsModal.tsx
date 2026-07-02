import { useState, useEffect } from 'react'
import { X, User, Mail, Phone, Briefcase, Calendar, Info, FileText, Download, Loader2, AlertCircle, Eye } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CANDIDATE_STATUS_STYLES } from '../constants/status'

interface CandidateDetailsModalProps {
  candidate: any
  onClose: () => void
}

export function CandidateDetailsModal({ candidate, onClose }: CandidateDetailsModalProps) {

  const [resume, setResume] = useState<any | null>(null)
  const [docs, setDocs] = useState<any[]>([])
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [errorDocs, setErrorDocs] = useState<string | null>(null)

  const documentNames: Record<string, string> = {
    PROFILE_PHOTO: 'Profile Photo',
    PASSPORT: 'Passport',
    PAN_CARD: 'PAN Card',
    OTHER_ID_PROOF: 'Other ID Proof',
    ACADEMIC_TRANSCRIPT: 'Academic Transcript',
    CERTIFICATE: 'Certificates',
    INTERNSHIP_CERTIFICATE: 'Internship Certificate',
    TRAINING_CERTIFICATE: 'Training Certificate',
    OTHER: 'Other Documents'
  }

  useEffect(() => {
    const fetchDocsAndResume = async () => {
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

        // 1. Fetch resume
        const resumeRes = await fetch(`${backendUrl}/api/candidate/resume?candidateId=${candidate.id}`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })
        const resumeData = await resumeRes.json()
        if (resumeRes.ok) {
          setResume(resumeData)
        } else {
          setResume(null)
        }

        // 2. Fetch other onboarding documents
        const docsRes = await fetch(`${backendUrl}/api/candidate/documents?candidateId=${candidate.id}`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })
        const docsData = await docsRes.json()
        if (docsRes.ok && docsData.success) {
          setDocs(docsData.documents || [])
        } else {
          setErrorDocs(docsData?.error || 'Failed to retrieve onboarding documents.')
        }

      } catch (err: any) {
        console.error('Error fetching documents:', err)
        setErrorDocs('Failed to fetch candidate documents from server.')
      } finally {
        setLoadingDocs(false)
      }
    }

    if (candidate?.id) {
      fetchDocsAndResume()
    }
  }, [candidate.id])

  const handleVerifyDocument = async (docId: string, newStatus: 'VERIFIED' | 'REJECTED') => {
    let reason = '';
    if (newStatus === 'REJECTED') {
      const enteredReason = window.prompt("Enter rejection reason:");
      if (enteredReason === null) {
        return; // Canceled
      }
      if (!enteredReason.trim()) {
        alert("Rejection reason is required.");
        return;
      }
      reason = enteredReason.trim();
    }

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        alert('Authentication session not found.');
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/document/${docId}/verify`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          status: newStatus,
          reason: reason
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update document status.')
      }

      // Update local docs state
      setDocs((prevDocs) =>
        prevDocs.map((d) =>
          d.id === docId
            ? {
                ...d,
                verification_status: newStatus,
                validation_result: newStatus === 'REJECTED' ? { reason } : { reason: null }
              }
            : d
        )
      )
    } catch (err: any) {
      console.error('Document verification error:', err)
      alert(err.message || 'An error occurred during verification.')
    }
  }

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

          <div style={styles.section}>
            <h3 style={styles.secTitle}>
              <FileText size={16} style={{ color: '#a855f7' }} />
              <span>Onboarding Documents</span>
            </h3>
            
            {loadingDocs ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 0' }}>
                <Loader2 size={16} className="spinner" style={{ color: '#7c3aed' }} />
                <span style={{ fontSize: '0.9rem', color: '#64748b' }}>Loading onboarding documents...</span>
              </div>
            ) : errorDocs ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', padding: '8px 0' }}>
                <AlertCircle size={16} />
                <span style={{ fontSize: '0.9rem' }}>{errorDocs}</span>
              </div>
            ) : docs.length === 0 ? (
              <div style={{ fontSize: '0.9rem', color: '#64748b', fontStyle: 'italic', padding: '4px 0' }}>
                No onboarding documents uploaded by this candidate.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
                {docs.map((doc) => {
                  const docName = documentNames[doc.document_type] || doc.document_type;
                  return (
                    <div key={doc.id} style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      padding: '12px 16px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      fontSize: '0.9rem',
                      textAlign: 'left'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                          <FileText size={16} style={{ color: '#7c3aed', flexShrink: 0 }} />
                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <span style={{ fontWeight: 600, color: '#1e293b' }}>
                              {docName}
                            </span>
                            <span style={{ fontSize: '0.75rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {doc.file_name} • Uploaded: {new Date(doc.uploaded_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {(() => {
                            const status = doc.verification_status?.toUpperCase() || 'PENDING';
                            let badgeStyle = { color: '#d97706', backgroundColor: '#fffbeb', border: '1px solid rgba(217,119,6,0.2)' };
                            if (status === 'VERIFIED') {
                              badgeStyle = { color: '#10b981', backgroundColor: '#ecfdf5', border: '1px solid rgba(16,185,129,0.2)' };
                            } else if (status === 'REJECTED') {
                              badgeStyle = { color: '#ef4444', backgroundColor: '#fef2f2', border: '1px solid rgba(239,68,68,0.2)' };
                            }
                            return (
                              <span style={{
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                padding: '2px 8px',
                                borderRadius: '10px',
                                ...badgeStyle
                              }}>
                                {status}
                              </span>
                            );
                          })()}
                        </div>
                      </div>

                      {doc.verification_status === 'REJECTED' && doc.validation_result?.reason && (
                        <div style={{ fontSize: '0.8rem', color: '#ef4444', fontWeight: 500, paddingLeft: '24px' }}>
                          Reason: {doc.validation_result.reason}
                        </div>
                      )}

                      {/* HR Actions */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', paddingLeft: '24px' }}>
                        {doc.download_url ? (
                          <a
                            href={doc.download_url}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 10px',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              backgroundColor: '#ffffff',
                              color: '#475569',
                              fontSize: '0.8rem',
                              fontWeight: 500,
                              textDecoration: 'none',
                              cursor: 'pointer'
                            }}
                            title="View/Open Document"
                          >
                            <Eye size={12} />
                            <span>View</span>
                          </a>
                        ) : (
                          <button style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            backgroundColor: '#f1f5f9',
                            color: '#94a3b8',
                            fontSize: '0.8rem',
                            fontWeight: 500,
                            cursor: 'not-allowed'
                          }} disabled>
                            <Eye size={12} />
                            <span>View</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleVerifyDocument(doc.id, 'VERIFIED')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            border: '1px solid #10b981',
                            borderRadius: '6px',
                            backgroundColor: '#ffffff',
                            color: '#10b981',
                            fontSize: '0.8rem',
                            fontWeight: 500,
                            cursor: 'pointer'
                          }}
                        >
                          Verify
                        </button>

                        <button
                          onClick={() => handleVerifyDocument(doc.id, 'REJECTED')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            border: '1px solid #ef4444',
                            borderRadius: '6px',
                            backgroundColor: '#ffffff',
                            color: '#ef4444',
                            fontSize: '0.8rem',
                            fontWeight: 500,
                            cursor: 'pointer'
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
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
