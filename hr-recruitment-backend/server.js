require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const { USER_ROLES, INVITATION_STATUS } = require('./constants');
const crypto = require('crypto');
const emailService = require('./services/emailService');

const app = express();
const PORT = process.env.PORT || 5050;

app.use(cors());
app.use(express.json());

// Initialize Supabase Admin Client using Service Role Key
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("CRITICAL: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment variables.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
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

    // 5. Update Candidate record with profile id
    const { error: candidateUpdateError } = await supabase
      .from('candidates')
      .update({ candidate_user_id: profile.id })
      .eq('id', candidate.id);

    if (candidateUpdateError) {
      console.error("Candidate association error:", candidateUpdateError);
      // Rollback updates
      await supabase.from('profiles').delete().eq('id', profile.id);
      await supabase.auth.admin.deleteUser(authUserId);
      return res.status(500).json({ error: 'Failed to associate candidate record with user profile.' });
    }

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

    return res.json(candidate);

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

    return res.json({ success: true, message: 'Profile updated successfully!', candidate: updatedCandidate });

  } catch (err) {
    console.error("Profile update API error:", err);
    return res.status(500).json({ error: 'Server exception occurred while updating profile.' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});
