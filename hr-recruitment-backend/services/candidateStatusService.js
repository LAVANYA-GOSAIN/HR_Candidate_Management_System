const { CANDIDATE_STATUS } = require('../constants');

// Allowed status transition matrix
const ALLOWED_TRANSITIONS = {
  [CANDIDATE_STATUS.INVITED]: [CANDIDATE_STATUS.REGISTERED],
  [CANDIDATE_STATUS.REGISTERED]: [CANDIDATE_STATUS.DOCUMENTS_SUBMITTED],
  [CANDIDATE_STATUS.DOCUMENTS_SUBMITTED]: [CANDIDATE_STATUS.AI_VERIFIED],
  [CANDIDATE_STATUS.AI_VERIFIED]: [CANDIDATE_STATUS.UNDER_REVIEW],
  [CANDIDATE_STATUS.UNDER_REVIEW]: [CANDIDATE_STATUS.APPROVED_FOR_INTERVIEW, CANDIDATE_STATUS.REJECTED],
  [CANDIDATE_STATUS.APPROVED_FOR_INTERVIEW]: [CANDIDATE_STATUS.INTERVIEW_SCHEDULED],
  [CANDIDATE_STATUS.INTERVIEW_SCHEDULED]: [CANDIDATE_STATUS.INTERVIEW_COMPLETED, CANDIDATE_STATUS.APPROVED_FOR_INTERVIEW]
};

/**
 * Non-blocking audit logger for candidate status & action events.
 */
async function logCandidateStatusAudit(supabase, { candidateId, previousStatus, newStatus, actionType, changedBy, remarks }) {
  try {
    const auditPayload = {
      candidate_id: candidateId,
      previous_status: previousStatus || null,
      new_status: newStatus,
      action_type: actionType,
      changed_by: changedBy || null,
      remarks: remarks || null,
      created_at: new Date().toISOString()
    };

    const { error } = await supabase
      .from('candidate_status_audit')
      .insert([auditPayload]);

    if (error) {
      console.error('>>> [AUDIT] Error logging candidate status audit:', error);
    } else {
      console.log(`>>> [AUDIT] Status audit logged: candidate ${candidateId} | ${previousStatus} -> ${newStatus} (${actionType})`);
    }
  } catch (err) {
    console.error('>>> [AUDIT] Exception in logCandidateStatusAudit:', err);
  }
}

/**
 * Transition candidate status with transition matrix validation and idempotency check.
 */
async function transitionCandidateStatus(supabase, { candidateId, targetStatus, actionType, changedBy, remarks }) {
  try {
    // 1. Fetch current candidate record
    const { data: candidate, error: fetchErr } = await supabase
      .from('candidates')
      .select('*')
      .eq('id', candidateId)
      .maybeSingle();

    if (fetchErr || !candidate) {
      return { error: 'Candidate not found', statusCode: 404 };
    }

    const currentStatus = candidate.status;

    // 2. Idempotency Check: if already in target status, return success without duplicate audit log
    if (currentStatus === targetStatus) {
      return { success: true, candidate, idempotent: true };
    }

    // 3. Transition Matrix Validation
    const allowedTargets = ALLOWED_TRANSITIONS[currentStatus] || [];
    if (!allowedTargets.includes(targetStatus)) {
      return {
        error: `Invalid candidate status transition from '${currentStatus}' to '${targetStatus}'.`,
        statusCode: 400
      };
    }

    // 4. Update Candidate status in database
    const { data: updatedCandidate, error: updateErr } = await supabase
      .from('candidates')
      .update({
        status: targetStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', candidateId)
      .select()
      .maybeSingle();

    if (updateErr || !updatedCandidate) {
      console.error('>>> [STATUS SERVICE] Failed to update candidate status:', updateErr);
      return { error: 'Failed to update candidate status in database.', statusCode: 500 };
    }

    // 5. Non-blocking audit logging
    await logCandidateStatusAudit(supabase, {
      candidateId,
      previousStatus: currentStatus,
      newStatus: targetStatus,
      actionType,
      changedBy,
      remarks
    });

    return { success: true, candidate: updatedCandidate };
  } catch (err) {
    console.error('>>> [STATUS SERVICE] Exception in transitionCandidateStatus:', err);
    return { error: 'Internal server error during status transition.', statusCode: 500 };
  }
}

module.exports = {
  logCandidateStatusAudit,
  transitionCandidateStatus
};
