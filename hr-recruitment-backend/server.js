require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const multer = require('multer');
const { USER_ROLES, CANDIDATE_STATUS, INVITATION_STATUS } = require('./constants');
const crypto = require('crypto');
const emailService = require('./services/emailService');
const { generateResumePdf } = require('./services/resumeGenerator');
const aiVerificationService = require('./services/aiVerificationService');
const panVerificationService = require('./services/panVerificationService');
const { logCandidateStatusAudit, transitionCandidateStatus } = require('./services/candidateStatusService');
const interviewService = require('./services/interviewService');
const appConfigRoutes = require('./routes/appConfigRoutes');
const onboardingService = require('./services/onboarding/onboardingFactory');


const SINGLE_DOCUMENT_TYPES = [
  'PROFILE_PHOTO',
  'PASSPORT',
  'PAN_CARD',
  'OTHER_ID_PROOF',
  'ACADEMIC_TRANSCRIPT'
];

// AI face matching threshold configurations (runtime)
const FACE_MATCH_THRESHOLD = 0.45;
const PAN_FACE_MATCH_THRESHOLD = 0.45;


const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});
const PORT = process.env.PORT || 5050;

app.use(cors());
app.use(express.json());
app.use('/api', appConfigRoutes);


// Initialize Supabase Admin Client using Service Role Key
const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim();

if (!supabaseUrl || !supabaseSecretKey) {
  console.error("CRITICAL: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment variables.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

function isExpired(expiresAt) {
  if (!expiresAt) return false;
  let dateStr = expiresAt;
  if (!dateStr.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(dateStr)) {
    dateStr = dateStr.replace(' ', 'T') + 'Z';
  }
  return new Date(dateStr) < new Date();
}

// Endpoint to verify invitation token and get candidate details
app.get('/api/invite/verify', async (req, res) => {
  const { token } = req.query;

  if (!token) {
    return res.status(400).json({ valid: false, message: 'Invitation token is required.' });
  }

  try {
    // 1. Fetch invitation
    const { data: invitation, error: inviteError } = await supabase
      .from('candidate_invitations')
      .select('*')
      .eq('token', token)
      .maybeSingle();

    if (inviteError) {
      console.error("Error fetching invitation:", inviteError);
      return res.status(500).json({ valid: false, message: 'Internal server error while fetching invitation.' });
    }

    if (!invitation) {
      return res.status(404).json({ valid: false, message: 'Invitation not found.' });
    }

    // 2. Validate status
    if (invitation.status !== INVITATION_STATUS.PENDING) {
      return res.status(400).json({ valid: false, message: 'This invitation link has already been used or is inactive.' });
    }

    // 3. Validate expiry
    if (isExpired(invitation.expires_at)) {
      return res.status(400).json({ valid: false, message: 'This invitation link has expired.' });
    }

    // 4. Fetch candidate details
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('first_name, last_name, email')
      .eq('id', invitation.candidate_id)
      .maybeSingle();

    if (candidateError) {
      console.error("Error fetching candidate:", candidateError);
      return res.status(500).json({ valid: false, message: 'Internal server error while retrieving candidate details.' });
    }

    if (!candidate) {
      return res.status(404).json({ valid: false, message: 'Associated candidate record not found.' });
    }

    return res.json({
      valid: true,
      email: invitation.email || candidate.email,
      firstName: candidate.first_name,
      lastName: candidate.last_name
    });

  } catch (err) {
    console.error("Verify endpoint error:", err);
    return res.status(500).json({ valid: false, message: 'Server exception encountered.' });
  }
});

// Endpoint to register a candidate
app.post('/api/invite/register', async (req, res) => {
  const { token, password } = req.body;

  if (!token || !password) {
    return res.status(400).json({ error: 'Token and password are required.' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  try {
    // 1. Retrieve and validate invitation token
    const { data: invitation, error: inviteError } = await supabase
      .from('candidate_invitations')
      .select('*')
      .eq('token', token)
      .maybeSingle();

    if (inviteError || !invitation) {
      return res.status(400).json({ error: 'Invalid or expired invitation token.' });
    }

    if (invitation.status !== INVITATION_STATUS.PENDING) {
      return res.status(400).json({ error: 'This invitation has already been used.' });
    }

    if (isExpired(invitation.expires_at)) {
      return res.status(400).json({ error: 'This invitation has expired.' });
    }

    // 2. Fetch candidate info
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('*')
      .eq('id', invitation.candidate_id)
      .maybeSingle();

    if (candidateError || !candidate) {
      return res.status(404).json({ error: 'Associated candidate record not found.' });
    }

    const emailToUse = invitation.email || candidate.email;
    if (!emailToUse) {
      return res.status(400).json({ error: 'No email address found for the candidate.' });
    }

    // 3. Create Supabase Auth User
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: emailToUse,
      password: password,
      email_confirm: true
    });

    if (authError) {
      console.error("Auth creation error:", authError);
      return res.status(400).json({ error: authError.message || 'Failed to create auth credentials.' });
    }

    const authUserId = authData.user.id;

    // 4. Create Profile record with role = CANDIDATE
    const fullName = [candidate.first_name, candidate.middle_name, candidate.last_name]
      .filter(Boolean)
      .join(' ') || 'Candidate';

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert([
        {
          auth_user_id: authUserId,
          full_name: fullName,
          email: emailToUse,
          role: USER_ROLES.CANDIDATE,
          is_active: true
        }
      ])
      .select()
      .single();

    if (profileError) {
      console.error("Profile creation error:", profileError);
      // Clean up created auth user to avoid orphan auth users
      await supabase.auth.admin.deleteUser(authUserId);
      return res.status(500).json({ error: 'Failed to create user profile in database.' });
    }

    // 5. Update Candidate record with profile id and status = REGISTERED
    const { error: candidateUpdateError } = await supabase
      .from('candidates')
      .update({ 
        candidate_user_id: profile.id,
        status: 'REGISTERED'
      })
      .eq('id', candidate.id);

    if (candidateUpdateError) {
      console.error("Candidate association error:", candidateUpdateError);
      // Rollback updates
      await supabase.from('profiles').delete().eq('id', profile.id);
      await supabase.auth.admin.deleteUser(authUserId);
      return res.status(500).json({ error: 'Failed to associate candidate record with user profile.' });
    }

    // Log audit entry for Registration Completed
    await logCandidateStatusAudit(supabase, {
      candidateId: candidate.id,
      previousStatus: candidate.status || 'INVITED',
      newStatus: 'REGISTERED',
      actionType: 'SYSTEM_AUTO_UPDATE',
      changedBy: profile.id,
      remarks: 'Candidate completed portal invitation registration.'
    });

    // 6. Mark invitation status as USED
    const { error: inviteUpdateError } = await supabase
      .from('candidate_invitations')
      .update({ status: INVITATION_STATUS.USED })
      .eq('id', invitation.id);

    if (inviteUpdateError) {
      console.error("Invitation update error:", inviteUpdateError);
      // Log error but do not break UX as register succeeds
    }

    return res.json({ success: true, message: 'Candidate registered successfully!' });

  } catch (err) {
    console.error("Registration server error:", err);
    return res.status(500).json({ error: 'Server exception occurred during registration.' });
  }
});

// Endpoint to send portal invite email
app.post('/api/invite/send', async (req, res) => {
  const { candidateId } = req.body;

  if (!candidateId) {
    return res.status(400).json({ error: 'candidateId is required.' });
  }

  // 1. Authenticate caller (identify HR user via authorization header token)
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided.' });
  }

  const tokenStr = authHeader.split(' ')[1];

  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser(tokenStr);
    if (authError || !user) {
      console.error("Auth verification failed:", authError);
      return res.status(401).json({ error: 'Unauthorized: Invalid authentication session.' });
    }

    // 2. Fetch logged-in user profile role
    const { data: hrProfile, error: hrProfileError } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (hrProfileError || !hrProfile) {
      console.error("HR profile retrieval failed:", hrProfileError);
      return res.status(401).json({ error: 'Unauthorized: recruiter profile not found.' });
    }

    if (hrProfile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR recruiters can send invitations.' });
    }

    // 3. Fetch candidate details
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('*')
      .eq('id', candidateId)
      .maybeSingle();

    if (candidateError || !candidate) {
      console.error("Candidate retrieval failed:", candidateError);
      return res.status(404).json({ error: 'Candidate not found.' });
    }

    if (!candidate.email) {
      return res.status(400).json({ error: 'Candidate does not have an email address configured.' });
    }

    // 4. Check if an active pending invitation already exists for this candidate
    const { data: existingInvite, error: existingInviteError } = await supabase
      .from('candidate_invitations')
      .select('*')
      .eq('candidate_id', candidateId)
      .eq('status', INVITATION_STATUS.PENDING)
      .maybeSingle();

    if (existingInviteError) {
      console.error("Error checking existing invite:", existingInviteError);
    }

    if (existingInvite) {
      // Check if it is expired
      if (!isExpired(existingInvite.expires_at)) {
        return res.status(400).json({ error: 'An active pending invitation already exists for this candidate.' });
      }
    }

    // 5. Generate secure unique token
    const uniqueToken = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days

    // 6. Create candidate_invitations record
    const { data: newInvite, error: insertInviteError } = await supabase
      .from('candidate_invitations')
      .insert([
        {
          candidate_id: candidateId,
          email: candidate.email,
          token: uniqueToken,
          status: INVITATION_STATUS.PENDING,
          expires_at: expiresAt,
          created_by: hrProfile.id
        }
      ])
      .select()
      .single();

    if (insertInviteError) {
      console.error("Error creating invitation record:", insertInviteError);
      return res.status(500).json({ error: 'Failed to record portal invitation in database.' });
    }

    // 7. Dispatch Email
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const registrationLink = `${frontendUrl}/candidate/register?token=${uniqueToken}`;
    const candidateName = [candidate.first_name, candidate.middle_name, candidate.last_name]
      .filter(Boolean)
      .join(' ') || 'Candidate';

    const emailResult = await emailService.sendPortalInvitationEmail({
      candidateName,
      toEmail: candidate.email,
      registrationLink,
      expiresAt
    });

    if (!emailResult.success) {
      console.error("Email delivery failed:", emailResult.error);
      return res.status(500).json({ error: 'Invitation created but email delivery failed. Please check backend SMTP settings.' });
    }

    return res.json({ success: true, message: 'Portal invitation sent successfully via email.' });

  } catch (err) {
    console.error("Invite send endpoint error:", err);
    return res.status(500).json({ error: 'Server exception encountered while sending invite.' });
  }
});

// Endpoint to fetch candidate's own profile
app.get('/api/candidate/profile', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided.' });
  }

  const tokenStr = authHeader.split(' ')[1];

  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser(tokenStr);
    if (authError || !user) {
      console.error("Auth verification failed:", authError);
      return res.status(401).json({ error: 'Unauthorized: Invalid authentication session.' });
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("Profile retrieval failed:", profileError);
      return res.status(401).json({ error: 'Unauthorized: Profile not found.' });
    }

    if (profile.role !== USER_ROLES.CANDIDATE) {
      return res.status(403).json({ error: 'Forbidden: Only candidate users can access candidate profiles.' });
    }

    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('*')
      .eq('candidate_user_id', profile.id)
      .maybeSingle();

    if (candidateError) {
      console.error("Candidate fetch error:", candidateError);
      return res.status(500).json({ error: 'Failed to retrieve candidate record.' });
    }

    if (!candidate) {
      return res.status(404).json({ error: 'Candidate record not found for the logged-in user profile.' });
    }

    return res.json(enrichCandidateResponse(candidate));

  } catch (err) {
    console.error("Profile fetch API error:", err);
    return res.status(500).json({ error: 'Server exception occurred while retrieving profile.' });
  }
});

