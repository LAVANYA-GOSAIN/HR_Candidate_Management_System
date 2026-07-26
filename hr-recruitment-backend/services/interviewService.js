const { CANDIDATE_STATUS, INTERVIEW_STATUS, INTERVIEW_RECOMMENDATION } = require('../constants');
const { transitionCandidateStatus, logCandidateStatusAudit } = require('./candidateStatusService');

/**
 * Helper to fetch a fully hydrated interview object (Interview, Candidate, Job, Panel, Feedback)
 */
async function getHydratedInterview(supabase, interviewId) {
  try {
    const { data: interview, error: intErr } = await supabase
      .from('interviews')
      .select('*')
      .eq('id', interviewId)
      .maybeSingle();

    if (intErr || !interview) return null;

    // Map schema columns to legacy frontend expectations
    interview.scheduled_date = interview.interview_date;
    interview.mode = interview.interview_mode;
    interview.location = interview.interview_location;
    interview.meeting_link = interview.interview_mode === 'ONLINE' ? interview.interview_location : null;
    interview.notes = interview.internal_notes;

    // Fetch Candidate
    const { data: candidate } = await supabase
      .from('candidates')
      .select('*')
      .eq('id', interview.candidate_id)
      .maybeSingle();

    // Fetch Job
    const { data: job } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', interview.job_id)
      .maybeSingle();

    // Fetch Panel members
    const { data: panelRows } = await supabase
      .from('interview_panel')
      .select('*, interviewer:profiles!interview_panel_interviewer_id_fkey(id, full_name, email, role)')
      .eq('interview_id', interviewId);

    // Fetch Feedback entries
    const { data: feedbackRows } = await supabase
      .from('interview_feedback')
      .select('*, interviewer:profiles!interview_feedback_interviewer_id_fkey(id, full_name, email)')
      .eq('interview_id', interviewId);

    return {
      interview,
      candidate: candidate || null,
      job: job || null,
      panel: panelRows || [],
      feedback: feedbackRows && feedbackRows.length > 0 ? (feedbackRows.length === 1 ? feedbackRows[0] : feedbackRows) : null
    };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in getHydratedInterview:', err);
    return null;
  }
}

/**
 * Schedule an Interview
 */
