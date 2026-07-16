import React from 'react'
import { CheckCircle2, AlertCircle, Clock, FileCheck, XCircle, ShieldCheck, ShieldX } from 'lucide-react'

export interface AIVerificationProps {
  verificationStatus?: string;
  overallConfidence?: string;
  passportNumber?: string;
  verificationErrors?: string[];
  lastVerificationTime?: string;
  verificationSummary?: {
    ocrPassed: boolean;
    mrzPassed: boolean;
    faceMatched: boolean;
  };
  /** Optional title override */
  title?: string;
  /** Card type: 'passport' shows OCR/MRZ checks; 'pan' shows only Face Match. Default: 'passport' */
  cardType?: 'passport' | 'pan';
  /**
   * Who is viewing this card.
   * - 'candidate' → simplified view: only ✅/❌ Face Matched, no scores, no thresholds.
   * - 'hr' → full detail: similarity score, confidence level, threshold, failure reason.
   * Default: 'candidate'
   */
  viewerRole?: 'candidate' | 'hr';
  /** Raw face similarity score (0–1). Only shown in HR view. */
  similarity?: number | null;
  /**
   * Face match threshold from the AI pipeline (e.g. 0.45).
   * Provided by the backend — do not hardcode in the UI.
   * When undefined, the failure analysis panel will omit the threshold row.
   */
  matchThreshold?: number;
}

interface StatusConfig {
  label: string;
  color: string;
  backgroundColor: string;
  borderColor: string;
  icon: React.ComponentType<any>;
}

const STATUS_CONFIGS: Record<string, StatusConfig> = {
  VERIFIED: {
    label: 'VERIFIED',
    color: '#10b981',
    backgroundColor: '#ecfdf5',
    borderColor: 'rgba(16, 185, 129, 0.2)',
    icon: CheckCircle2
  },
  VERIFIED_WITH_WARNINGS: {
    label: 'VERIFIED WITH WARNINGS',
    color: '#d97706',
    backgroundColor: '#fffbeb',
    borderColor: 'rgba(217, 119, 6, 0.2)',
    icon: AlertCircle
  },
  PARTIALLY_VERIFIED: {
    label: 'PARTIALLY VERIFIED',
    color: '#d97706',
    backgroundColor: '#fffbeb',
    borderColor: 'rgba(217, 119, 6, 0.2)',
    icon: AlertCircle
  },
  FAILED: {
    label: 'FAILED',
    color: '#ef4444',
    backgroundColor: '#fef2f2',
    borderColor: 'rgba(239, 68, 68, 0.2)',
    icon: AlertCircle
  },
  UNVERIFIED: {
    label: 'UNVERIFIED',
    color: '#64748b',
    backgroundColor: '#f1f5f9',
    borderColor: 'rgba(100, 116, 139, 0.2)',
    icon: Clock
  }
};