// Endpoint to update candidate's own profile details
app.put('/api/candidate/profile', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided.' });
  }

  const tokenStr = authHeader.split(' ')[1];

  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser(tokenStr);
    if (authError || !user) {
      console.error("Auth verification failed:", authError);
      return res.status(401).json({ error: 'Unauthorized: Invalid authentication session.' });
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("Profile retrieval failed:", profileError);
      return res.status(401).json({ error: 'Unauthorized: Profile not found.' });
    }

    if (profile.role !== USER_ROLES.CANDIDATE) {
      return res.status(403).json({ error: 'Forbidden: Only candidate users can modify candidate profiles.' });
    }

    // Sanitize request body - pick only allowed fields
    const allowedFields = [
      'first_name',
      'middle_name',
      'last_name',
      'phone',
      'dob',
      'gender',
      'address',
      'nationality',
      'marital_status',
      'passport_number',
      'pan_number'
    ];

    const sanitizedData = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        sanitizedData[key] = req.body[key];
      }
    }

    // Ensure we do not allow empty required fields
    const requiredFields = ['first_name', 'last_name', 'phone', 'dob', 'gender', 'address', 'nationality', 'marital_status'];
    for (const reqField of requiredFields) {
      if (sanitizedData[reqField] === '' || sanitizedData[reqField] === null || sanitizedData[reqField] === undefined) {
        return res.status(400).json({ error: `Field '${reqField}' is required and cannot be empty.` });
      }
    }

    // Ensure candidate record exists for the logged-in candidate profile
    const { data: existingCandidate, error: checkError } = await supabase
      .from('candidates')
      .select('id')
      .eq('candidate_user_id', profile.id)
      .maybeSingle();

    if (checkError) {
      console.error("Candidate existence check failed:", checkError);
      return res.status(500).json({ error: 'Failed to verify candidate profile existence.' });
    }

    if (!existingCandidate) {
      return res.status(404).json({ error: 'Candidate record not found for the logged-in user profile.' });
    }

    const { data: updatedCandidate, error: updateError } = await supabase
      .from('candidates')
      .update({
        ...sanitizedData,
        updated_at: new Date().toISOString()
      })
      .eq('candidate_user_id', profile.id)
      .select()
      .single();

    if (updateError) {
      console.error("Candidate update error:", updateError);
      return res.status(500).json({ error: 'Failed to update candidate record in database.' });
    }

    return res.json({ success: true, message: 'Profile updated successfully!', candidate: enrichCandidateResponse(updatedCandidate) });

  } catch (err) {
    console.error("Profile update API error:", err);
    return res.status(500).json({ error: 'Server exception occurred while updating profile.' });
  }
});

// Helper middleware to authenticate token and get profile
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided.' });
  }

  const tokenStr = authHeader.split(' ')[1];
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser(tokenStr);
    if (authError || !user) {
      return res.status(401).json({ error: 'Unauthorized: Invalid authentication session.' });
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("Profile retrieval failed:", profileError);
      return res.status(401).json({ error: 'Unauthorized: Profile not found.' });
    }

    req.user = user;
    req.profile = profile;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    return res.status(500).json({ error: 'Internal server error during authentication.' });
  }
}

// Middleware to verify profile is active (for HR/Interviewer paths)
async function requireActiveProfile(req, res, next) {
  if (!req.profile || !req.profile.id) {
    return res.status(401).json({ error: 'Unauthorized: Authentication profile missing.' });
  }

  try {
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('is_active')
      .eq('id', req.profile.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("Active profile lookup failed:", profileError);
      return res.status(401).json({ error: 'Unauthorized: Profile not found.' });
    }

    if (profile.is_active === false) {
      return res.status(403).json({ error: 'Access denied: This user account is inactive. Please contact an HR administrator.' });
    }

    next();
  } catch (err) {
    console.error("Active profile check error:", err);
    return res.status(500).json({ error: 'Internal server error during active account check.' });
  }
}

// Helper to enrich candidate object with camelCase verification fields for the frontend (Phase 4)
function enrichCandidateResponse(candidate) {
  if (!candidate) return null;

  const faceSimilarity = typeof candidate.face_similarity === 'number' ? candidate.face_similarity : null;
  const panFaceSimilarity = typeof candidate.pan_face_similarity === 'number' ? candidate.pan_face_similarity : null;

  // Treat thresholds as runtime configuration constants
  const faceMatchThreshold = FACE_MATCH_THRESHOLD;
  const panFaceMatchThreshold = PAN_FACE_MATCH_THRESHOLD;

  // Derive face confidence dynamically from similarity score
  let faceConfidence = null;
  if (faceSimilarity !== null) {
    if (faceSimilarity >= 0.60) {
      faceConfidence = 'HIGH';
    } else if (faceSimilarity >= faceMatchThreshold) {
      faceConfidence = 'MEDIUM';
    } else {
      faceConfidence = 'LOW';
    }
  }

  // Derive PAN face confidence dynamically from similarity score
  let panFaceConfidence = null;
  if (panFaceSimilarity !== null) {
    if (!candidate.pan_face_matched) {
      panFaceConfidence = 'NONE';
    } else if (panFaceSimilarity >= 0.60) {
      panFaceConfidence = 'HIGH';
    } else if (panFaceSimilarity >= panFaceMatchThreshold) {
      panFaceConfidence = 'MEDIUM';
    } else {
      panFaceConfidence = 'LOW';
    }
  }

  return {
    ...candidate,
    // Passport verification fields (symmetric with PAN fields)
    verificationStatus:   candidate.verification_status  || 'UNVERIFIED',
    overallConfidence:    candidate.overall_confidence   || null,
    passportNumber:       candidate.passport_number      || null,
    faceMatched:          !!candidate.face_matched,
    faceConfidence:       faceConfidence,
    faceSimilarity:       faceSimilarity,
    faceMatchThreshold:   faceMatchThreshold,
    verificationErrors:   candidate.verification_errors  || [],
    lastVerificationTime: candidate.verification_timestamp || null,
    verificationSummary: {
      ocrPassed:   !!candidate.ocr_passed,
      mrzPassed:   !!candidate.mrz_passed,
      faceMatched: !!candidate.face_matched
    },
    // PAN card verification fields (symmetric with Passport fields)
    panVerificationStatus:  candidate.pan_verification_status  || 'UNVERIFIED',
    panFaceConfidence:      panFaceConfidence,
    panFaceMatched:         !!candidate.pan_face_matched,
    panFaceSimilarity:      panFaceSimilarity,
    panFaceMatchThreshold:  panFaceMatchThreshold,
    panVerificationErrors:  candidate.pan_verification_errors   || [],
    panVerificationTime:    candidate.pan_verification_timestamp || null
  };
}

// Helper to check candidate ownership
async function verifyCandidateAccess(profile, candidateId) {
  if (profile.role === USER_ROLES.HR || profile.role === USER_ROLES.INTERVIEWER) {
    return true;
  }
  if (profile.role === USER_ROLES.CANDIDATE) {
    const { data: candidate, error } = await supabase
      .from('candidates')
      .select('id')
      .eq('candidate_user_id', profile.id)
      .maybeSingle();

    if (error || !candidate) return false;
    return candidate.id === candidateId;
  }
  return false;
}

// POST /api/candidate/resume
// Upload candidate resume
app.post('/api/candidate/resume', requireAuth, upload.single('resume'), async (req, res) => {
  console.log(">>> [API] POST /api/candidate/resume: Endpoint hit");
  const file = req.file;

  if (file && file.originalname) {
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
  }

  if (!file) {
    console.error(">>> [API] POST /api/candidate/resume: No file uploaded");
    return res.status(400).json({ error: 'No file uploaded. Please upload a file with field name "resume".' });
  }

  console.log(`>>> [API] POST /api/candidate/resume: File received: "${file.originalname}" (${file.size} bytes)`);

  // File size validation
  if (file.size > 5 * 1024 * 1024) {
    console.error(">>> [API] POST /api/candidate/resume: File size exceeds limit");
    return res.status(400).json({ error: 'File size exceeds the 5MB limit.' });
  }

  // File type validation (PDF, DOC, DOCX)
  const allowedMimeTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];
  const allowedExtensions = ['.pdf', '.doc', '.docx'];
  const ext = file.originalname.substring(file.originalname.lastIndexOf('.')).toLowerCase();

  if (!allowedMimeTypes.includes(file.mimetype) && !allowedExtensions.includes(ext)) {
    console.error(`>>> [API] POST /api/candidate/resume: Invalid file type: ${file.mimetype} (${ext})`);
    return res.status(400).json({ error: 'Invalid file type. Only PDF, DOC, and DOCX files are allowed.' });
  }

  try {
    console.log(`>>> [API] POST /api/candidate/resume: Authenticated user: ${req.user.email} (Role: ${req.profile.role})`);

    // Get candidate ID for the logged-in user profile
    console.log(">>> [1/4 AUTH & AUTHZ] Querying candidate record from DB...");
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('id')
      .eq('candidate_user_id', req.profile.id)
      .maybeSingle();

    if (candidateError) {
      console.error(">>> [1/4 AUTH & AUTHZ] Candidate fetch error:", candidateError);
      return res.status(500).json({ error: 'Failed to retrieve candidate record.' });
    }

    if (!candidate) {
      console.error(">>> [1/4 AUTH & AUTHZ] Candidate record not found for profile:", req.profile.id);
      return res.status(404).json({ error: 'Candidate record not found.' });
    }

    const candidateId = candidate.id;
    console.log(">>> [1/4 AUTH & AUTHZ] Candidate record found. Candidate ID:", candidateId);

    const cleanedFilename = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storagePath = `candidate-documents/${candidateId}/resume/${cleanedFilename}`;

    // Find the currently active resume (if any) to support rollback reactivation
    const { data: currentActive } = await supabase
      .from('candidate_documents')
      .select('id')
      .eq('candidate_id', candidateId)
      .eq('document_type', 'RESUME')
      .eq('is_active', true)
      .maybeSingle();

    // Step 1: Upload file to Supabase Storage
    console.log(`>>> [1/3 STORAGE UPLOAD] Uploading file to bucket: "candidate-documents" at path: "${storagePath}"...`);
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('candidate-documents')
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: true
      });

    if (uploadError) {
      console.error(">>> [1/3 STORAGE UPLOAD] Storage upload failed:", uploadError);
      return res.status(500).json({ error: `Storage upload failed: ${uploadError.message}` });
    }

    console.log(">>> [1/3 STORAGE UPLOAD] Storage upload completed successfully! Path:", storagePath);

    // Step 2: Deactivate previous resumes to satisfy unique_active_resume_per_candidate index
    console.log(">>> [2/3 DEACTIVATION] Deactivating all previous active resumes...");
    const { error: deactivateError } = await supabase
      .from('candidate_documents')
      .update({ is_active: false })
      .eq('candidate_id', candidateId)
      .eq('document_type', 'RESUME');

    if (deactivateError) {
      console.error(">>> [2/3 DEACTIVATION] Deactivation failed with error:", deactivateError);
      console.log(`>>> [2/3 DEACTIVATION] ROLLBACK: Removing uploaded file from storage: "${storagePath}"...`);
      await supabase.storage.from('candidate-documents').remove([storagePath]);
      return res.status(500).json({ error: `Failed to deactivate previous resumes: ${deactivateError.message}` });
    }

    // Step 3: Insert record into database
    console.log(">>> [3/3 DATABASE INSERT] Inserting document record into candidate_documents table...");

    const insertPayload = {
      candidate_id: candidateId,
      document_type: 'RESUME',
      file_name: file.originalname,
      file_url: storagePath,
      requires_ai: false,
      ai_status: 'NOT_REQUIRED',
      resume_source: 'UPLOADED',
      is_active: true,
      uploaded_at: new Date().toISOString()
    };

    const { data: docRecord, error: insertError } = await supabase
      .from('candidate_documents')
      .insert([insertPayload])
      .select()
      .maybeSingle();

    if (insertError || !docRecord) {
      const errMsg = insertError ? insertError.message : 'No document record returned from insertion.';
      console.error(">>> [3/3 DATABASE INSERT] Database insert failed with error:", errMsg);

      // Rollback deactivation: reactivate the old resume
      if (currentActive) {
        console.log(`>>> [3/3 DATABASE INSERT] ROLLBACK: Reactivating previous active resume ID: "${currentActive.id}"...`);
        await supabase
          .from('candidate_documents')
          .update({ is_active: true })
          .eq('id', currentActive.id);
      }

      console.log(`>>> [3/3 DATABASE INSERT] ROLLBACK: Removing uploaded file from storage: "${storagePath}"...`);
      await supabase.storage.from('candidate-documents').remove([storagePath]);
      console.log(">>> [3/3 DATABASE INSERT] ROLLBACK: Finished rollback process");
      return res.status(500).json({ error: `Database logging failed: ${errMsg}` });
    }

    console.log(">>> [3/3 DATABASE INSERT] Database record logged successfully! ID:", docRecord.id);
    return res.json({ success: true, message: 'Resume uploaded successfully.', document: docRecord });

  } catch (err) {
    console.error(">>> [API] POST /api/candidate/resume: Route exception thrown:", err);
    return res.status(500).json({ error: 'Server exception encountered during resume upload.' });
  }
});