async function scheduleInterview(supabase, { candidateId, jobId, scheduledBy, interviewType, mode, meetingLink, location, scheduledDate, durationMinutes, notes, panelInterviewerIds }) {
  try {
    // 1. Validation: Future date check
    if (new Date(scheduledDate) < new Date()) {
      return { error: 'Cannot schedule an interview in the past.', statusCode: 400 };
    }

    // 2. Validation: Panel presence
    if (!panelInterviewerIds || !Array.isArray(panelInterviewerIds) || panelInterviewerIds.length === 0) {
      return { error: 'At least one panel interviewer must be selected.', statusCode: 400 };
    }

    // 3. Validation: Unique panel interviewers
    if (new Set(panelInterviewerIds).size !== panelInterviewerIds.length) {
      return { error: 'Panel interviewer IDs must be unique.', statusCode: 400 };
    }

    // 4. Active Candidate Interview Conflict Check (HTTP 409)
    const { data: activeInts } = await supabase
      .from('interviews')
      .select('id')
      .eq('candidate_id', candidateId)
      .in('status', [INTERVIEW_STATUS.SCHEDULED, INTERVIEW_STATUS.RESCHEDULED]);

    if (activeInts && activeInts.length > 0) {
      return { error: 'Candidate already has an active interview.', statusCode: 409 };
    }

    // 5. Interviewer Double-Booking Prevention (HTTP 409)
    const startTime = new Date(scheduledDate).getTime();
    const durationMs = (durationMinutes || 45) * 60 * 1000;
    const endTime = startTime + durationMs;

    const { data: panelConflicts } = await supabase
      .from('interview_panel')
      .select('interview_id, interviews!inner(id, interview_date, duration_minutes, status)')
      .in('interviewer_id', panelInterviewerIds)
      .in('interviews.status', [INTERVIEW_STATUS.SCHEDULED, INTERVIEW_STATUS.RESCHEDULED]);

    if (panelConflicts && panelConflicts.length > 0) {
      for (const item of panelConflicts) {
        const intObj = item.interviews;
        if (intObj) {
          const itemStart = new Date(intObj.interview_date).getTime();
          const itemEnd = itemStart + (intObj.duration_minutes || 45) * 60 * 1000;
          if (startTime < itemEnd && endTime > itemStart) {
            return { error: 'Selected interviewer already has another interview during this time.', statusCode: 409 };
          }
        }
      }
    }

    // 6. Insert Interview record
    const interviewPayload = {
      candidate_id: candidateId,
      job_id: jobId,
      interviewer_id: panelInterviewerIds[0],
      status: INTERVIEW_STATUS.SCHEDULED,
      interview_type: interviewType || 'TECHNICAL',
      interview_mode: mode || 'ONLINE',
      interview_location: (mode === 'ONLINE' ? meetingLink : location) || null,
      interview_date: new Date(scheduledDate).toISOString(),
      duration_minutes: durationMinutes || 45,
      internal_notes: notes || null,
      created_at: new Date().toISOString()
    };

    const { data: newInterview, error: insertErr } = await supabase
      .from('interviews')
      .insert([interviewPayload])
      .select()
      .maybeSingle();

    if (insertErr || !newInterview) {
      console.error('>>> [INTERVIEW SERVICE] Failed to insert interview:', insertErr);
      return { error: insertErr?.message || 'Failed to schedule interview.', statusCode: 500 };
    }

    // 7. Insert Interview Panel entries
    const panelPayloads = panelInterviewerIds.map(interviewerId => ({
      interview_id: newInterview.id,
      interviewer_id: interviewerId
    }));

    const { error: panelErr } = await supabase
      .from('interview_panel')
      .insert(panelPayloads);

    if (panelErr) {
      console.error('>>> [INTERVIEW SERVICE] Failed to insert interview panel:', panelErr);
      // Rollback interview insertion
      await supabase.from('interviews').delete().eq('id', newInterview.id);
      return { error: 'Failed to assign interview panel.', statusCode: 500 };
    }

    // 8. Transition Candidate Status to INTERVIEW_SCHEDULED
    const transitionRes = await transitionCandidateStatus(supabase, {
      candidateId,
      targetStatus: CANDIDATE_STATUS.INTERVIEW_SCHEDULED,
      actionType: 'INTERVIEW_SCHEDULED',
      changedBy: scheduledBy,
      remarks: `Interview scheduled for ${new Date(scheduledDate).toLocaleString()}`
    });

    if (transitionRes.error) {
      // Rollback
      await supabase.from('interview_panel').delete().eq('interview_id', newInterview.id);
      await supabase.from('interviews').delete().eq('id', newInterview.id);
      return { error: transitionRes.error, statusCode: transitionRes.statusCode || 500 };
    }

    const hydrated = await getHydratedInterview(supabase, newInterview.id);
    return { success: true, ...hydrated };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in scheduleInterview:', err);
    return { error: 'Internal server error during interview scheduling.', statusCode: 500 };
  }
}

/**
 * Reschedule an Interview
 */
