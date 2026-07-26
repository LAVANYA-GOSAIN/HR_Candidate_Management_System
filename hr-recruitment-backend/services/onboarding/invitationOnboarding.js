const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const emailService = require('../emailService');
const auditService = require('../auditService');

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim();

const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

async function createInterviewer({ fullName, email, department, designation, phone, skills }, performedById) {
  // Check if profile already exists for this email
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email.trim().toLowerCase())
    .maybeSingle();

  if (existingProfile) {
    throw new Error('An account with this email address already exists.');
  }

  // Generate placeholder random password for createUser
  const temporaryPassword = crypto.randomUUID() + 'A1!';

  // Step 1: Create Supabase Auth User
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password: temporaryPassword,
    email_confirm: true
  });

  if (authError) {
    console.error("Error creating auth user:", authError);
    throw new Error(authError.message || 'Failed to create auth credentials.');
  }

  const authUserId = authData.user.id;

  // Step 2: Insert Profile Record
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .insert([{
      auth_user_id: authUserId,
      full_name: fullName.trim(),
      email: email.trim().toLowerCase(),
      role: 'INTERVIEWER',
      department: department.trim(),
      designation: designation.trim(),
      phone: phone ? phone.trim() : null,
      skills: skills ? skills.trim() : null,
      is_active: true,
      invitation_status: 'PENDING',
      invitation_sent_at: new Date().toISOString(),
      is_password_change_required: true
    }])
    .select()
    .single();

  if (profileError) {
    console.error("Error inserting profile record:", profileError);
    // Rollback auth user
    await supabase.auth.admin.deleteUser(authUserId);
    throw new Error('Failed to create profile in database.');
  }

  // Step 3: Invitation/Password Setup flow
  let setupLink = null;
  let hasDirectInvite = false;

  if (typeof supabase.auth.admin.inviteUserByEmail === 'function') {
    const { error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email.trim().toLowerCase(), {
      redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password`
    });
    if (inviteError) {
      console.error("inviteUserByEmail error:", inviteError);
    }
    hasDirectInvite = true;
  } else if (typeof supabase.auth.admin.generateLink === 'function') {
    try {
      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: 'invite',
        email: email.trim().toLowerCase(),
        options: { redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password` }
      });
      if (linkData && linkData.properties && linkData.properties.action_link) {
        setupLink = linkData.properties.action_link;
      } else if (linkError) {
        console.error("generateLink error:", linkError);
      }
    } catch (err) {
      console.error("generateLink exception:", err);
    }
  } else {
    // Fallback: resetPasswordForEmail
    await supabase.auth.admin.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password`
    });
    hasDirectInvite = true;
  }

  // Step 4: Dispatch email notifications using Resend
  await emailService.sendInterviewerInvitationEmail({
    fullName: fullName.trim(),
    toEmail: email.trim().toLowerCase(),
    setupLink,
    hasDirectInvite
  });

  // Step 5: Log System Audit Entry
  await auditService.logSystemAudit(
    performedById,
    'CREATE_INTERVIEWER',
    'INTERVIEWER',
    profile.id,
    `Interviewer ${fullName} (${email}) invited in department ${department}.`
  );

  return { success: true, interviewer: profile };
}

async function resendInvitation(id, performedById) {
  const { data: profile, error: fetchError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .eq('role', 'INTERVIEWER')
    .maybeSingle();

  if (fetchError || !profile) {
    const err = new Error('Interviewer profile not found.');
    err.status = 404;
    throw err;
  }

  // Business Rule: Resend invitation is only allowed when invitation_status = PENDING
  if (profile.invitation_status === 'ACCEPTED') {
    const err = new Error('Invitation has already been accepted by the user. Please use Password Reset instead.');
    err.status = 400;
    throw err;
  }

  // Regenerate setup link
  let setupLink = null;
  let hasDirectInvite = false;

  if (typeof supabase.auth.admin.inviteUserByEmail === 'function') {
    const { error: inviteError } = await supabase.auth.admin.inviteUserByEmail(profile.email, {
      redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password`
    });
    if (inviteError) {
      console.error("inviteUserByEmail resend error:", inviteError);
    }
    hasDirectInvite = true;
  } else if (typeof supabase.auth.admin.generateLink === 'function') {
    try {
      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: 'invite',
        email: profile.email,
        options: { redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password` }
      });
      if (linkData && linkData.properties && linkData.properties.action_link) {
        setupLink = linkData.properties.action_link;
      } else if (linkError) {
        console.error("generateLink resend error:", linkError);
      }
    } catch (err) {
      console.error("generateLink resend exception:", err);
    }
  } else {
    // Fallback: resetPasswordForEmail
    await supabase.auth.admin.resetPasswordForEmail(profile.email, {
      redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password`
    });
    hasDirectInvite = true;
  }

  // Update invitation sent timestamp
  await supabase
    .from('profiles')
    .update({
      invitation_sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('id', id);

  // Send email via Resend
  await emailService.sendInterviewerInvitationEmail({
    fullName: profile.full_name,
    toEmail: profile.email,
    setupLink,
    hasDirectInvite
  });

  // Log System Audit Entry
  await auditService.logSystemAudit(
    performedById,
    'RESEND_INVITATION',
    'INTERVIEWER',
    id,
    `Interviewer ${profile.full_name} invitation resent.`
  );

  return { success: true, message: 'Invitation resent successfully.' };
}

module.exports = {
  createInterviewer,
  resendInvitation
};