// ---------------------------------------------------------------------------
// Verification trigger helpers (called from the document-upload handler)
// ---------------------------------------------------------------------------

/**
 * Triggers Passport + selfie face/OCR/MRZ verification for a candidate.
 * @param {string}  candidateId       - Target candidate UUID
 * @param {Buffer}  passportBuffer    - In-memory buffer for the passport image
 * @param {string}  passportFilename  - Original filename of the passport
 * @param {Buffer}  selfieBuffer      - In-memory buffer for the profile photo
 * @param {string}  selfieFilename    - Original filename of the profile photo
 */
async function checkAndTransitionToAIVerified(candidateId) {
  try {
    const { data: candidate, error } = await supabase
      .from('candidates')
      .select('status, verification_status, pan_verification_status')
      .eq('id', candidateId)
      .maybeSingle();

    if (error || !candidate) return;

    const passportSuccess = ['VERIFIED', 'VERIFIED_WITH_WARNINGS'].includes(candidate.verification_status);
    const panSuccess = ['VERIFIED', 'VERIFIED_WITH_WARNINGS'].includes(candidate.pan_verification_status);

    if (passportSuccess && panSuccess && candidate.status === 'DOCUMENTS_SUBMITTED') {
      console.log(`>>> [PIPELINE] Both Passport & PAN verifications succeeded. Transitioning candidate ${candidateId} to AI_VERIFIED...`);
      const { error: updateError } = await supabase
        .from('candidates')
        .update({ status: 'AI_VERIFIED' })
        .eq('id', candidateId);
      if (updateError) {
        console.error(">>> [PIPELINE] Failed to transition to AI_VERIFIED:", updateError);
      } else {
        await logCandidateStatusAudit(supabase, {
          candidateId,
          previousStatus: 'DOCUMENTS_SUBMITTED',
          newStatus: 'AI_VERIFIED',
          actionType: 'SYSTEM_AUTO_UPDATE',
          remarks: 'Both Passport & PAN card face verification passed successfully.'
        });
      }
    }
  } catch (err) {
    console.error(">>> [PIPELINE] Error in checkAndTransitionToAIVerified:", err);
  }
}

async function triggerPassportVerification(candidateId, passportBuffer, passportFilename, selfieBuffer, selfieFilename) {
  try {
    console.log(`>>> [PASSPORT PIPELINE] Invoking verifyCandidate for candidate: ${candidateId}`);
    console.log(`>>> [PASSPORT PIPELINE] Passport: ${passportFilename} (${passportBuffer.length} bytes)`);
    console.log(`>>> [PASSPORT PIPELINE] Selfie:   ${selfieFilename} (${selfieBuffer.length} bytes)`);

    const aiResult = await aiVerificationService.verifyCandidate(
      passportBuffer,
      selfieBuffer,
      passportFilename,
      selfieFilename
    );

    console.log(`>>> [PASSPORT PIPELINE] Result: ${aiResult.status}`);

    const candidateUpdates = {
      verification_status:    aiResult.status,
      overall_confidence:     aiResult.overallConfidence,
      ocr_passed:             aiResult.summary.ocrPassed,
      mrz_passed:             aiResult.summary.mrzPassed,
      face_matched:           aiResult.summary.faceMatched,
      face_similarity:        typeof aiResult.faceVerification?.similarity === 'number' ? aiResult.faceVerification.similarity : null,
      verification_errors:    aiResult.errors || [],
      verification_timestamp: new Date().toISOString()
    };

    if (aiResult.mrz && aiResult.mrz.passportNumber) {
      candidateUpdates.passport_number = aiResult.mrz.passportNumber;
    }

    const { error: updateError } = await supabase
      .from('candidates')
      .update(candidateUpdates)
      .eq('id', candidateId);

    if (updateError) {
      console.error(`>>> [PASSPORT PIPELINE] Failed to save result:`, updateError);
    } else {
      await checkAndTransitionToAIVerified(candidateId);
    }

  } catch (verifErr) {
    console.error(`>>> [PASSPORT PIPELINE] Verification failed:`, verifErr.message);

    const { error: fallbackError } = await supabase
      .from('candidates')
      .update({
        verification_status:    'FAILED',
        verification_errors:    [verifErr.message],
        verification_timestamp: new Date().toISOString()
      })
      .eq('id', candidateId);

    if (fallbackError) {
      console.error(`>>> [PASSPORT PIPELINE] Failed to save FAILED fallback:`, fallbackError);
    }
  }
}

/**
 * Triggers PAN card face verification for a candidate.
 * @param {string}  candidateId      - Target candidate UUID
 * @param {Buffer}  panBuffer        - In-memory buffer for the PAN card image
 * @param {string}  panFilename      - Original filename of the PAN card
 * @param {Buffer}  selfieBuffer     - In-memory buffer for the profile photo
 * @param {string}  selfieFilename   - Original filename of the profile photo
 */
async function triggerPanVerification(candidateId, panBuffer, panFilename, selfieBuffer, selfieFilename) {
  try {
    console.log(`>>> [PAN PIPELINE] Invoking verifyPanFace for candidate: ${candidateId}`);
    console.log(`>>> [PAN PIPELINE] PAN card: ${panFilename} (${panBuffer.length} bytes)`);
    console.log(`>>> [PAN PIPELINE] Selfie:   ${selfieFilename} (${selfieBuffer.length} bytes)`);

    const panResult = await panVerificationService.verifyPanFace(
      panBuffer,
      selfieBuffer,
      panFilename,
      selfieFilename
    );

    console.log(`>>> [PAN PIPELINE] Result: ${panResult.status}, faceMatched: ${panResult.faceMatched}, similarity: ${panResult.similarity}`);

    const { error: panUpdateError } = await supabase
      .from('candidates')
      .update({
        pan_verification_status:    panResult.status,
        pan_face_matched:           panResult.faceMatched,
        pan_face_similarity:        typeof panResult.similarity === 'number' ? panResult.similarity : null,
        pan_verification_errors:    panResult.errors || [],
        pan_verification_timestamp: new Date().toISOString()
      })
      .eq('id', candidateId);

    if (panUpdateError) {
      console.error(`>>> [PAN PIPELINE] Failed to save result:`, panUpdateError);
    } else {
      await checkAndTransitionToAIVerified(candidateId);
    }

  } catch (panErr) {
    console.error(`>>> [PAN PIPELINE] Verification failed:`, panErr.message);

    const { error: panFallbackError } = await supabase
      .from('candidates')
      .update({
        pan_verification_status:    'FAILED',
        pan_verification_errors:    [panErr.message],
        pan_verification_timestamp: new Date().toISOString()
      })
      .eq('id', candidateId);

    if (panFallbackError) {
      console.error(`>>> [PAN PIPELINE] Failed to save FAILED fallback:`, panFallbackError);
    }
  }
}