export function AIVerificationCard({
  verificationStatus,
  overallConfidence,
  passportNumber,
  verificationErrors = [],
  lastVerificationTime,
  verificationSummary,
  title,
  cardType = 'passport',
  viewerRole = 'candidate',
  similarity,
  matchThreshold
}: AIVerificationProps) {
  const status = verificationStatus?.toUpperCase() || 'UNVERIFIED';
  const config = STATUS_CONFIGS[status] || STATUS_CONFIGS.UNVERIFIED;
  const StatusIcon = config.icon;
  const isHR = viewerRole === 'hr';

  const formattedTime = lastVerificationTime
    ? new Date(lastVerificationTime).toLocaleString()
    : '—';

  const summary = verificationSummary || { ocrPassed: false, mrzPassed: false, faceMatched: false };

  // Format similarity as percentage for display
  const similarityPct = typeof similarity === 'number'
    ? `${(similarity * 100).toFixed(1)}%`
    : null;

  // Only show threshold if the backend provided it
  const thresholdPct = typeof matchThreshold === 'number'
    ? `${(matchThreshold * 100).toFixed(0)}%`
    : null;

  const getIdentityStatusColor = () => {
    if (status === 'VERIFIED') return '#10b981';
    if (status === 'VERIFIED_WITH_WARNINGS') return '#d97706';
    if (status === 'FAILED') return '#ef4444';
    return '#64748b';
  };

  const getDocValidationLabel = () => {
    if (summary.ocrPassed && summary.mrzPassed) return 'PASSED';
    if (!summary.ocrPassed && !summary.mrzPassed) return 'FAILED';
    return 'WARNINGS';
  };

  const getDocValidationColor = () => {
    if (summary.ocrPassed && summary.mrzPassed) return '#10b981';
    if (!summary.ocrPassed && !summary.mrzPassed) return '#ef4444';
    return '#d97706';
  };


  const styles = {
    card: {
      backgroundColor: '#ffffff',
      border: '1px solid #e2e8f0',
      padding: '28px',
      borderRadius: '16px',
      display: 'flex',
      flexDirection: 'column' as const,
      gap: '20px',
      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.02)',
      marginBottom: '24px',
    },
    header: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderBottom: '1px solid #e2e8f0',
      paddingBottom: '12px',
    },
    titleStyle: {
      margin: 0,
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      fontSize: '1.1rem',
      fontWeight: 600,
      color: '#0f172a',
    },
    badge: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '4px 10px',
      borderRadius: '12px',
      fontSize: '0.75rem',
      fontWeight: 700,
      color: config.color,
      backgroundColor: config.backgroundColor,
      border: `1px solid ${config.borderColor}`,
    },
    unverifiedBanner: {
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      color: '#475569',
      backgroundColor: '#f8fafc',
      padding: '16px',
      borderRadius: '8px',
      border: '1px dashed #cbd5e1',
    },
    unverifiedText: {
      fontSize: '0.9rem',
      fontWeight: 500,
    },
    grid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      gap: '16px',
    },
    field: {
      display: 'flex',
      flexDirection: 'column' as const,
      gap: '4px',
    },
    label: {
      fontSize: '0.75rem',
      textTransform: 'uppercase' as const,
      letterSpacing: '0.05em',
      color: '#64748b',
      fontWeight: 600,
    },
    value: {
      fontSize: '0.95rem',
      fontWeight: 600,
      color: '#0f172a',
    },
    checksContainer: {
      marginTop: '4px',
    },
    checksGroup: {
      display: 'flex',
      flexWrap: 'wrap' as const,
      gap: '16px',
      marginTop: '8px',
    },
    checkItem: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      fontSize: '0.9rem',
      fontWeight: 500,
      color: '#334155',
    },
    errorAlert: {
      backgroundColor: 'rgba(239, 68, 68, 0.05)',
      border: '1px solid rgba(239, 68, 68, 0.1)',
      borderRadius: '8px',
      padding: '12px 16px',
    },
    errorHeader: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      color: '#ef4444',
      fontWeight: 600,
      fontSize: '0.9rem',
      marginBottom: '6px',
    },
    errorList: {
      margin: 0,
      paddingLeft: '20px',
      color: '#475569',
      fontSize: '0.85rem',
      lineHeight: '1.4',
    },
    // Candidate-facing simple face result
    simpleFaceResult: {
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '20px',
      borderRadius: '12px',
      border: '1px solid',
    },
    simpleLabel: {
      fontSize: '1rem',
      fontWeight: 600,
    },
    simpleSubLabel: {
      fontSize: '0.82rem',
      color: '#64748b',
      marginTop: '2px',
    },
    // HR failure breakdown panel
    failureBreakdown: {
      backgroundColor: 'rgba(239, 68, 68, 0.04)',
      border: '1px solid rgba(239, 68, 68, 0.15)',
      borderRadius: '12px',
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column' as const,
      gap: '10px',
    },
    failureRow: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      fontSize: '0.875rem',
    },
    failureRowLabel: {
      color: '#64748b',
      fontWeight: 500,
    },
    failureRowValue: {
      fontWeight: 600,
      color: '#ef4444',
    },
    reasonBox: {
      backgroundColor: '#fef2f2',
      border: '1px solid rgba(239, 68, 68, 0.2)',
      borderRadius: '8px',
      padding: '10px 14px',
      fontSize: '0.85rem',
      color: '#7f1d1d',
      lineHeight: '1.5',
      marginTop: '4px',
    }
  };

  // ─── CANDIDATE VIEW ──────────────────────────────────────────────────────────
  // Show only ✅/❌ face matched. No scores. No thresholds.
  if (!isHR) {
    return (
      <div style={styles.card}>
        <div style={styles.header}>
          <h3 style={styles.titleStyle}>
            <FileCheck size={20} style={{ color: '#4F5BD5' }} />
            <span>{title || (cardType === 'pan' ? 'PAN Card Verification' : 'Identity Verification')}</span>
          </h3>
          <span style={styles.badge}>
            <StatusIcon size={12} />
            {config.label}
          </span>
        </div>

        {status === 'UNVERIFIED' ? (
          <div style={styles.unverifiedBanner}>
            <Clock size={18} style={{ color: '#64748b', flexShrink: 0 }} />
            <span style={styles.unverifiedText}>
              {cardType === 'pan'
                ? 'PAN verification will begin automatically once your PAN card and Profile Photo have been uploaded.'
                : 'AI verification will begin automatically once both Passport and Profile Photo have been uploaded.'}
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Simple face match result */}
            <div style={{
              ...styles.simpleFaceResult,
              backgroundColor: summary.faceMatched ? '#ecfdf5' : '#fef2f2',
              borderColor: summary.faceMatched ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)',
            }}>
              {summary.faceMatched ? (
                <ShieldCheck size={28} style={{ color: '#10b981', flexShrink: 0 }} />
              ) : (
                <ShieldX size={28} style={{ color: '#ef4444', flexShrink: 0 }} />
              )}
              <div>
                <div style={{
                  ...styles.simpleLabel,
                  color: summary.faceMatched ? '#065f46' : '#991b1b'
                }}>
                  {summary.faceMatched ? 'Face Matched' : 'Face Not Matched'}
                </div>
                <div style={styles.simpleSubLabel}>
                  {lastVerificationTime
                    ? `Verified on ${formattedTime}`
                    : 'Verification complete'}
                </div>
              </div>
            </div>

            {/* Passport-only checks (OCR/MRZ) — candidate can see pass/fail but no scores */}
            {cardType === 'passport' && (
              <div style={styles.checksContainer}>
                <span style={styles.label}>Document Checks</span>
                <div style={styles.checksGroup}>
                  <div style={styles.checkItem}>
                    {summary.ocrPassed
                      ? <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                      : <XCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />}
                    <span>OCR (Document Validation)</span>
                  </div>
                  <div style={styles.checkItem}>
                    {summary.mrzPassed
                      ? <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                      : <XCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />}
                    <span>MRZ (Machine-Readable Zone)</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ─── HR VIEW ─────────────────────────────────────────────────────────────────
  // Full detail: similarity score, confidence, threshold, failure reasoning.
  return (
    <div style={styles.card}>
      <div style={styles.header}>
        <h3 style={styles.titleStyle}>
          <FileCheck size={20} style={{ color: '#4F5BD5' }} />
          <span>{title || (cardType === 'pan' ? 'PAN Card Verification Results' : 'AI Identity Verification Results')}</span>
        </h3>
        <span style={styles.badge}>
          <StatusIcon size={12} />
          {config.label}
        </span>
      </div>

      {status === 'UNVERIFIED' ? (
        <div style={styles.unverifiedBanner}>
          <Clock size={18} style={{ color: '#64748b', flexShrink: 0 }} />
          <span style={styles.unverifiedText}>
            {cardType === 'pan'
              ? 'PAN verification will begin automatically once PAN card and Profile Photo are both uploaded.'
              : 'AI verification will begin automatically once both Passport and Profile Photo have been uploaded.'}
          </span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* Main metric grid */}
          <div style={styles.grid}>
            <div style={styles.field}>
              <span style={styles.label}>Identity Status</span>
              <span style={{ ...styles.value, color: getIdentityStatusColor() }}>
                {status === 'VERIFIED' || status === 'VERIFIED_WITH_WARNINGS' ? '✓ VERIFIED' : '✗ FAILED'}
              </span>
            </div>
            <div style={styles.field}>
              <span style={styles.label}>Face Match</span>
              <span style={{ ...styles.value, color: summary.faceMatched ? '#10b981' : '#ef4444' }}>
                {summary.faceMatched ? '✓ Matched' : '✗ Not Matched'}
              </span>
            </div>
            {/* Similarity score — HR only */}
            {similarityPct !== null && (
              <div style={styles.field}>
                <span style={styles.label}>Similarity Score</span>
                <span style={{
                  ...styles.value,
                  color: summary.faceMatched ? '#10b981' : '#ef4444'
                }}>
                  {similarityPct}
                </span>
              </div>
            )}
            {/* Confidence — HR only */}
            {overallConfidence && (
              <div style={styles.field}>
                <span style={styles.label}>Confidence</span>
                <span style={{
                  ...styles.value,
                  color: overallConfidence === 'HIGH' ? '#10b981' : overallConfidence === 'MEDIUM' ? '#d97706' : '#ef4444'
                }}>
                  {overallConfidence}
                </span>
              </div>
            )}
            {/* Passport-specific fields */}
            {cardType === 'passport' && (
              <>
                <div style={styles.field}>
                  <span style={styles.label}>Document Validation</span>
                  <span style={{ ...styles.value, color: getDocValidationColor() }}>
                    {getDocValidationLabel()}
                  </span>
                </div>
                {passportNumber && passportNumber !== '—' && (
                  <div style={styles.field}>
                    <span style={styles.label}>Passport Number</span>
                    <span style={styles.value}>{passportNumber}</span>
                  </div>
                )}
              </>
            )}
            <div style={styles.field}>
              <span style={styles.label}>Verified At</span>
              <span style={{ ...styles.value, fontWeight: 500, color: '#334155', fontSize: '0.85rem' }}>
                {formattedTime}
              </span>
            </div>
          </div>

          {/* Pipeline checks */}
          <div style={styles.checksContainer}>
            <span style={styles.label}>Pipeline Checks</span>
            <div style={styles.checksGroup}>
              <div style={styles.checkItem}>
                {summary.faceMatched
                  ? <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                  : <XCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />}
                <span>Face Match (Required)</span>
              </div>
              {cardType === 'passport' && (
                <>
                  <div style={styles.checkItem}>
                    {summary.ocrPassed
                      ? <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                      : <XCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />}
                    <span>OCR Status (Document Validation)</span>
                  </div>
                  <div style={styles.checkItem}>
                    {summary.mrzPassed
                      ? <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                      : <XCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />}
                    <span>MRZ Status (Document Validation)</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* HR Failure Breakdown — shown when face didn't match and we have a similarity score */}
          {status === 'FAILED' && !summary.faceMatched && similarityPct !== null && (
            <div style={styles.failureBreakdown}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#ef4444', marginBottom: '4px' }}>
                Failure Analysis
              </div>
              <div style={styles.failureRow}>
                <span style={styles.failureRowLabel}>Face Match</span>
                <span style={styles.failureRowValue}>Failed</span>
              </div>
              <div style={styles.failureRow}>
                <span style={styles.failureRowLabel}>Similarity Score</span>
                <span style={{ ...styles.failureRowValue, color: '#b91c1c' }}>{similarityPct}</span>
              </div>
              {thresholdPct !== null && (
                <div style={styles.failureRow}>
                  <span style={styles.failureRowLabel}>Threshold Required</span>
                  <span style={{ ...styles.failureRowValue, color: '#64748b' }}>{thresholdPct}</span>
                </div>
              )}
              <div style={styles.reasonBox}>
                <strong>Reason:</strong>{' '}
                {thresholdPct !== null
                  ? `Face similarity score (${similarityPct}) is below the acceptance threshold (${thresholdPct}).`
                  : `Face similarity score (${similarityPct}) was insufficient for a positive match.`
                }{' '}
                The candidate's face in the {cardType === 'pan' ? 'PAN card' : 'passport'} did not sufficiently match the profile photo.
              </div>
            </div>
          )}

          {/* General error list (for pipeline errors, not face-score failures) */}
          {verificationErrors.length > 0 && (
            <div style={{
              ...styles.errorAlert,
              backgroundColor: status === 'VERIFIED_WITH_WARNINGS' ? 'rgba(217, 119, 6, 0.05)' : 'rgba(239, 68, 68, 0.05)',
              borderColor: status === 'VERIFIED_WITH_WARNINGS' ? 'rgba(217, 119, 6, 0.1)' : 'rgba(239, 68, 68, 0.1)'
            }}>
              <div style={{
                ...styles.errorHeader,
                color: status === 'VERIFIED_WITH_WARNINGS' ? '#d97706' : '#ef4444'
              }}>
                <AlertCircle size={16} />
                <span>{status === 'VERIFIED_WITH_WARNINGS' ? 'Verification Warnings Detected' : 'Verification Errors Detected'}</span>
              </div>
              <ul style={styles.errorList}>
                {verificationErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