async function rescheduleInterview(supabase, interviewId, { scheduledDate, durationMinutes, mode, meetingLink, location, notes, panelInterviewerIds, rescheduledBy }) {
  try {
    const { data: interview } = await supabase
      .from('interviews')
      .select('*')
      .eq('id', interviewId)
      .maybeSingle();

    if (!interview) return { error: 'Interview not found.', statusCode: 404 };

    if (interview.status === INTERVIEW_STATUS.COMPLETED) {
      return { error: 'Completed interviews cannot be rescheduled.', statusCode: 400 };
    }

    // Rescheduling Restriction After Feedback
    const { data: existingFeedback } = await supabase
      .from('interview_feedback')
      .select('id')
      .eq('interview_id', interviewId);

    if (existingFeedback && existingFeedback.length > 0) {
      return { error: 'Cannot reschedule an interview after feedback has been submitted by a panel interviewer.', statusCode: 400 };
    }

    if (new Date(scheduledDate) < new Date()) {
      return { error: 'Cannot reschedule an interview in the past.', statusCode: 400 };
    }

    const updatePayload = {
      interview_date: new Date(scheduledDate).toISOString(),
      duration_minutes: durationMinutes || interview.duration_minutes,
      interviewer_id: panelInterviewerIds && panelInterviewerIds.length > 0 ? panelInterviewerIds[0] : interview.interviewer_id,
      interview_mode: mode || interview.interview_mode || interview.mode,
      interview_location: (mode === 'ONLINE' ? (meetingLink !== undefined ? meetingLink : (interview.meeting_link || interview.interview_location)) : (location !== undefined ? location : (interview.interview_location || interview.location))) || null,
      internal_notes: notes !== undefined ? notes : (interview.internal_notes || interview.notes),
      status: INTERVIEW_STATUS.RESCHEDULED
    };

    const { error: updateErr } = await supabase
      .from('interviews')
      .update(updatePayload)
      .eq('id', interviewId);

    if (updateErr) {
      return { error: 'Failed to reschedule interview.', statusCode: 500 };
    }

    if (panelInterviewerIds && Array.isArray(panelInterviewerIds) && panelInterviewerIds.length > 0) {
      await supabase.from('interview_panel').delete().eq('interview_id', interviewId);
      const panelPayloads = panelInterviewerIds.map(id => ({
        interview_id: interviewId,
        interviewer_id: id
      }));
      await supabase.from('interview_panel').insert(panelPayloads);
    }

    await logCandidateStatusAudit(supabase, {
      candidateId: interview.candidate_id,
      previousStatus: CANDIDATE_STATUS.INTERVIEW_SCHEDULED,
      newStatus: CANDIDATE_STATUS.INTERVIEW_SCHEDULED,
      actionType: 'INTERVIEW_RESCHEDULED',
      changedBy: rescheduledBy,
      remarks: `Interview rescheduled to ${new Date(scheduledDate).toLocaleString()}`
    });

    const hydrated = await getHydratedInterview(supabase, interviewId);
    return { success: true, ...hydrated };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in rescheduleInterview:', err);
    return { error: 'Internal server error during rescheduling.', statusCode: 500 };
  }
}

/**
 * Cancel an Interview
 */
async function cancelInterview(supabase, interviewId, cancelledBy, cancellationReason) {
  try {
    const { data: interview } = await supabase
      .from('interviews')
      .select('*')
      .eq('id', interviewId)
      .maybeSingle();

    if (!interview) return { error: 'Interview not found.', statusCode: 404 };

    if (interview.status === INTERVIEW_STATUS.COMPLETED) {
      return { error: 'Completed interviews cannot be cancelled.', statusCode: 400 };
    }

    const { error: cancelErr } = await supabase
      .from('interviews')
      .update({
        status: INTERVIEW_STATUS.CANCELLED
      })
      .eq('id', interviewId);

    if (cancelErr) return { error: 'Failed to cancel interview.', statusCode: 500 };

    // Return candidate to APPROVED_FOR_INTERVIEW
    await transitionCandidateStatus(supabase, {
      candidateId: interview.candidate_id,
      targetStatus: CANDIDATE_STATUS.APPROVED_FOR_INTERVIEW,
      actionType: 'INTERVIEW_CANCELLED',
      changedBy: cancelledBy,
      remarks: cancellationReason || 'Interview cancelled by HR'
    });

    const hydrated = await getHydratedInterview(supabase, interviewId);
    return { success: true, ...hydrated };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in cancelInterview:', err);
    return { error: 'Internal server error during cancellation.', statusCode: 500 };
  }
}

/**
 * Mark Interview as NO_SHOW (HR Only)
 */