// POST /api/candidate/document-upload
// Upload any verification/identity/academic documents
app.post('/api/candidate/document-upload', requireAuth, upload.single('file'), async (req, res) => {
  console.log(">>> [API] POST /api/candidate/document-upload: Endpoint hit");
  const file = req.file;

  if (file && file.originalname) {
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
  }

  const { document_type, validation_result } = req.body;

  console.log(`\n[DOCUMENT UPLOAD]\nUser: ${req.user ? req.user.email : 'Unknown'}\nFile: ${file ? file.originalname : 'No File'}\nDocument Type: ${document_type || 'No Type'}\n`);

  if (!file) {
    console.error(">>> [API] POST /api/candidate/document-upload: No file uploaded");
    return res.status(400).json({ error: 'No file uploaded. Please upload a file with field name "file".' });
  }

  if (!document_type) {
    console.error(">>> [API] POST /api/candidate/document-upload: No document_type provided");
    return res.status(400).json({ error: 'document_type is required.' });
  }

  const allowedTypes = [
    'PROFILE_PHOTO',
    'PASSPORT',
    'PAN_CARD',
    'OTHER_ID_PROOF',
    'ACADEMIC_TRANSCRIPT',
    'CERTIFICATE',
    'INTERNSHIP_CERTIFICATE',
    'TRAINING_CERTIFICATE',
    'OTHER_DOCUMENT'
  ];

  if (!allowedTypes.includes(document_type)) {
    console.error(`>>> [API] POST /api/candidate/document-upload: Invalid document_type: ${document_type}`);
    return res.status(400).json({ error: `Invalid document_type. Allowed types: ${allowedTypes.join(', ')}` });
  }

  console.log(`>>> [API] POST /api/candidate/document-upload: File received: "${file.originalname}" (${file.size} bytes) for type ${document_type}`);

  // File size validation: 5MB
  if (file.size > 5 * 1024 * 1024) {
    console.error(">>> [API] POST /api/candidate/document-upload: File size exceeds limit");
    return res.status(400).json({ error: 'File size exceeds the 5MB limit.' });
  }

  try {
    console.log(`>>> [API] POST /api/candidate/document-upload: Authenticated user: ${req.user.email} (Role: ${req.profile.role})`);

    // Get candidate ID and status
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('id, status')
      .eq('candidate_user_id', req.profile.id)
      .maybeSingle();

    if (candidateError || !candidate) {
      console.error(">>> [API] POST /api/candidate/document-upload: Candidate record not found", candidateError);
      return res.status(404).json({ error: 'Candidate record not found.' });
    }

    const candidateId = candidate.id;
    const cleanedFilename = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storagePath = `candidate-documents/${candidateId}/${document_type.toLowerCase()}/${cleanedFilename}`;

    const isSingleDoc = SINGLE_DOCUMENT_TYPES.includes(document_type);

    // Fetch existing documents of this type for deletion/deactivation later
    const { data: previousDocs } = await supabase
      .from('candidate_documents')
      .select('id, file_url')
      .eq('candidate_id', candidateId)
      .eq('document_type', document_type);

    // Find the currently active document of this type to support rollback reactivation (only for soft-deactivation flow)
    const { data: currentActive } = await supabase
      .from('candidate_documents')
      .select('id')
      .eq('candidate_id', candidateId)
      .eq('document_type', document_type)
      .eq('is_active', true)
      .maybeSingle();

    // Step 1: Upload file to private Supabase Storage
    console.log(`>>> [API] Uploading file to bucket: "candidate-documents" at path: "${storagePath}"...`);
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('candidate-documents')
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: true
      });

    if (uploadError) {
      console.error(">>> [API] Storage upload failed:", uploadError);
      return res.status(500).json({ error: `Storage upload failed: ${uploadError.message}` });
    }

    // Step 2: Deactivate previous documents of the same type (only for single-document types)
    if (isSingleDoc) {
      const { error: deactivateError } = await supabase
        .from('candidate_documents')
        .update({ is_active: false })
        .eq('candidate_id', candidateId)
        .eq('document_type', document_type);

      if (deactivateError) {
        console.error(">>> [API] Deactivation failed:", deactivateError);
        await supabase.storage.from('candidate-documents').remove([storagePath]);
        return res.status(500).json({ error: `Failed to deactivate previous documents: ${deactivateError.message}` });
      }
    }

    // Parse and enrich validation result for PROFILE_PHOTO if provided
    let parsedResult = null;
    if (validation_result) {
      try {
        const rawObj = typeof validation_result === 'string' ? JSON.parse(validation_result) : validation_result;
        if (document_type === 'PROFILE_PHOTO') {
          parsedResult = {
            provider: "MediaPipe",
            model: "blaze_face_short_range",
            validatedAt: new Date().toISOString(),
            faceDetected: rawObj.faceDetected ?? false,
            faceCount: rawObj.faceCount ?? 0,
            confidence: rawObj.confidence ?? 0,
            faceVisible: rawObj.faceVisible ?? false,
            imageQuality: rawObj.imageQuality ?? "LOW"
          };
        } else {
          parsedResult = rawObj;
        }
      } catch (e) {
        console.error(">>> [API] Failed to parse validation_result:", e);
      }
    }

    // Step 3: Insert record into database
    const insertPayload = {
      candidate_id: candidateId,
      document_type: document_type,
      file_name: file.originalname,
      file_url: storagePath,
      requires_ai: false,
      ai_status: 'NOT_REQUIRED',
      is_active: true,
      uploaded_at: new Date().toISOString(),
      verification_status: 'PENDING',
      validation_result: parsedResult,
      resume_source: null // Explicitly null to prevent triggering unique_active_resume_per_candidate
    };

    console.log("candidate_documents insert payload:", insertPayload);

    const { data: docRecord, error: insertError } = await supabase
      .from('candidate_documents')
      .insert([insertPayload])
      .select()
      .maybeSingle();

    if (insertError || !docRecord) {
      const errMsg = insertError ? insertError.message : 'No document record returned from insertion.';
      console.error(">>> [API] Database insert failed:", errMsg);

      // Rollback: reactivate old document
      if (currentActive) {
        await supabase
          .from('candidate_documents')
          .update({ is_active: true })
          .eq('id', currentActive.id);
      }
      await supabase.storage.from('candidate-documents').remove([storagePath]);
      return res.status(500).json({ error: `Database logging failed: ${errMsg}` });
    }

    // Update candidate status to DOCUMENTS_SUBMITTED if current status is REGISTERED
    if (candidate && candidate.status === 'REGISTERED') {
      console.log(`>>> [API] Candidate status is REGISTERED. Transitioning to DOCUMENTS_SUBMITTED...`);
      const { error: statusUpdateError } = await supabase
        .from('candidates')
        .update({ status: 'DOCUMENTS_SUBMITTED' })
        .eq('id', candidateId);
      if (statusUpdateError) {
        console.error(">>> [API] Failed to update candidate status to DOCUMENTS_SUBMITTED:", statusUpdateError);
      } else {
        await logCandidateStatusAudit(supabase, {
          candidateId,
          previousStatus: 'REGISTERED',
          newStatus: 'DOCUMENTS_SUBMITTED',
          actionType: 'SYSTEM_AUTO_UPDATE',
          remarks: `First document (${document_type}) uploaded.`
        });
      }
    }

    // For single-document types, permanently delete previous records from storage first, then database
    console.log(">>> [DEBUG] isSingleDoc:", isSingleDoc, "previousDocs:", previousDocs);
    if (isSingleDoc && previousDocs && previousDocs.length > 0) {
      for (const oldDoc of previousDocs) {
        // Defensive check: Do not delete the newly created document
        if (oldDoc.id === docRecord.id) {
          console.log(`>>> [DEBUG] Skipping deletion for new document record: ID ${oldDoc.id}`);
          continue;
        }

        // Only delete from storage if the file path is different from the newly uploaded storagePath.
        // If they are the same (same filename), the new file has already overwritten the old one in storage.
        if (oldDoc.file_url !== storagePath) {
          console.log(`>>> [DEBUG] Deleting previous single-document file from storage: "${oldDoc.file_url}"`);
          const { data: delStorageData, error: storageDelError } = await supabase.storage
            .from('candidate-documents')
            .remove([oldDoc.file_url]);

          console.log(">>> [DEBUG] Storage delete result:", { data: delStorageData, error: storageDelError });

          if (storageDelError) {
            console.error(`>>> [API] Failed to delete old file "${oldDoc.file_url}" from storage:`, storageDelError);
            // If storage deletion fails, keep the database record intact to prevent inconsistent state
            continue;
          }

          // Wait! Let's check: does storage remove return an empty array if file wasn't found or failed to delete?
          // Let's print if data is empty as well
          if (!delStorageData || delStorageData.length === 0) {
            console.warn(`>>> [DEBUG] Storage delete returned empty data array for "${oldDoc.file_url}". Storage might not have deleted the file.`);
          }
        } else {
          console.log(`>>> [DEBUG] Skipping storage delete for "${oldDoc.file_url}" as it matches the new file path (already overwritten by upsert).`);
        }

        console.log(`>>> [DEBUG] Deleting previous single-document record from database: ID ${oldDoc.id}`);
        const { error: dbDelError } = await supabase
          .from('candidate_documents')
          .delete()
          .eq('id', oldDoc.id);

        console.log(">>> [DEBUG] Database delete result:", { error: dbDelError });

        if (dbDelError) {
          console.error(`>>> [API] Failed to delete old database record for ID ${oldDoc.id}:`, dbDelError);
        }
      }
    }

    // Trigger Passport verification if PASSPORT or PROFILE_PHOTO was just uploaded
    if (document_type === 'PASSPORT' || document_type === 'PROFILE_PHOTO') {
      const passportOtherType = document_type === 'PASSPORT' ? 'PROFILE_PHOTO' : 'PASSPORT';

      console.log(`>>> [API] Checking for active ${passportOtherType} to trigger Passport verification...`);
      const { data: passportOtherDoc, error: passportOtherDocError } = await supabase
        .from('candidate_documents')
        .select('*')
        .eq('candidate_id', candidateId)
        .eq('document_type', passportOtherType)
        .eq('is_active', true)
        .maybeSingle();

      if (passportOtherDoc && !passportOtherDocError) {
        console.log(`>>> [API] Found active ${passportOtherType}. Triggering Passport verification...`);

        const { data: passportDownloadData, error: passportDownloadError } = await supabase.storage
          .from('candidate-documents')
          .download(passportOtherDoc.file_url);

        if (!passportDownloadError && passportDownloadData) {
          const otherDocBuffer = Buffer.from(await passportDownloadData.arrayBuffer());

          const passportBuffer   = document_type === 'PASSPORT'     ? file.buffer    : otherDocBuffer;
          const selfieBuffer     = document_type === 'PROFILE_PHOTO' ? file.buffer   : otherDocBuffer;
          const passportFilename = document_type === 'PASSPORT'     ? file.originalname : passportOtherDoc.file_name;
          const selfieFilename   = document_type === 'PROFILE_PHOTO' ? file.originalname : passportOtherDoc.file_name;

          await triggerPassportVerification(candidateId, passportBuffer, passportFilename, selfieBuffer, selfieFilename);
        } else {
          console.error(`>>> [API] Failed to download ${passportOtherType}:`, passportDownloadError?.message);
        }
      } else {
        console.log(`>>> [API] Active ${passportOtherType} not found. Skipping Passport verification.`);
      }
    }

    // Trigger PAN verification if PAN_CARD or PROFILE_PHOTO was just uploaded
    if (document_type === 'PAN_CARD' || document_type === 'PROFILE_PHOTO') {
      const panOtherType = document_type === 'PAN_CARD' ? 'PROFILE_PHOTO' : 'PAN_CARD';

      console.log(`>>> [API] Checking for active ${panOtherType} to trigger PAN verification...`);
      const { data: panOtherDoc, error: panOtherDocError } = await supabase
        .from('candidate_documents')
        .select('*')
        .eq('candidate_id', candidateId)
        .eq('document_type', panOtherType)
        .eq('is_active', true)
        .maybeSingle();

      if (panOtherDoc && !panOtherDocError) {
        console.log(`>>> [API] Found active ${panOtherType}. Triggering PAN verification...`);

        const { data: panDownloadData, error: panDownloadError } = await supabase.storage
          .from('candidate-documents')
          .download(panOtherDoc.file_url);

        if (!panDownloadError && panDownloadData) {
          const panOtherBuffer = Buffer.from(await panDownloadData.arrayBuffer());

          const panBuffer      = document_type === 'PAN_CARD'      ? file.buffer    : panOtherBuffer;
          const panSelfie      = document_type === 'PROFILE_PHOTO' ? file.buffer    : panOtherBuffer;
          const panFilename    = document_type === 'PAN_CARD'      ? file.originalname : panOtherDoc.file_name;
          const selfieFilename = document_type === 'PROFILE_PHOTO' ? file.originalname : panOtherDoc.file_name;

          await triggerPanVerification(candidateId, panBuffer, panFilename, panSelfie, selfieFilename);
        } else {
          console.error(`>>> [API] Failed to download ${panOtherType}:`, panDownloadError?.message);
        }
      } else {
        console.log(`>>> [API] Active ${panOtherType} not found. Skipping PAN verification.`);
      }
    }

    // Generate signed URL
    const { data: signedData } = await supabase.storage
      .from('candidate-documents')
      .createSignedUrl(storagePath, 3600);

    return res.json({
      success: true,
      message: 'Document uploaded successfully.',
      document: {
        id: docRecord.id,
        document_type: docRecord.document_type,
        file_name: docRecord.file_name,
        uploaded_at: docRecord.uploaded_at,
        is_active: docRecord.is_active,
        download_url: signedData?.signedUrl || null
      }
    });

  } catch (err) {
    console.error(">>> [API] POST /api/candidate/document-upload exception:", err);
    return res.status(500).json({ error: 'Server exception encountered during document upload.' });
  }
});

