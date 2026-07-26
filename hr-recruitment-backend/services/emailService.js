const { Resend } = require('resend');

const resendApiKey = process.env.RESEND_API_KEY;
const emailFrom = process.env.EMAIL_FROM || 'onboarding@resend.dev';
const resend = resendApiKey ? new Resend(resendApiKey) : null;

/**
 * Reusable utility to send standard HTML emails using Resend.
 * @param {Object} params
 * @param {string} params.to - Recipient email address
 * @param {string} params.subject - Email subject line
 * @param {string} params.html - HTML content of the email
 */
async function sendEmail({ to, subject, html }) {
  if (!resend) {
    console.error("Resend API key is missing. Skipping email sending.");
    return { success: false, error: 'Resend API key is not configured.' };
  }

  try {
    const data = await resend.emails.send({
      from: emailFrom,
      to,
      subject,
      html
    });
    return { success: true, data };
  } catch (error) {
    console.error("Error sending email via Resend:", error);
    return { success: false, error };
  }
}

/**
 * Sends a portal invitation email to a candidate.
 * @param {Object} params
 * @param {string} params.candidateName - Name of the candidate
 * @param {string} params.toEmail - Candidate's email address
 * @param {string} params.registrationLink - Unique URL containing the token
 * @param {string} params.expiresAt - ISO expiration timestamp
 */
async function sendPortalInvitationEmail({ candidateName, toEmail, registrationLink, expiresAt }) {
  const expiryDate = new Date(expiresAt).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  });

  const html = `
    <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);">
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="background-color: #f1f5f9; color: #4F5BD5; padding: 6px 12px; border-radius: 20px; font-size: 0.85rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">HR Recruitment Portal</span>
      </div>
      <h2 style="color: #0f172a; font-family: system-ui, sans-serif; margin-bottom: 16px; font-weight: 700; font-size: 1.5rem;">Candidate Account Registration Invitation</h2>
      <p style="color: #334155; font-size: 1rem; line-height: 1.6; margin-bottom: 8px;">Hello <strong>${candidateName}</strong>,</p>
      <p style="color: #475569; font-size: 0.95rem; line-height: 1.6; margin-bottom: 24px;">
        You have been registered for active recruitment. To proceed with your profile verification, document uploads, and interview process, please set up your candidate portal account.
      </p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${registrationLink}" style="background-color: #4F5BD5; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 0.95rem; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 91, 213, 0.2), 0 2px 4px -1px rgba(79, 91, 213, 0.1); transition: background-color 0.2s;">
          Register Candidate Account
        </a>
      </div>
      <p style="color: #64748b; font-size: 0.85rem; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 20px; margin-top: 24px;">
        This registration invitation link is private and will expire on: <br/>
        <strong style="color: #334155;">${expiryDate}</strong>.
      </p>
      <p style="color: #94a3b8; font-size: 0.8rem; line-height: 1.4; margin-top: 12px;">
        If you did not apply for a position or expect this email, you can safely disregard it.
      </p>
    </div>
  `;

  return sendEmail({
    to: toEmail,
    subject: 'Action Required: Register your Candidate Recruitment Portal Account',
    html
  });
}

async function sendInterviewerInvitationEmail({ fullName, toEmail, setupLink, hasDirectInvite }) {
  const html = `
    <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);">
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="background-color: #f1f5f9; color: #4F5BD5; padding: 6px 12px; border-radius: 20px; font-size: 0.85rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">HR Recruitment System</span>
      </div>
      <h2 style="color: #0f172a; font-family: system-ui, sans-serif; margin-bottom: 16px; font-weight: 700; font-size: 1.5rem;">Interviewer Portal Invitation</h2>
      <p style="color: #334155; font-size: 1rem; line-height: 1.6; margin-bottom: 8px;">Hello <strong>${fullName}</strong>,</p>
      <p style="color: #475569; font-size: 0.95rem; line-height: 1.6; margin-bottom: 24px;">
        You have been added as an Interviewer in the HR Recruitment System.
      </p>
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 16px; border-radius: 8px; margin-bottom: 24px;">
        <p style="margin: 0 0 8px 0; color: #334155; font-size: 0.9rem;"><strong>Login Email:</strong> ${toEmail}</p>
      </div>
      ${setupLink ? `
      <div style="text-align: center; margin: 32px 0;">
        <a href="${setupLink}" style="background-color: #4F5BD5; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 0.95rem; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 91, 213, 0.2), 0 2px 4px -1px rgba(79, 91, 213, 0.1); transition: background-color 0.2s;">
          Set Up Password
        </a>
      </div>
      <p style="color: #64748b; font-size: 0.85rem; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 20px; margin-top: 24px;">
        Or copy and paste this link in your browser:<br/>
        <span style="word-break: break-all; color: #4F5BD5; font-size: 0.82rem;">${setupLink}</span>
      </p>
      ` : `
      <p style="color: #475569; font-size: 0.95rem; line-height: 1.6; margin-bottom: 24px;">
        An invitation setup email has been sent directly to your email address by the authentication provider. Please click the link in that email to configure your account password.
      </p>
      `}
      <p style="color: #64748b; font-size: 0.9rem; margin-top: 24px;">
        Regards,<br/>
        <strong>HR Team</strong>
      </p>
    </div>
  `;

  return sendEmail({
    to: toEmail,
    subject: "You've been added as an Interviewer",
    html
  });
}

async function sendInterviewerResetEmail({ fullName, toEmail, resetLink }) {
  const html = `
    <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);">
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="background-color: #f1f5f9; color: #4F5BD5; padding: 6px 12px; border-radius: 20px; font-size: 0.85rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">HR Recruitment System</span>
      </div>
      <h2 style="color: #0f172a; font-family: system-ui, sans-serif; margin-bottom: 16px; font-weight: 700; font-size: 1.5rem;">Password Reset Request</h2>
      <p style="color: #334155; font-size: 1rem; line-height: 1.6; margin-bottom: 8px;">Hello <strong>${fullName}</strong>,</p>
      <p style="color: #475569; font-size: 0.95rem; line-height: 1.6; margin-bottom: 24px;">
        A password reset request has been initiated for your Interviewer account.
      </p>
      ${resetLink ? `
      <div style="text-align: center; margin: 32px 0;">
        <a href="${resetLink}" style="background-color: #4F5BD5; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 0.95rem; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 91, 213, 0.2), 0 2px 4px -1px rgba(79, 91, 213, 0.1); transition: background-color 0.2s;">
          Reset Account Password
        </a>
      </div>
      <p style="color: #64748b; font-size: 0.85rem; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 20px; margin-top: 24px;">
        Or copy and paste this link in your browser:<br/>
        <span style="word-break: break-all; color: #4F5BD5; font-size: 0.82rem;">${resetLink}</span>
      </p>
      ` : `
      <p style="color: #475569; font-size: 0.95rem; line-height: 1.6; margin-bottom: 24px;">
        A password reset email has been sent directly to your email address by the authentication provider. Please follow the instructions in that email to reset your password.
      </p>
      `}
      <p style="color: #64748b; font-size: 0.9rem; margin-top: 24px;">
        Regards,<br/>
        <strong>HR Team</strong>
      </p>
    </div>
  `;

  return sendEmail({
    to: toEmail,
    subject: "Reset your Interviewer Password",
    html
  });
}

module.exports = {
  sendEmail,
  sendPortalInvitationEmail,
  sendInterviewerInvitationEmail,
  sendInterviewerResetEmail
};