async function markNoShow(supabase, interviewId, markedBy) {
  try {
    const { data: interview } = await supabase
      .from('interviews')
      .select('*')
      .eq('id', interviewId)
      .maybeSingle();

    if (!interview) return { error: 'Interview not found.', statusCode: 404 };

    const { error: noShowErr } = await supabase
      .from('interviews')
      .update({
        status: INTERVIEW_STATUS.NO_SHOW
      })
      .eq('id', interviewId);

    if (noShowErr) return { error: 'Failed to mark interview as NO_SHOW.', statusCode: 500 };

    // Return candidate to APPROVED_FOR_INTERVIEW
    await transitionCandidateStatus(supabase, {
      candidateId: interview.candidate_id,
      targetStatus: CANDIDATE_STATUS.APPROVED_FOR_INTERVIEW,
      actionType: 'INTERVIEW_NO_SHOW',
      changedBy: markedBy,
      remarks: 'Candidate marked as NO_SHOW'
    });

    const hydrated = await getHydratedInterview(supabase, interviewId);
    return { success: true, ...hydrated };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in markNoShow:', err);
    return { error: 'Internal server error during NO_SHOW update.', statusCode: 500 };
  }
}

/**
 * Submit Interview Feedback (Interviewer Only)
 */
async function submitInterviewFeedback(supabase, interviewId, interviewerId, { technicalScore, communicationScore, problemSolvingScore, cultureScore, overallScore, recommendation, feedback }) {
  try {
    // 1. Check if feedback already submitted by this interviewer (HTTP 409)
    const { data: existingFb } = await supabase
      .from('interview_feedback')
      .select('id')
      .eq('interview_id', interviewId)
      .eq('interviewer_id', interviewerId)
      .maybeSingle();

    if (existingFb) {
      return { error: 'Feedback has already been submitted for this interview.', statusCode: 409 };
    }

    // 2. Score Validation (1 to 5)
    const scores = [technicalScore, communicationScore, problemSolvingScore, cultureScore];
    if (scores.some(s => typeof s !== 'number' || s < 1 || s > 5)) {
      return { error: 'All scores must be integers between 1 and 5.', statusCode: 400 };
    }

    // 3. Backend Overall Score Validation
    const expectedOverall = Math.round(scores.reduce((a, b) => a + b, 0) / 4);
    if (overallScore !== expectedOverall) {
      return { error: `Invalid overall score calculation. Expected ${expectedOverall}.`, statusCode: 400 };
    }

    // 4. Recommendation Validation
    if (!Object.values(INTERVIEW_RECOMMENDATION).includes(recommendation)) {
      return { error: 'Invalid recommendation value.', statusCode: 400 };
    }

    // 5. Insert Feedback
    const fbPayload = {
      interview_id: interviewId,
      interviewer_id: interviewerId,
      technical_score: technicalScore,
      communication_score: communicationScore,
      problem_solving_score: problemSolvingScore,
      culture_score: cultureScore,
      overall_score: overallScore,
      recommendation,
      feedback: feedback.trim(),
      submitted_at: new Date().toISOString()
    };

    const { error: insertErr } = await supabase
      .from('interview_feedback')
      .insert([fbPayload]);

    if (insertErr) {
      console.error('>>> [INTERVIEW SERVICE] Failed to insert feedback:', insertErr);
      return { error: 'Failed to submit interview feedback.', statusCode: 500 };
    }

    // 6. Check Panel Completion: Check if ALL panel members submitted feedback
    const { data: panelMembers } = await supabase
      .from('interview_panel')
      .select('interviewer_id')
      .eq('interview_id', interviewId);

    const { data: allFeedbacks } = await supabase
      .from('interview_feedback')
      .select('interviewer_id')
      .eq('interview_id', interviewId);

    const totalPanelCount = panelMembers ? panelMembers.length : 1;
    const submittedCount = allFeedbacks ? allFeedbacks.length : 1;

    const { data: interview } = await supabase
      .from('interviews')
      .select('candidate_id')
      .eq('id', interviewId)
      .maybeSingle();

    if (submittedCount >= totalPanelCount) {
      // Mark Interview COMPLETED
      await supabase
        .from('interviews')
        .update({
          status: INTERVIEW_STATUS.COMPLETED
        })
        .eq('id', interviewId);

      // Transition Candidate Status to INTERVIEW_COMPLETED
      await transitionCandidateStatus(supabase, {
        candidateId: interview.candidate_id,
        targetStatus: CANDIDATE_STATUS.INTERVIEW_COMPLETED,
        actionType: 'INTERVIEW_COMPLETED',
        changedBy: interviewerId,
        remarks: `Panel evaluation completed (${submittedCount}/${totalPanelCount} feedbacks received)`
      });
    }

    const hydrated = await getHydratedInterview(supabase, interviewId);
    return { success: true, ...hydrated };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in submitInterviewFeedback:', err);
    return { error: 'Internal server error during feedback submission.', statusCode: 500 };
  }
}