// GET /api/candidate/documents
// Fetch all active verification/identity/academic documents for the authenticated candidate
app.get('/api/candidate/documents', requireAuth, async (req, res) => {
  try {
    let candidateId;
    if (req.profile.role === USER_ROLES.HR || req.profile.role === USER_ROLES.INTERVIEWER) {
      candidateId = req.query.candidateId;
    } else {
      const { data: candidate, error: candidateError } = await supabase
        .from('candidates')
        .select('id')
        .eq('candidate_user_id', req.profile.id)
        .maybeSingle();

      if (candidateError || !candidate) {
        console.error(">>> [API] GET /api/candidate/documents: Candidate record not found", candidateError);
        return res.status(404).json({ error: 'Candidate record not found.' });
      }
      candidateId = candidate.id;
    }

    if (!candidateId) {
      return res.status(400).json({ error: 'candidateId is required.' });
    }

    const { data: docs, error: docsError } = await supabase
      .from('candidate_documents')
      .select('*')
      .eq('candidate_id', candidateId)
      .eq('is_active', true)
      .order('uploaded_at', { ascending: false });

    if (docsError) {
      console.error(">>> [API] Error fetching documents from DB:", docsError);
      return res.status(500).json({ error: 'Failed to fetch candidate documents.' });
    }

    // Generate signed URLs in parallel for all candidate documents
    const docsWithSignedUrls = await Promise.all((docs || []).map(async (doc) => {
      const { data: signedData } = await supabase.storage
        .from('candidate-documents')
        .createSignedUrl(doc.file_url, 3600);
      return {
        id: doc.id,
        document_type: doc.document_type,
        file_name: doc.file_name,
        uploaded_at: doc.uploaded_at,
        ai_status: doc.ai_status,
        verification_status: doc.verification_status || 'PENDING',
        validation_result: doc.validation_result,
        download_url: signedData?.signedUrl || null
      };
    }));

    return res.json({
      success: true,
      documents: docsWithSignedUrls
    });

  } catch (err) {
    console.error("GET /api/candidate/documents exception:", err);
    return res.status(500).json({ error: 'Server exception encountered during documents retrieval.' });
  }
});

// GET /api/candidate/resume
// Fetch candidate resume details and signed download URL
app.get('/api/candidate/resume', requireAuth, async (req, res) => {
  try {
    let candidateId;
    if (req.profile.role === USER_ROLES.HR || req.profile.role === USER_ROLES.INTERVIEWER) {
      candidateId = req.query.candidateId;
    } else {
      const { data: candidate, error: candidateError } = await supabase
        .from('candidates')
        .select('id')
        .eq('candidate_user_id', req.profile.id)
        .maybeSingle();

      if (candidateError || !candidate) {
        return res.status(404).json({ error: 'Candidate record not found.' });
      }
      candidateId = candidate.id;
    }

    if (!candidateId) {
      return res.status(400).json({ error: 'candidateId is required.' });
    }

    const { data: doc, error: docError } = await supabase
      .from('candidate_documents')
      .select('*')
      .eq('candidate_id', candidateId)
      .eq('document_type', 'RESUME')
      .eq('is_active', true)
      .maybeSingle();

    if (docError) {
      console.error("Error querying candidate_documents:", docError);
      return res.status(500).json({ error: 'Failed to retrieve resume details.' });
    }

    if (!doc) {
      return res.json(null); // No active resume yet
    }

    // Generate signed URL
    const { data: signedData, error: signedError } = await supabase.storage
      .from('candidate-documents')
      .createSignedUrl(doc.file_url, 3600);

    if (signedError || !signedData) {
      console.error("Error generating signed URL:", signedError);
      return res.status(500).json({ error: 'Failed to generate secure download link.' });
    }

    return res.json({
      id: doc.id,
      file_name: doc.file_name,
      uploaded_at: doc.uploaded_at,
      resume_source: doc.resume_source,
      is_active: doc.is_active,
      download_url: signedData.signedUrl
    });

  } catch (err) {
    console.error("Get resume route exception:", err);
    return res.status(500).json({ error: 'Server exception encountered while fetching resume.' });
  }
});

// DELETE /api/candidate/resume/:documentId
// Delete candidate resume from storage and database
app.delete('/api/candidate/resume/:documentId', requireAuth, async (req, res) => {
  const { documentId } = req.params;

  try {
    // 1. Retrieve document metadata from db
    const { data: doc, error: dbError } = await supabase
      .from('candidate_documents')
      .select('*')
      .eq('id', documentId)
      .maybeSingle();

    if (dbError || !doc) {
      return res.status(404).json({ error: 'Resume document not found.' });
    }

    // 2. Auth check (only owner or HR can delete)
    if (req.profile.role !== USER_ROLES.HR) {
      const { data: candidate } = await supabase
        .from('candidates')
        .select('id')
        .eq('candidate_user_id', req.profile.id)
        .maybeSingle();

      if (!candidate || candidate.id !== doc.candidate_id) {
        return res.status(403).json({ error: 'Forbidden: You do not have permission to delete this document.' });
      }
    }

    // 3. Delete from Supabase Storage
    const { error: storageError } = await supabase.storage
      .from('candidate-documents')
      .remove([doc.file_url]);

    if (storageError) {
      console.error("Error removing file from storage:", storageError);
    }

    // 4. Delete DB record
    const { error: deleteError } = await supabase
      .from('candidate_documents')
      .delete()
      .eq('id', documentId);

    if (deleteError) {
      console.error("Error deleting DB record:", deleteError);
      return res.status(500).json({ error: `Failed to delete database record: ${deleteError.message}` });
    }

    return res.json({ success: true, message: 'Resume deleted successfully.' });
  } catch (err) {
    console.error("Delete resume route exception:", err);
    return res.status(500).json({ error: 'Server exception encountered during resume deletion.' });
  }
});

// DELETE /api/candidate/document/:documentId
// Delete candidate non-resume document from storage and database
app.delete('/api/candidate/document/:documentId', requireAuth, async (req, res) => {
  const { documentId } = req.params;

  try {
    // 1. Retrieve document metadata from db
    const { data: doc, error: dbError } = await supabase
      .from('candidate_documents')
      .select('*')
      .eq('id', documentId)
      .maybeSingle();

    if (dbError || !doc) {
      return res.status(404).json({ error: 'Document not found.' });
    }

    // 2. Keep Resume Protected: Resume management must use the dedicated Resume module only
    if (doc.document_type === 'RESUME') {
      return res.status(400).json({ error: 'Resume documents must be managed via the dedicated Resume module only.' });
    }

    // 3. Auth check (only owner or HR can delete)
    if (req.profile.role !== USER_ROLES.HR) {
      const { data: candidate } = await supabase
        .from('candidates')
        .select('id')
        .eq('candidate_user_id', req.profile.id)
        .maybeSingle();

      if (!candidate || candidate.id !== doc.candidate_id) {
        return res.status(403).json({ error: 'Forbidden: You do not have permission to delete this document.' });
      }
    }

    // 4. Delete from Supabase Storage
    const { error: storageError } = await supabase.storage
      .from('candidate-documents')
      .remove([doc.file_url]);

    if (storageError) {
      console.error("Error removing file from storage:", storageError);
    }

    // 5. Delete DB record
    const { error: deleteError } = await supabase
      .from('candidate_documents')
      .delete()
      .eq('id', documentId);

    if (deleteError) {
      console.error("Error deleting DB record:", deleteError);
      return res.status(500).json({ error: `Failed to delete database record: ${deleteError.message}` });
    }

    return res.json({ success: true, message: 'Document deleted successfully.' });
  } catch (err) {
    console.error("Delete document route exception:", err);
    return res.status(500).json({ error: 'Server exception encountered during document deletion.' });
  }
});

// POST /api/candidate/document/:documentId/verify
// Update document verification status (HR only)
app.post('/api/candidate/document/:documentId/verify', requireAuth, async (req, res) => {
  const { documentId } = req.params;
  const { status, reason } = req.body;

  try {
    // 1. Auth check: only HR can verify documents
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can verify documents.' });
    }

    if (!['VERIFIED', 'REJECTED', 'PENDING'].includes(status)) {
      return res.status(400).json({ error: 'Invalid verification status.' });
    }

    if (status === 'REJECTED' && (!reason || !reason.trim())) {
      return res.status(400).json({ error: 'Rejection reason is required.' });
    }

    // 2. Fetch document metadata
    const { data: doc, error: dbError } = await supabase
      .from('candidate_documents')
      .select('*')
      .eq('id', documentId)
      .maybeSingle();

    if (dbError || !doc) {
      return res.status(404).json({ error: 'Document not found.' });
    }

    // 3. Keep Resume Protected: Resume APIs must not be modified
    if (doc.document_type === 'RESUME') {
      return res.status(400).json({ error: 'Resume documents cannot be verified via this endpoint.' });
    }

    // 4. Prepare updates
    const updatePayload = {
      verification_status: status,
      verified_by: req.profile.id,
      verified_at: new Date().toISOString(),
      rejection_reason: status === 'REJECTED' ? reason.trim() : null,
      validation_result: status === 'REJECTED' ? { reason: reason.trim() } : { reason: null }
    };

    // 5. Update database record
    const { data: updatedDoc, error: updateError } = await supabase
      .from('candidate_documents')
      .update(updatePayload)
      .eq('id', documentId)
      .select()
      .maybeSingle();

    if (updateError || !updatedDoc) {
      console.error("Error updating document status in DB:", updateError);
      return res.status(500).json({ error: 'Failed to update document verification status.' });
    }

    // 6. Fetch candidate to get current status for audit logging
    const { data: candidate } = await supabase
      .from('candidates')
      .select('status')
      .eq('id', doc.candidate_id)
      .maybeSingle();

    const currentCandStatus = candidate?.status || 'UNKNOWN';

    // 7. Non-blocking single audit log for DOCUMENT_VERIFIED
    await logCandidateStatusAudit(supabase, {
      candidateId: doc.candidate_id,
      previousStatus: currentCandStatus,
      newStatus: currentCandStatus,
      actionType: 'DOCUMENT_VERIFIED',
      changedBy: req.profile.id,
      remarks: `Document ${doc.document_type} ${status} by HR${status === 'REJECTED' ? `: ${reason.trim()}` : ''}`
    });

    // 8. Attach verifier profile details for frontend rendering
    const verifierDetails = {
      full_name: req.profile.full_name || req.user.email,
      email: req.user.email
    };

    return res.json({
      success: true,
      document: {
        ...updatedDoc,
        verifier: verifierDetails
      }
    });

  } catch (err) {
    console.error("Document verification exception:", err);
    return res.status(500).json({ error: 'Server exception encountered during document verification.' });
  }
});

