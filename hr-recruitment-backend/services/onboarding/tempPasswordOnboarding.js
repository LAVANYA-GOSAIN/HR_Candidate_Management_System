const { createClient } = require('@supabase/supabase-js');
const { generateTemporaryPassword } = require('../../utils/passwordGenerator');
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

  // Generate random temporary password complying with security criteria (mixed case, digit, special char, length >= 6)
  const temporaryPassword = generateTemporaryPassword();

  // Step 1: Create Supabase Auth User directly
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

  // Step 3: Log System Audit Entry
  await auditService.logSystemAudit(
    performedById,
    'CREATE_INTERVIEWER',
    'INTERVIEWER',
    profile.id,
    `Interviewer ${fullName} (${email}) created using temporary password in department ${department}.`
  );

  return { 
    success: true, 
    message: 'Interviewer created successfully.', 
    interviewer: profile, 
    temporaryPassword 
  };
}

async function resendInvitation(id, performedById) {
  const err = new Error("Email invitation flow is disabled in development mode.");
  err.status = 501;
  throw err;
}

module.exports = {
  createInterviewer,
  resendInvitation
};