/**
 * Get Hydrated Interviews List for HR
 */
async function getHRInterviews(supabase) {
  try {
    const { data: interviews } = await supabase
      .from('interviews')
      .select('id')
      .order('interview_date', { ascending: true });

    if (!interviews || interviews.length === 0) {
      return { success: true, interviews: [] };
    }

    const list = await Promise.all(interviews.map(i => getHydratedInterview(supabase, i.id)));
    return { success: true, interviews: list.filter(Boolean) };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in getHRInterviews:', err);
    return { error: 'Failed to fetch interviews.', statusCode: 500 };
  }
}

/**
 * Get Hydrated Interviews List for Interviewer
 */
async function getInterviewerInterviews(supabase, interviewerId) {
  try {
    const { data: panelRows } = await supabase
      .from('interview_panel')
      .select('interview_id')
      .eq('interviewer_id', interviewerId);

    if (!panelRows || panelRows.length === 0) {
      return { success: true, interviews: [] };
    }

    const intIds = panelRows.map(p => p.interview_id);
    const { data: interviews } = await supabase
      .from('interviews')
      .select('id')
      .in('id', intIds)
      .order('interview_date', { ascending: true });

    if (!interviews || interviews.length === 0) {
      return { success: true, interviews: [] };
    }

    const list = await Promise.all(interviews.map(i => getHydratedInterview(supabase, i.id)));
    
    // Filter feedback to include only own feedback for this interviewer
    const filteredList = list.filter(Boolean).map(item => {
      let ownFeedback = null;
      if (Array.isArray(item.feedback)) {
        ownFeedback = item.feedback.find((f) => f.interviewer_id === interviewerId) || null;
      } else if (item.feedback && item.feedback.interviewer_id === interviewerId) {
        ownFeedback = item.feedback;
      }
      return {
        ...item,
        feedback: ownFeedback
      };
    });

    return { success: true, interviews: filteredList };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in getInterviewerInterviews:', err);
    return { error: 'Failed to fetch interviewer interviews.', statusCode: 500 };
  }
}

/**
 * Get Hydrated Interviews List for Candidate
 */
async function getCandidateInterviews(supabase, candidateProfileId) {
  try {
    const { data: candidate } = await supabase
      .from('candidates')
      .select('id')
      .eq('candidate_user_id', candidateProfileId)
      .maybeSingle();

    if (!candidate) {
      return { success: true, interviews: [] };
    }

    const { data: interviews } = await supabase
      .from('interviews')
      .select('id')
      .eq('candidate_id', candidate.id)
      .order('interview_date', { ascending: true });

    if (!interviews || interviews.length === 0) {
      return { success: true, interviews: [] };
    }

    const list = await Promise.all(interviews.map(i => getHydratedInterview(supabase, i.id)));
    // Candidates CANNOT view feedback comments
    const sanitizedList = list.filter(Boolean).map(item => ({
      ...item,
      feedback: null
    }));

    return { success: true, interviews: sanitizedList };
  } catch (err) {
    console.error('>>> [INTERVIEW SERVICE] Exception in getCandidateInterviews:', err);
    return { error: 'Failed to fetch candidate interviews.', statusCode: 500 };
  }
}

module.exports = {
  getHydratedInterview,
  scheduleInterview,
  rescheduleInterview,
  cancelInterview,
  markNoShow,
  submitInterviewFeedback,
  getHRInterviews,
  getInterviewerInterviews,
  getCandidateInterviews
};