// GET /api/candidate/resume-builder-data
// Retrieves profile info, education, and experience for the candidate builder
app.get('/api/candidate/resume-builder-data', requireAuth, async (req, res) => {
  try {
    // 1. Get candidate record matching candidate_user_id
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('id, first_name, middle_name, last_name, email, phone, address, resume_summary, resume_skills, resume_projects')
      .eq('candidate_user_id', req.profile.id)
      .maybeSingle();

    if (candidateError) {
      console.error("Error fetching candidate for builder:", candidateError);
      return res.status(500).json({ error: 'Failed to retrieve candidate profile.' });
    }

    if (!candidate) {
      return res.status(404).json({ error: 'Candidate record not found.' });
    }

    const candidateId = candidate.id;

    // 2. Fetch education list
    const { data: education, error: eduError } = await supabase
      .from('candidate_education')
      .select('*')
      .eq('candidate_id', candidateId)
      .order('year_of_passing', { ascending: false });

    if (eduError) {
      console.error("Error fetching education for builder:", eduError);
    }

    // 3. Fetch experience list
    const { data: experience, error: expError } = await supabase
      .from('candidate_experience')
      .select('*')
      .eq('candidate_id', candidateId)
      .order('start_date', { ascending: false });

    if (expError) {
      console.error("Error fetching experience for builder:", expError);
    }

    return res.json({
      personalInfo: {
        first_name: candidate.first_name,
        middle_name: candidate.middle_name,
        last_name: candidate.last_name,
        email: candidate.email,
        phone: candidate.phone,
        address: candidate.address
      },
      summary: candidate.resume_summary || '',
      skills: candidate.resume_skills || [],
      projects: candidate.resume_projects || [],
      education: education || [],
      experience: experience || []
    });

  } catch (err) {
    console.error("GET /api/candidate/resume-builder-data exception:", err);
    return res.status(500).json({ error: 'Server exception encountered while fetching resume builder data.' });
  }
});

// POST /api/candidate/resume-builder-data
// Saves profile info, education list, and experience list
app.post('/api/candidate/resume-builder-data', requireAuth, async (req, res) => {
  try {
    const { personalInfo, summary, skills = [], projects = [], education = [], experience = [] } = req.body;

    // 1. Get candidate record matching candidate_user_id
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('id')
      .eq('candidate_user_id', req.profile.id)
      .maybeSingle();

    if (candidateError || !candidate) {
      return res.status(404).json({ error: 'Candidate record not found.' });
    }

    const candidateId = candidate.id;

    // 2. Update candidate profile in candidates table
    if (personalInfo) {
      const updatePayload = {
        first_name: personalInfo.first_name,
        middle_name: personalInfo.middle_name,
        last_name: personalInfo.last_name,
        email: personalInfo.email,
        phone: personalInfo.phone,
        address: personalInfo.address,
        updated_at: new Date().toISOString()
      };

      // Only set resume builder metadata if they are explicitly passed
      if (summary !== undefined) updatePayload.resume_summary = summary;
      if (skills !== undefined) updatePayload.resume_skills = skills;
      if (projects !== undefined) updatePayload.resume_projects = projects;

      const { error: updateError } = await supabase
        .from('candidates')
        .update(updatePayload)
        .eq('id', candidateId);

      if (updateError) {
        console.error("Error updating candidate profile:", updateError);
        return res.status(500).json({ error: `Failed to update candidate profile: ${updateError.message}` });
      }
    }

    console.log(">>> [BACKEND] Received POST /api/candidate/resume-builder-data");
    console.log(">>> [BACKEND] req.body.personalInfo:", JSON.stringify(personalInfo, null, 2));
    console.log(">>> [BACKEND] req.body.education:", JSON.stringify(education, null, 2));
    console.log(">>> [BACKEND] req.body.experience:", JSON.stringify(experience, null, 2));

    // Fetch DB state before transaction
    const { data: dbEduBefore } = await supabase
      .from('candidate_education')
      .select('*')
      .eq('candidate_id', candidateId);
    console.log(">>> [BACKEND] candidate_education state BEFORE transaction:", JSON.stringify(dbEduBefore, null, 2));

    const { data: dbExpBefore } = await supabase
      .from('candidate_experience')
      .select('*')
      .eq('candidate_id', candidateId);
    console.log(">>> [BACKEND] candidate_experience state BEFORE transaction:", JSON.stringify(dbExpBefore, null, 2));

    // 3. Synchronize education entries in candidate_education
    const { data: dbEdu, error: dbEduError } = await supabase
      .from('candidate_education')
      .select('id')
      .eq('candidate_id', candidateId);

    const dbEduIds = dbEdu ? dbEdu.map(e => e.id) : [];

    if (dbEduError) {
      console.error("Error fetching current DB education list:", dbEduError);
    } else {
      const incomingEduIds = education.map(e => e.id).filter(id => id && id.length === 36);
      const eduIdsToDelete = dbEduIds.filter(id => !incomingEduIds.includes(id));

      if (eduIdsToDelete.length > 0) {
        console.log(">>> [BACKEND] Deleting candidate_education entries:", eduIdsToDelete);
        const { error: deleteEduError } = await supabase
          .from('candidate_education')
          .delete()
          .in('id', eduIdsToDelete);

        if (deleteEduError) {
          console.error("Error deleting removed education entries:", deleteEduError);
        }
      }
    }

    for (const edu of education) {
      const eduData = {
        candidate_id: candidateId,
        qualification: edu.qualification,
        institute_name: edu.institute_name,
        university: edu.university,
        year_of_passing: edu.year_of_passing ? parseInt(edu.year_of_passing) : null,
        percentage: edu.percentage ? parseFloat(edu.percentage) : null
      };

      const isExisting = edu.id && dbEduIds.includes(edu.id);

      if (isExisting) {
        console.log(`>>> [BACKEND] Updating candidate_education entry id=${edu.id} with data:`, eduData);
        const { error: updateEduError } = await supabase
          .from('candidate_education')
          .update(eduData)
          .eq('id', edu.id);

        if (updateEduError) console.error("Error updating education entry:", edu.id, updateEduError);
      } else {
        if (edu.id && edu.id.length === 36) {
          eduData.id = edu.id;
        }
        console.log(">>> [BACKEND] Inserting new candidate_education entry with data:", eduData);
        const { error: insertEduError } = await supabase
          .from('candidate_education')
          .insert([eduData]);

        if (insertEduError) console.error("Error inserting education entry:", insertEduError);
      }
    }

    // 4. Synchronize experience entries in candidate_experience
    const { data: dbExp, error: dbExpError } = await supabase
      .from('candidate_experience')
      .select('id')
      .eq('candidate_id', candidateId);

    const dbExpIds = dbExp ? dbExp.map(e => e.id) : [];

    if (dbExpError) {
      console.error("Error fetching current DB experience list:", dbExpError);
    } else {
      const incomingExpIds = experience.map(e => e.id).filter(id => id && id.length === 36);
      const expIdsToDelete = dbExpIds.filter(id => !incomingExpIds.includes(id));

      if (expIdsToDelete.length > 0) {
        console.log(">>> [BACKEND] Deleting candidate_experience entries:", expIdsToDelete);
        const { error: deleteExpError } = await supabase
          .from('candidate_experience')
          .delete()
          .in('id', expIdsToDelete);

        if (deleteExpError) {
          console.error("Error deleting removed experience entries:", deleteExpError);
        }
      }
    }

    for (const exp of experience) {
      const expData = {
        candidate_id: candidateId,
        company_name: exp.company_name,
        designation: exp.designation,
        start_date: exp.start_date || null,
        end_date: exp.currently_working ? null : (exp.end_date || null),
        currently_working: !!exp.currently_working,
        responsibilities: exp.responsibilities
      };

      const isExisting = exp.id && dbExpIds.includes(exp.id);

      if (isExisting) {
        console.log(`>>> [BACKEND] Updating candidate_experience entry id=${exp.id} with data:`, expData);
        const { error: updateExpError } = await supabase
          .from('candidate_experience')
          .update(expData)
          .eq('id', exp.id);

        if (updateExpError) console.error("Error updating experience entry:", exp.id, updateExpError);
      } else {
        if (exp.id && exp.id.length === 36) {
          expData.id = exp.id;
        }
        console.log(">>> [BACKEND] Inserting new candidate_experience entry with data:", expData);
        const { error: insertExpError } = await supabase
          .from('candidate_experience')
          .insert([expData]);

        if (insertExpError) console.error("Error inserting experience entry:", insertExpError);
      }
    }

    // Fetch DB state after transaction
    const { data: dbEduAfter } = await supabase
      .from('candidate_education')
      .select('*')
      .eq('candidate_id', candidateId);
    console.log(">>> [BACKEND] candidate_education state AFTER transaction:", JSON.stringify(dbEduAfter, null, 2));

    const { data: dbExpAfter } = await supabase
      .from('candidate_experience')
      .select('*')
      .eq('candidate_id', candidateId);
    console.log(">>> [BACKEND] candidate_experience state AFTER transaction:", JSON.stringify(dbExpAfter, null, 2));

    // 5. Fetch the updated lists to return to frontend (for synchronizing UUIDs)
    const { data: updatedEdu, error: fetchEduError } = await supabase
      .from('candidate_education')
      .select('*')
      .eq('candidate_id', candidateId)
      .order('year_of_passing', { ascending: false });

    if (fetchEduError) console.error("Error fetching updated education list:", fetchEduError);

    const { data: updatedExp, error: fetchExpError } = await supabase
      .from('candidate_experience')
      .select('*')
      .eq('candidate_id', candidateId)
      .order('start_date', { ascending: false });

    if (fetchExpError) console.error("Error fetching updated experience list:", fetchExpError);

    return res.json({
      success: true,
      message: 'Resume builder data saved successfully.',
      education: updatedEdu || [],
      experience: updatedExp || []
    });

  } catch (err) {
    console.error("POST /api/candidate/resume-builder-data exception:", err);
    return res.status(500).json({ error: 'Server exception encountered while saving resume builder data.' });
  }
});

