import React, { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { X, Calendar, Clock, Video, MapPin, Users, FileText, AlertCircle } from 'lucide-react'

interface InterviewerProfile {
  id: string
  full_name: string
  email: string
  designation?: string
  department?: string
  skills?: string
}

interface ScheduleInterviewModalProps {
  isOpen: boolean
  onClose: () => void
  candidate?: any
  existingInterview?: any
  onSuccess: () => void
}

export function ScheduleInterviewModal({
  isOpen,
  onClose,
  candidate,
  existingInterview,
  onSuccess,
}: ScheduleInterviewModalProps) {
  const [interviewType, setInterviewType] = useState('TECHNICAL')
  const [mode, setMode] = useState('ONLINE')
  const [meetingLink, setMeetingLink] = useState('')
  const [location, setLocation] = useState('')
  const [scheduledDate, setScheduledDate] = useState('')
  const [durationMinutes, setDurationMinutes] = useState(45)
  const [notes, setNotes] = useState('')
  const [selectedInterviewerIds, setSelectedInterviewerIds] = useState<string[]>([])
  
  const [availableInterviewers, setAvailableInterviewers] = useState<InterviewerProfile[]>([])
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (isOpen) {
      fetchInterviewers()
      if (existingInterview) {
        setInterviewType(existingInterview.interview?.interview_type || 'TECHNICAL')
        setMode(existingInterview.interview?.mode || 'ONLINE')
        setMeetingLink(existingInterview.interview?.meeting_link || '')
        setLocation(existingInterview.interview?.location || '')
        if (existingInterview.interview?.scheduled_date) {
          const dateObj = new Date(existingInterview.interview.scheduled_date)
          const localIso = new Date(dateObj.getTime() - dateObj.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
          setScheduledDate(localIso)
        }
        setDurationMinutes(existingInterview.interview?.duration_minutes || 45)
        setNotes(existingInterview.interview?.notes || '')
        if (existingInterview.panel && Array.isArray(existingInterview.panel)) {
          setSelectedInterviewerIds(existingInterview.panel.map((p: any) => p.interviewer_id))
        }
      } else {
        // Reset form defaults
        setInterviewType('TECHNICAL')
        setMode('ONLINE')
        setMeetingLink('')
        setLocation('')
        // Default scheduledDate to tomorrow 10:00 AM
        const tomorrow = new Date()
        tomorrow.setDate(tomorrow.getDate() + 1)
        tomorrow.setHours(10, 0, 0, 0)
        const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        setScheduledDate(localIso)
        setDurationMinutes(45)
        setNotes('')
        setSelectedInterviewerIds([])
      }
      setErrorMsg('')
    }
  }, [isOpen, existingInterview])

  const fetchInterviewers = async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) return

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/hr/interviewers`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (data.success && data.interviewers) {
        // Filter out inactive interviewers
        const activeInterviewers = data.interviewers.filter((i: any) => i.is_active)
        setAvailableInterviewers(activeInterviewers)
      }
    } catch (err) {
      console.error('Failed to fetch interviewers list:', err)
    }
  }

  if (!isOpen) return null

  const targetCandidate = candidate || existingInterview?.candidate

  const toggleInterviewer = (id: string) => {
    if (selectedInterviewerIds.includes(id)) {
      setSelectedInterviewerIds(selectedInterviewerIds.filter(item => item !== id))
    } else {
      setSelectedInterviewerIds([...selectedInterviewerIds, id])
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')

    if (!scheduledDate) {
      setErrorMsg('Please select date and time for the interview.')
      return
    }

    if (new Date(scheduledDate) < new Date()) {
      setErrorMsg('Cannot schedule an interview in the past.')
      return
    }

    if (selectedInterviewerIds.length === 0) {
      setErrorMsg('At least one panel interviewer must be selected.')
      return
    }

    setLoading(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) {
        setErrorMsg('Authentication token missing.')
        setLoading(false)
        return
      }

      const isEdit = Boolean(existingInterview?.interview?.id)
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const url = isEdit 
        ? `${backendUrl}/api/hr/interviews/${existingInterview.interview.id}`
        : `${backendUrl}/api/hr/interviews`

      const method = isEdit ? 'PUT' : 'POST'

      const payload = {
        candidate_id: targetCandidate?.id,
        job_id: targetCandidate?.job_id,
        interview_type: interviewType,
        mode,
        meeting_link: meetingLink,
        location,
        scheduled_date: new Date(scheduledDate).toISOString(),
        duration_minutes: Number(durationMinutes),
        notes,
        panel_interviewer_ids: selectedInterviewerIds
      }

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      })

      const data = await response.json()
      if (!response.ok || data.error) {
        setErrorMsg(data.error || 'Failed to save interview.')
        setLoading(false)
        return
      }

      setLoading(false)
      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error submitting interview:', err)
      setErrorMsg('Failed to connect to backend server.')
      setLoading(false)
    }
  }

  const getFormattedSummaryDate = (dateStr: string) => {
    if (!dateStr) return null;
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return null;
      
      const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
      const day = d.getDate();
      const month = d.toLocaleDateString('en-US', { month: 'short' });
      const year = d.getFullYear();
      
      let hours = d.getHours();
      const minutes = d.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      
      return {
        dateLine: `${weekday}, ${day} ${month} ${year}`,
        timeLine: `${hours}:${minutes} ${ampm}`
      };
    } catch (e) {
      return null;
    }
  }

  return (
    <div style={modalStyles.overlay}>
      <div style={modalStyles.container}>
        <div style={modalStyles.header}>
          <div>
            <h2 style={modalStyles.title}>
              {existingInterview ? 'Reschedule / Edit Interview' : 'Schedule Interview'}
            </h2>
            {targetCandidate && (
              <p style={modalStyles.subtitle}>
                Candidate: <strong>{targetCandidate.first_name ? `${targetCandidate.first_name} ${targetCandidate.last_name || ''}`.trim() : (targetCandidate.full_name || '')}</strong> ({targetCandidate.email})
              </p>
            )}
          </div>
          <button onClick={onClose} style={modalStyles.closeBtn} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        {errorMsg && (
          <div style={modalStyles.errorBox}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={modalStyles.form}>
          <div style={modalStyles.grid2}>
            <div>
              <label style={modalStyles.label}>Interview Type</label>
              <select
                value={interviewType}
                onChange={(e) => setInterviewType(e.target.value)}
                style={modalStyles.select}
              >
                <option value="TECHNICAL">Technical Round</option>
                <option value="HR_CULTURE">HR / Culture Fit</option>
                <option value="SYSTEM_DESIGN">System Design</option>
                <option value="MANAGERIAL">Managerial Round</option>
              </select>
            </div>

            <div>
              <label style={modalStyles.label}>Interview Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                style={modalStyles.select}
              >
                <option value="ONLINE">Online Video Call</option>
                <option value="IN_PERSON">In-Person</option>
              </select>
            </div>
          </div>

          <div style={modalStyles.grid2}>
            <div>
              <label style={modalStyles.label}>
                <Calendar size={14} style={{ display: 'inline', marginRight: '4px' }} />
                Scheduled Date & Time
              </label>
              <input
                type="datetime-local"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                style={modalStyles.input}
                required
              />
            </div>

            <div>
              <label style={modalStyles.label}>
                <Clock size={14} style={{ display: 'inline', marginRight: '4px' }} />
                Duration (Minutes)
              </label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                style={modalStyles.select}
              >
                <option value={30}>30 Minutes</option>
                <option value={45}>45 Minutes</option>
                <option value={60}>60 Minutes (1 Hour)</option>
                <option value={90}>90 Minutes</option>
              </select>
            </div>
          </div>

          {mode === 'ONLINE' ? (
            <div>
              <label style={modalStyles.label}>
                <Video size={14} style={{ display: 'inline', marginRight: '4px' }} />
                Meeting Link (Zoom / Google Meet)
              </label>
               <input
                type="url"
                placeholder="Paste Google Meet / Zoom link"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                style={modalStyles.input}
              />
            </div>
          ) : (
            <div>
              <label style={modalStyles.label}>
                <MapPin size={14} style={{ display: 'inline', marginRight: '4px' }} />
                In-Person Location / Office Room
              </label>
              <input
                type="text"
                placeholder="Conference Room 3A, 4th Floor"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                style={modalStyles.input}
              />
            </div>
          )}

          <div>
            <label style={modalStyles.label}>
              <Users size={14} style={{ display: 'inline', marginRight: '4px' }} />
              Panel Interviewers *
            </label>
            <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '-0.3rem 0 0.5rem 0', fontWeight: 500 }}>
              Select at least one interviewer.
            </p>

            <div style={modalStyles.interviewerList}>
              {availableInterviewers.length === 0 ? (
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem', padding: '0.5rem' }}>
                  No interviewers registered yet. Register an INTERVIEWER account to assign panel members.
                </p>
              ) : (
                availableInterviewers.map((inv) => {
                  const isChecked = selectedInterviewerIds.includes(inv.id)
                  return (
                    <label key={inv.id} style={{
                      ...modalStyles.interviewerItem,
                      borderColor: isChecked ? '#4F5BD5' : '#e2e8f0',
                      backgroundColor: isChecked ? 'rgba(79, 91, 213, 0.03)' : '#ffffff',
                      display: 'flex',
                      alignItems: 'flex-start',
                      padding: '12px',
                      borderRadius: '8px',
                      border: '1px solid',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      marginBottom: '8px'
                    }}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleInterviewer(inv.id)}
                        style={{ marginTop: '3px', marginRight: '10px' }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem', color: '#0f172a' }}>{inv.full_name || inv.email}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                          {inv.designation || 'Interviewer'}{inv.department ? ` • ${inv.department}` : ''}
                        </div>
                        {inv.skills && (
                          <div style={{ fontSize: '0.75rem', color: '#4F5BD5', fontWeight: 500, marginTop: '4px' }}>
                            {inv.skills.split(',').map((s: string) => s.trim()).join(' • ')}
                          </div>
                        )}
                      </div>
                    </label>
                  )
                })
              )}
            </div>
          </div>

          <div>
            <label style={modalStyles.label}>
              <FileText size={14} style={{ display: 'inline', marginRight: '4px' }} />
              Internal Interview Notes (Optional)
            </label>
            <textarea
              placeholder="Focus areas: System design experience, leadership skills..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={5}
              style={modalStyles.textarea}
            />
          </div>

          {/* Live Interview Summary */}
          {scheduledDate && selectedInterviewerIds.length > 0 && (
            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '1rem',
              marginTop: '0.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem'
            }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#475569', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Interview Summary
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.825rem', marginTop: '0.25rem' }}>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 500 }}>Type & Mode</span>
                  <strong style={{ color: '#0f172a' }}>
                    {interviewType === 'TECHNICAL' ? 'Technical Round' : 
                     interviewType === 'HR_CULTURE' ? 'HR / Culture Fit' : 
                     interviewType === 'SYSTEM_DESIGN' ? 'System Design' : 
                     interviewType === 'MANAGERIAL' ? 'Managerial Round' : interviewType} 
                    {` (${mode === 'ONLINE' ? 'Online' : 'In-Person'})`}
                  </strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 500 }}>Duration</span>
                  <strong style={{ color: '#0f172a' }}>{durationMinutes} Minutes</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 500 }}>Date</span>
                  <strong style={{ color: '#0f172a', display: 'block', lineHeight: '1.25' }}>
                    {(() => {
                      const res = getFormattedSummaryDate(scheduledDate);
                      return res ? res.dateLine : '';
                    })()}
                  </strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 500 }}>Time</span>
                  <strong style={{ color: '#0f172a', display: 'block', lineHeight: '1.25' }}>
                    {(() => {
                      const res = getFormattedSummaryDate(scheduledDate);
                      return res ? res.timeLine : '';
                    })()}
                  </strong>
                </div>
              </div>
              <div style={{ fontSize: '0.825rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.5rem', marginTop: '0.25rem' }}>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 500 }}>Interviewer(s)</span>
                <strong style={{ color: '#0f172a' }}>
                  {availableInterviewers
                    .filter(inv => selectedInterviewerIds.includes(inv.id))
                    .map(inv => inv.full_name)
                    .join(', ')}
                </strong>
              </div>
            </div>
          )}

          <div style={modalStyles.footer}>
            <button
              type="button"
              onClick={onClose}
              style={modalStyles.cancelBtn}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={modalStyles.submitBtn}
              disabled={loading}
            >
              {loading ? 'Saving...' : (existingInterview ? 'Save Changes' : 'Schedule Interview')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

const modalStyles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '1rem',
    overflowY: 'auto'
  },
  container: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    maxWidth: '650px',
    width: '100%',
    padding: '1.5rem',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.2rem',
    maxHeight: '90vh',
    overflowY: 'auto'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #f1f5f9',
    paddingBottom: '1rem'
  },
  title: {
    fontSize: '1.25rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0
  },
  subtitle: {
    fontSize: '0.88rem',
    color: '#475569',
    margin: '0.25rem 0 0 0'
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#64748b',
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '6px'
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#991b1b',
    borderRadius: '8px',
    padding: '0.75rem 1rem',
    fontSize: '0.85rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem'
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.2rem'
  },
  grid2: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
    gap: '1rem'
  },
  label: {
    display: 'block',
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#334155',
    marginBottom: '0.4rem'
  },
  input: {
    width: '100%',
    padding: '0.65rem 0.85rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '0.9rem',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    boxSizing: 'border-box'
  },
  select: {
    width: '100%',
    padding: '0.65rem 0.85rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '0.9rem',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    boxSizing: 'border-box'
  },
  textarea: {
    width: '100%',
    padding: '0.65rem 0.85rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '0.9rem',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'inherit'
  },
  interviewerList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '0.5rem',
    maxHeight: '160px',
    overflowY: 'auto',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    padding: '0.5rem'
  },
  interviewerItem: {
    display: 'flex',
    alignItems: 'center',
    padding: '0.5rem 0.75rem',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    cursor: 'pointer',
    transition: 'all 0.15s'
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '0.75rem',
    borderTop: '1px solid #f1f5f9',
    paddingTop: '1rem',
    marginTop: '0.5rem'
  },
  cancelBtn: {
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#475569',
    fontWeight: 600,
    fontSize: '0.88rem',
    cursor: 'pointer'
  },
  submitBtn: {
    padding: '0.6rem 1.4rem',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#3b82f6',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.88rem',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(59, 130, 246, 0.25)'
  }
}