// POST /api/candidate/generate-resume-pdf
// Generates professional PDF resume in memory, uploads to Supabase, and updates candidate_documents metadata
app.post('/api/candidate/generate-resume-pdf', requireAuth, async (req, res) => {
  try {
    const builderData = req.body;

    // 1. Get candidate details matching candidate_user_id
    const { data: candidate, error: candidateError } = await supabase
      .from('candidates')
      .select('id, first_name, last_name')
      .eq('candidate_user_id', req.profile.id)
      .maybeSingle();

    if (candidateError || !candidate) {
      return res.status(404).json({ error: 'Candidate record not found.' });
    }

    const candidateId = candidate.id;

    // 2. Generate PDF using resumeGenerator helper
    console.log(">>> [GENERATE PDF] Generating PDF in memory...");
    const pdfBuffer = await generateResumePdf(builderData);
    console.log(`>>> [GENERATE PDF] PDF generated successfully: ${pdfBuffer.length} bytes`);

    const firstNameClean = (candidate.first_name || 'Resume').replace(/[^a-zA-Z0-9]/g, '');
    const lastNameClean = (candidate.last_name || '').replace(/[^a-zA-Z0-9]/g, '');
    const filename = `Resume_${firstNameClean}_${lastNameClean}_${Date.now()}.pdf`;
    const storagePath = `candidate-documents/${candidateId}/generated_resume/${filename}`;

    // Find the currently active resume (if any) to support rollback reactivation
    const { data: currentActive } = await supabase
      .from('candidate_documents')
      .select('id')
      .eq('candidate_id', candidateId)
      .eq('document_type', 'RESUME')
      .eq('is_active', true)
      .maybeSingle();

    // 3. Upload generated PDF to Supabase Storage
    console.log(`>>> [GENERATE PDF] [1/3 STORAGE UPLOAD] Uploading file to storage path: "${storagePath}"...`);
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('candidate-documents')
      .upload(storagePath, pdfBuffer, {
        contentType: 'application/pdf',
        upsert: true
      });

    if (uploadError) {
      console.error(">>> [GENERATE PDF] [1/3 STORAGE UPLOAD] Storage upload failed:", uploadError);
      return res.status(500).json({ error: `Storage upload failed: ${uploadError.message}` });
    }

    console.log(">>> [GENERATE PDF] [1/3 STORAGE UPLOAD] Storage upload completed successfully! Path:", storagePath);

    // 4. Deactivate previous resumes to satisfy unique_active_resume_per_candidate index
    console.log(">>> [GENERATE PDF] [2/3 DEACTIVATION] Deactivating all previous active resumes...");
    const { error: deactivateError } = await supabase
      .from('candidate_documents')
      .update({ is_active: false })
      .eq('candidate_id', candidateId)
      .eq('document_type', 'RESUME');

    if (deactivateError) {
      console.error(">>> [GENERATE PDF] [2/3 DEACTIVATION] Deactivation failed with error:", deactivateError);
      console.log(`>>> [GENERATE PDF] [2/3 DEACTIVATION] ROLLBACK: Removing uploaded file from storage: "${storagePath}"...`);
      await supabase.storage.from('candidate-documents').remove([storagePath]);
      return res.status(500).json({ error: `Failed to deactivate previous resumes: ${deactivateError.message}` });
    }

    // 5. Insert record into database with constraint-safe fields
    console.log(">>> [GENERATE PDF] [3/3 DATABASE INSERT] Inserting document record into candidate_documents table...");
    const { data: docRecord, error: insertError } = await supabase
      .from('candidate_documents')
      .insert([
        {
          candidate_id: candidateId,
          document_type: 'RESUME',
          file_name: filename,
          file_url: storagePath,
          requires_ai: false,
          ai_status: 'NOT_REQUIRED', // Bypasses chk_ai_status constraint successfully
          resume_source: 'GENERATED',
          is_active: true,
          uploaded_at: new Date().toISOString()
        }
      ])
      .select()
      .maybeSingle();

    if (insertError || !docRecord) {
      const errMsg = insertError ? insertError.message : 'No document record returned from insertion.';
      console.error(">>> [GENERATE PDF] [3/3 DATABASE INSERT] Database insert failed with error:", errMsg);

      // Rollback deactivation: reactivate the old resume
      if (currentActive) {
        console.log(`>>> [GENERATE PDF] [3/3 DATABASE INSERT] ROLLBACK: Reactivating previous active resume ID: "${currentActive.id}"...`);
        await supabase
          .from('candidate_documents')
          .update({ is_active: true })
          .eq('id', currentActive.id);
      }

      console.log(`>>> [GENERATE PDF] [3/3 DATABASE INSERT] ROLLBACK: Removing uploaded file from storage: "${storagePath}"...`);
      await supabase.storage.from('candidate-documents').remove([storagePath]);
      console.log(">>> [GENERATE PDF] [3/3 DATABASE INSERT] ROLLBACK: Finished rollback process");
      return res.status(500).json({ error: `Database logging failed: ${errMsg}` });
    }

    console.log(">>> [GENERATE PDF] [3/3 DATABASE INSERT] Database record logged successfully! ID:", docRecord.id);

    // 6. Generate signed URL for preview
    console.log(">>> [GENERATE PDF] Creating secure signed download URL...");
    const { data: signedData, error: signedError } = await supabase.storage
      .from('candidate-documents')
      .createSignedUrl(storagePath, 3600);

    if (signedError || !signedData) {
      console.error(">>> [GENERATE PDF] Signed URL creation failed:", signedError);
      return res.status(500).json({ error: 'Failed to generate secure viewing link.' });
    }

    console.log(">>> [GENERATE PDF] Resume builder generation succeeded! Document ID:", docRecord.id);
    return res.json({
      success: true,
      message: 'Resume generated and uploaded successfully.',
      document: docRecord,
      download_url: signedData.signedUrl
    });

  } catch (err) {
    console.error("POST /api/candidate/generate-resume-pdf exception:", err);
    return res.status(500).json({ error: 'Server exception encountered during resume PDF generation.' });
  }
});

// Explicit HR Action Endpoints

// POST /api/hr/candidates/:id/start-review
app.post('/api/hr/candidates/:id/start-review', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can start candidate review.' });
    }
    const candidateId = req.params.id;
    const result = await transitionCandidateStatus(supabase, {
      candidateId,
      targetStatus: CANDIDATE_STATUS.UNDER_REVIEW,
      actionType: 'START_REVIEW',
      changedBy: req.profile.id,
      remarks: 'HR started review'
    });
    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json({ success: true, candidate: result.candidate });
  } catch (err) {
    console.error("Error in start-review endpoint:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/hr/candidates/:id/approve
app.post('/api/hr/candidates/:id/approve', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can approve candidates.' });
    }
    const candidateId = req.params.id;
    const result = await transitionCandidateStatus(supabase, {
      candidateId,
      targetStatus: CANDIDATE_STATUS.APPROVED_FOR_INTERVIEW,
      actionType: 'HR_APPROVED',
      changedBy: req.profile.id,
      remarks: 'Approved for interview'
    });
    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json({ success: true, candidate: result.candidate });
  } catch (err) {
    console.error("Error in approve endpoint:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/hr/candidates/:id/reject
app.post('/api/hr/candidates/:id/reject', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can reject candidates.' });
    }
    const candidateId = req.params.id;
    const { remarks } = req.body;
    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'Rejection reason (remarks) is required.' });
    }
    const result = await transitionCandidateStatus(supabase, {
      candidateId,
      targetStatus: CANDIDATE_STATUS.REJECTED,
      actionType: 'HR_REJECTED',
      changedBy: req.profile.id,
      remarks: remarks.trim()
    });
    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json({ success: true, candidate: result.candidate });
  } catch (err) {
    console.error("Error in reject endpoint:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/candidate/:candidateId/status-audit
app.get('/api/candidate/:candidateId/status-audit', requireAuth, async (req, res) => {
  try {
    const { candidateId } = req.params;
    const { data: auditList, error } = await supabase
      .from('candidate_status_audit')
      .select('*, changed_by_profile:profiles!candidate_status_audit_changed_by_fkey(full_name, email)')
      .eq('candidate_id', candidateId)
      .order('created_at', { ascending: true });

    if (error) {
      const { data: fallbackList, error: fbError } = await supabase
        .from('candidate_status_audit')
        .select('*')
        .eq('candidate_id', candidateId)
        .order('created_at', { ascending: true });

      if (fbError) {
        console.error("Error fetching candidate_status_audit:", fbError);
        return res.status(500).json({ error: 'Failed to fetch status audit records.' });
      }
      return res.json({ success: true, audit: fallbackList || [] });
    }

    return res.json({ success: true, audit: auditList || [] });
  } catch (err) {
    console.error("Error in status-audit endpoint:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ==========================================================================
// INTERVIEW MANAGEMENT API ENDPOINTS
// ==========================================================================


// POST /api/hr/interviews (HR Only: schedule new interview)
app.post('/api/hr/interviews', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can schedule interviews.' });
    }
    const { candidate_id, job_id, interview_type, mode, meeting_link, location, scheduled_date, duration_minutes, notes, panel_interviewer_ids } = req.body;

    const result = await interviewService.scheduleInterview(supabase, {
      candidateId: candidate_id,
      jobId: job_id,
      scheduledBy: req.profile.id,
      interviewType: interview_type,
      mode,
      meetingLink: meeting_link,
      location,
      scheduledDate: scheduled_date,
      durationMinutes: duration_minutes,
      notes,
      panelInterviewerIds: panel_interviewer_ids
    });

    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in POST /api/hr/interviews:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/hr/interviews/:id (HR Only: reschedule interview or update internal notes)
app.put('/api/hr/interviews/:id', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can update interviews.' });
    }
    const interviewId = req.params.id;
    const { scheduled_date, duration_minutes, mode, meeting_link, location, notes, panel_interviewer_ids } = req.body;

    const result = await interviewService.rescheduleInterview(supabase, interviewId, {
      scheduledDate: scheduled_date,
      durationMinutes: duration_minutes,
      mode,
      meetingLink: meeting_link,
      location,
      notes,
      panelInterviewerIds: panel_interviewer_ids,
      rescheduledBy: req.profile.id
    });

    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in PUT /api/hr/interviews/:id:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/hr/interviews/:id (HR Only: cancel interview)
app.delete('/api/hr/interviews/:id', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can cancel interviews.' });
    }
    const interviewId = req.params.id;
    const { reason } = req.body || {};

    const result = await interviewService.cancelInterview(supabase, interviewId, req.profile.id, reason);
    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in DELETE /api/hr/interviews/:id:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/hr/interviews/:id/no-show (HR Only: mark candidate as NO_SHOW)
app.post('/api/hr/interviews/:id/no-show', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can mark interviews as NO_SHOW.' });
    }
    const interviewId = req.params.id;

    const result = await interviewService.markNoShow(supabase, interviewId, req.profile.id);
    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in POST /api/hr/interviews/:id/no-show:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/hr/interviews (HR Only: list all hydrated interviews)
app.get('/api/hr/interviews', requireAuth, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only HR can list all interviews.' });
    }
    const result = await interviewService.getHRInterviews(supabase);
    if (result.error) {
      return res.status(result.statusCode || 500).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in GET /api/hr/interviews:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/interviewer/interviews (Interviewer Only: list assigned interviews)
app.get('/api/interviewer/interviews', requireAuth, requireActiveProfile, async (req, res) => {
  try {
    if (req.profile.role !== USER_ROLES.INTERVIEWER && req.profile.role !== USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: Only Interviewers can access interviewer workspace.' });
    }
    const result = await interviewService.getInterviewerInterviews(supabase, req.profile.id);
    if (result.error) {
      return res.status(result.statusCode || 500).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in GET /api/interviewer/interviews:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/candidate/interviews (Candidate Only: list candidate's interviews read-only)
app.get('/api/candidate/interviews', requireAuth, async (req, res) => {
  try {
    const result = await interviewService.getCandidateInterviews(supabase, req.profile.id);
    if (result.error) {
      return res.status(result.statusCode || 500).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in GET /api/candidate/interviews:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/interviewer/interviews/:id/feedback (Interviewer Only: HR cannot submit feedback)
app.post('/api/interviewer/interviews/:id/feedback', requireAuth, requireActiveProfile, async (req, res) => {
  try {
    if (req.profile.role === USER_ROLES.HR) {
      return res.status(403).json({ error: 'Forbidden: HR cannot submit interviewer evaluation feedback.' });
    }
    const interviewId = req.params.id;
    const { technical_score, communication_score, problem_solving_score, culture_score, overall_score, recommendation, feedback } = req.body;

    const result = await interviewService.submitInterviewFeedback(supabase, interviewId, req.profile.id, {
      technicalScore: Number(technical_score),
      communicationScore: Number(communication_score),
      problemSolvingScore: Number(problem_solving_score),
      cultureScore: Number(culture_score),
      overallScore: Number(overall_score),
      recommendation,
      feedback
    });

    if (result.error) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    return res.json(result);
  } catch (err) {
    console.error("Error in POST /api/interviewer/interviews/:id/feedback:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// --- INTERVIEWER MANAGEMENT APIS (HR ONLY & INTERVIEWER) ---

// Helper to log administrative system audits
async function logSystemAudit(performedBy, actionType, entityType, entityId, details) {
  try {
    const { error } = await supabase
      .from('system_audit_logs')
      .insert([{
        performed_by: performedBy,
        action_type: actionType,
        entity_type: entityType,
        entity_id: entityId,
        details: details
      }]);
    if (error) {
      console.error(">>> [SYSTEM AUDIT] Error inserting system audit:", error);
    }
  } catch (err) {
    console.error(">>> [SYSTEM AUDIT] Exception in logSystemAudit:", err);
  }
}

// 1. POST /api/hr/interviewers - Create Interviewer
app.post('/api/hr/interviewers', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'HR') {
    return res.status(403).json({ error: 'Forbidden: Only HR recruiters can access this endpoint.' });
  }

  const { fullName, email, department, designation, phone, skills } = req.body;

  if (!fullName || !fullName.trim()) {
    return res.status(400).json({ error: 'Full Name is required.' });
  }
  if (!email || !email.trim()) {
    return res.status(400).json({ error: 'Email address is required.' });
  }
  if (!department || !department.trim()) {
    return res.status(400).json({ error: 'Department is required.' });
  }
  if (!designation || !designation.trim()) {
    return res.status(400).json({ error: 'Designation is required.' });
  }

  try {
    const result = await onboardingService.createInterviewer(
      { fullName, email, department, designation, phone, skills },
      req.profile.id
    );
    return res.status(201).json(result);
  } catch (err) {
    console.error("Exception in POST /api/hr/interviewers:", err);
    const status = (err.message.includes('exists') || err.message.includes('credentials')) ? 400 : 500;
    return res.status(status).json({ error: err.message || 'Internal server error' });
  }
});

// 2. GET /api/hr/interviewers - List all interviewers
app.get('/api/hr/interviewers', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'HR') {
    return res.status(403).json({ error: 'Forbidden: Only HR recruiters can access this endpoint.' });
  }

  try {
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'INTERVIEWER')
      .order('full_name', { ascending: true });

    if (profilesError) {
      console.error("Error fetching interviewer profiles:", profilesError);
      return res.status(500).json({ error: 'Failed to fetch interviewers.' });
    }

    // Fetch active interview panel entries to count active interviews per interviewer
    const { data: panelEntries, error: panelError } = await supabase
      .from('interview_panel')
      .select('interviewer_id, interviews!inner(status)');

    const activeCounts = {};
    if (panelEntries) {
      panelEntries.forEach(entry => {
        const intStatus = entry.interviews?.status;
        if (intStatus === 'SCHEDULED' || intStatus === 'RESCHEDULED') {
          activeCounts[entry.interviewer_id] = (activeCounts[entry.interviewer_id] || 0) + 1;
        }
      });
    }

    const interviewersList = profiles.map(profile => ({
      ...profile,
      activeInterviewsCount: activeCounts[profile.id] || 0
    }));

    return res.json({ success: true, interviewers: interviewersList });
  } catch (err) {
    console.error("Exception in GET /api/hr/interviewers:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// 3. GET /api/hr/interviewers/:id - Fetch single interviewer
app.get('/api/hr/interviewers/:id', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'HR') {
    return res.status(403).json({ error: 'Forbidden: Only HR recruiters can access this endpoint.' });
  }

  const { id } = req.params;

  try {
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .eq('role', 'INTERVIEWER')
      .maybeSingle();

    if (profileError || !profile) {
      return res.status(404).json({ error: 'Interviewer profile not found.' });
    }

    // Fetch assigned interviews list
    const { data: panels, error: panelError } = await supabase
      .from('interview_panel')
      .select(`
        id,
        interviews!inner(
          id,
          status,
          scheduled_date,
          interview_type,
          mode,
          meeting_link,
          candidates!inner(first_name, last_name),
          jobs!inner(job_title)
        )
      `)
      .eq('interviewer_id', id);

    const interviews = (panels || []).map(p => p.interviews).filter(Boolean);

    return res.json({ success: true, interviewer: profile, interviews });
  } catch (err) {
    console.error("Exception in GET /api/hr/interviewers/:id:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// 4. PUT /api/hr/interviewers/:id - Edit Interviewer
app.put('/api/hr/interviewers/:id', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'HR') {
    return res.status(403).json({ error: 'Forbidden: Only HR recruiters can access this endpoint.' });
  }

  const { id } = req.params;
  const { fullName, department, designation, phone, skills } = req.body;

  if (!fullName || !fullName.trim()) {
    return res.status(400).json({ error: 'Full name is required.' });
  }
  if (!department || !department.trim()) {
    return res.status(400).json({ error: 'Department is required.' });
  }
  if (!designation || !designation.trim()) {
    return res.status(400).json({ error: 'Designation is required.' });
  }

  try {
    const { data: profile, error: updateError } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        department: department.trim(),
        designation: designation.trim(),
        phone: phone ? phone.trim() : null,
        skills: skills ? skills.trim() : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('role', 'INTERVIEWER')
      .select()
      .maybeSingle();

    if (updateError || !profile) {
      console.error("Error updating interviewer:", updateError);
      return res.status(500).json({ error: 'Failed to update interviewer profile.' });
    }

    // Log System Audit Entry
    await logSystemAudit(
      req.profile.id,
      'EDIT_INTERVIEWER',
      'INTERVIEWER',
      id,
      `Interviewer ${fullName} profile updated.`
    );

    return res.json({ success: true, interviewer: profile });
  } catch (err) {
    console.error("Exception in PUT /api/hr/interviewers/:id:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// 5. POST /api/hr/interviewers/:id/toggle-status - Enable/Disable Interviewer
app.post('/api/hr/interviewers/:id/toggle-status', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'HR') {
    return res.status(403).json({ error: 'Forbidden: Only HR recruiters can access this endpoint.' });
  }

  const { id } = req.params;

  try {
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .eq('role', 'INTERVIEWER')
      .maybeSingle();

    if (fetchError || !profile) {
      return res.status(404).json({ error: 'Interviewer profile not found.' });
    }

    const currentStatus = profile.is_active;
    const targetStatus = !currentStatus;

    // Business Rule: Cannot disable interviewer if they have upcoming scheduled/rescheduled interviews
    if (!targetStatus) {
      const { data: upcomingPanels, error: panelError } = await supabase
        .from('interview_panel')
        .select(`
          id,
          interviews!inner(status)
        `)
        .eq('interviewer_id', id);

      if (upcomingPanels) {
        const hasUpcoming = upcomingPanels.some(p => p.interviews?.status === 'SCHEDULED' || p.interviews?.status === 'RESCHEDULED');
        if (hasUpcoming) {
          return res.status(409).json({ error: 'Cannot disable interviewer with upcoming scheduled interviews. Please reschedule or cancel those interviews first.' });
        }
      }
    }

    const { data: updatedProfile, error: updateError } = await supabase
      .from('profiles')
      .update({
        is_active: targetStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .maybeSingle();

    if (updateError || !updatedProfile) {
      console.error("Error toggling status:", updateError);
      return res.status(500).json({ error: 'Failed to toggle interviewer active status.' });
    }

    // Log System Audit Entry
    await logSystemAudit(
      req.profile.id,
      targetStatus ? 'ENABLE_INTERVIEWER' : 'DISABLE_INTERVIEWER',
      'INTERVIEWER',
      id,
      `Interviewer ${profile.full_name} status toggled. New Active status: ${targetStatus}.`
    );

    return res.json({ success: true, interviewer: updatedProfile });
  } catch (err) {
    console.error("Exception in POST /api/hr/interviewers/:id/toggle-status:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// 6. POST /api/hr/interviewers/:id/resend-invitation - Resend invitation
app.post('/api/hr/interviewers/:id/resend-invitation', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'HR') {
    return res.status(403).json({ error: 'Forbidden: Only HR recruiters can access this endpoint.' });
  }

  const { id } = req.params;

  try {
    const result = await onboardingService.resendInvitation(id, req.profile.id);
    return res.json(result);
  } catch (err) {
    console.error("Exception in POST /api/hr/interviewers/:id/resend-invitation:", err);
    return res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  }
});

// 7. POST /api/hr/interviewers/:id/reset-password - Send password reset
app.post('/api/hr/interviewers/:id/reset-password', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'HR') {
    return res.status(403).json({ error: 'Forbidden: Only HR recruiters can access this endpoint.' });
  }

  const { id } = req.params;

  try {
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .eq('role', 'INTERVIEWER')
      .maybeSingle();

    if (fetchError || !profile) {
      return res.status(404).json({ error: 'Interviewer profile not found.' });
    }

    // Generate recovery link
    let resetLink = null;
    try {
      const { data: linkData } = await supabase.auth.admin.generateLink({
        type: 'recovery',
        email: profile.email,
        options: { redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password` }
      });
      if (linkData && linkData.properties && linkData.properties.action_link) {
        resetLink = linkData.properties.action_link;
      }
    } catch (err) {
      console.log("generateLink recovery error, falling back to resetPasswordForEmail...");
    }

    if (!resetLink) {
      await supabase.auth.admin.resetPasswordForEmail(profile.email, {
        redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password`
      });
    }

    // Send email via Resend
    await emailService.sendInterviewerResetEmail({
      fullName: profile.full_name,
      toEmail: profile.email,
      resetLink
    });

    // Log System Audit Entry
    await logSystemAudit(
      req.profile.id,
      'RESET_PASSWORD',
      'INTERVIEWER',
      id,
      `Interviewer ${profile.full_name} password reset link generated and email sent.`
    );

    return res.json({ success: true, message: 'Password reset link sent successfully.' });
  } catch (err) {
    console.error("Exception in POST /api/hr/interviewers/:id/reset-password:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// 8. POST /api/interviewer/change-password - Password setup/change
app.post('/api/interviewer/change-password', requireAuth, requireActiveProfile, async (req, res) => {
  if (req.profile.role !== 'INTERVIEWER') {
    return res.status(403).json({ error: 'Forbidden: Only interviewers can access this endpoint.' });
  }

  const { newPassword } = req.body;

  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  try {
    // Reset password via Supabase Auth
    const { error: authError } = await supabase.auth.admin.updateUserById(req.user.id, {
      password: newPassword
    });

    if (authError) {
      console.error("Error setting password in auth:", authError);
      return res.status(400).json({ error: authError.message || 'Failed to update auth password.' });
    }

    // Update profile: set is_password_change_required = false, invitation_status = ACCEPTED
    const { data: updatedProfile, error: profileError } = await supabase
      .from('profiles')
      .update({
        is_password_change_required: false,
        invitation_status: 'ACCEPTED',
        updated_at: new Date().toISOString()
      })
      .eq('id', req.profile.id)
      .select()
      .maybeSingle();

    if (profileError || !updatedProfile) {
      console.error("Error updating profile setup fields:", profileError);
      return res.status(500).json({ error: 'Failed to update interviewer profile status.' });
    }

    // Log System Audit Entry
    await logSystemAudit(
      req.profile.id,
      'PASSWORD_SETUP_COMPLETED',
      'INTERVIEWER',
      req.profile.id,
      `Interviewer completed first-login password configuration and account setup.`
    );

    return res.json({ success: true, message: 'Password setup completed successfully.' });
  } catch (err) {
    console.error("Exception in POST /api/interviewer/change-password:", err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Global error handling middleware to ensure all errors return JSON
app.use((err, req, res, next) => {
  console.error("Unhandled server error:", err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

app.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});
