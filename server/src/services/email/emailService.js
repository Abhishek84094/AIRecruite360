import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

let customTestSender = null;

export function setTestEmailSender(fn) {
  customTestSender = fn;
}

export function isSmtpConfigured() {
  if (!env.smtpHost) return false;
  const isLocalRelay = env.smtpHost === 'localhost' || env.smtpHost === '127.0.0.1';
  if (isLocalRelay) return true;
  return Boolean(env.smtpUser && env.smtpPassword);
}

export function getEmailStatus() {
  const configured = isSmtpConfigured();
  return {
    configured,
    host: env.smtpHost || '',
    port: env.smtpPort,
    from: env.smtpFrom || env.smtpUser || '',
    message: configured
      ? `SMTP email is configured (${env.smtpHost}:${env.smtpPort}).`
      : 'SMTP email is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM in server/.env to deliver real emails.',
  };
}

export function buildTrackingUrl(referenceCode, rawToken = '') {
  const base = `${env.clientUrl}/application-status`;
  const params = new URLSearchParams();
  if (referenceCode) params.set('ref', referenceCode);
  if (rawToken) params.set('token', rawToken);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function textToSafeHtml(text) {
  const escaped = escapeHtml(text);
  const linked = escaped.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" style="color:#1677E8;text-decoration:underline;">$1</a>'
  );
  return `
    <div style="font-family:Inter,Arial,sans-serif;color:#172033;background:#F7F9FC;padding:24px;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E6ECF5;border-radius:16px;padding:28px;">
        <div style="font-size:18px;font-weight:700;color:#1677E8;margin-bottom:16px;">AIRecruit360</div>
        <div style="font-size:14px;line-height:1.65;white-space:pre-line;color:#1E293B;">${linked}</div>
        <hr style="border:none;border-top:1px solid #EEF2F7;margin:24px 0 14px;" />
        <div style="font-size:12px;color:#64748B;">Sent via AIRecruit360 Recruitment Platform</div>
      </div>
    </div>
  `.trim();
}

function createTransport() {
  const options = {
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  };
  if (env.smtpUser && env.smtpPassword) {
    options.auth = {
      user: env.smtpUser,
      pass: env.smtpPassword,
    };
  }
  return nodemailer.createTransport(options);
}

export async function sendEmail({ to, subject, text, replyTo }) {
  if (!to || !subject || !text) {
    return {
      attempted: false,
      sent: false,
      configured: isSmtpConfigured(),
      reason: 'Recipient, subject, and message body are required.',
    };
  }

  if (customTestSender) {
    try {
      const info = await customTestSender({
        from: env.smtpFrom || env.smtpUser || 'AIRecruit360 <no-reply@airecruit360.local>',
        to,
        subject,
        text,
        replyTo,
      });
      return {
        attempted: true,
        sent: true,
        configured: true,
        messageId: info?.messageId || 'test-message-id',
        recipient: to,
      };
    } catch (err) {
      return {
        attempted: true,
        sent: false,
        configured: true,
        reason: err?.message || 'Test mail transport failed.',
      };
    }
  }

  if (!isSmtpConfigured()) {
    return {
      attempted: false,
      sent: false,
      configured: false,
      reason:
        'SMTP is not configured in server/.env (set SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM).',
    };
  }

  // Never open live network connections during automated tests unless customTestSender is set
  if (env.isTest) {
    return {
      attempted: false,
      sent: false,
      configured: true,
      reason: 'Outbound SMTP disabled in automated test mode.',
    };
  }

  try {
    const transporter = createTransport();
    const fromAddress = env.smtpFrom || env.smtpUser || 'no-reply@airecruit360.local';
    const info = await transporter.sendMail({
      from: fromAddress,
      to,
      replyTo: replyTo || undefined,
      subject,
      text,
      html: textToSafeHtml(text),
    });

    return {
      attempted: true,
      sent: true,
      configured: true,
      messageId: info?.messageId || '',
      recipient: to,
    };
  } catch (err) {
    return {
      attempted: true,
      sent: false,
      configured: true,
      reason: err?.message || 'SMTP delivery failed.',
    };
  }
}

export async function verifyAndSendTestEmail({ to }) {
  if (!isSmtpConfigured()) {
    return {
      attempted: false,
      sent: false,
      configured: false,
      reason:
        'SMTP is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM to server/.env and restart the server.',
    };
  }

  try {
    const transporter = createTransport();
    await transporter.verify();
  } catch (err) {
    return {
      attempted: true,
      sent: false,
      configured: true,
      reason: `SMTP connection verification failed: ${err?.message || 'Unknown error'}`,
    };
  }

  return sendEmail({
    to,
    subject: 'AIRecruit360 — SMTP Test Email',
    text: [
      'Hello,',
      '',
      'Your AIRecruit360 SMTP email configuration is working properly.',
      'Stage updates, interview invitations, and application confirmations can now be delivered directly to candidates.',
      '',
      'Regards,',
      'AIRecruit360',
    ].join('\n'),
  });
}

export function buildStageEmailDraft({
  candidateName,
  jobTitle,
  stage,
  referenceCode,
  note = '',
  organizationName = '',
}) {
  const org = organizationName ? `${organizationName} Hiring Team` : 'AIRecruit360 Hiring Team';
  const trackUrl = buildTrackingUrl(referenceCode);
  const name = candidateName || 'Candidate';
  const role = jobTitle || 'the role';

  let subject = `Update on your ${role} application — ${stage}`;
  let lead = `Your application for ${role} has moved to the "${stage}" stage.`;

  if (stage === 'Shortlisted') {
    subject = `Good news! You have been shortlisted for ${role}`;
    lead = `Thank you for applying for ${role}. We are pleased to let you know that your application has been shortlisted for the next steps in our hiring process.`;
  } else if (stage === 'Interview') {
    subject = `Next steps for your ${role} application`;
    lead = `Your application for ${role} has progressed to the Interview stage. Our team will share your exact interview schedule and meeting link shortly.`;
  } else if (stage === 'Offer') {
    subject = `Offer update for ${role}`;
    lead = `Congratulations! Your application for ${role} has progressed to the Offer stage. Please check your application tracker or reply to discuss details.`;
  } else if (stage === 'Hired') {
    subject = `Welcome aboard — ${role}`;
    lead = `Congratulations! Your application for ${role} is now marked as Hired. We look forward to working with you.`;
  } else if (stage === 'Rejected') {
    subject = `Update on your application for ${role}`;
    lead = `Thank you for taking the time to apply for ${role}. After careful review, we will not be moving forward with your application at this time.`;
  }

  const lines = [
    `Hi ${name},`,
    '',
    lead,
    note ? `\nNote from the recruiting team:\n${note}` : null,
    '',
    `You can track your live application status and any upcoming interview details anytime here:`,
    `• Track Application: ${trackUrl}`,
    referenceCode ? `• Reference Code: ${referenceCode}` : null,
    '',
    'Best regards,',
    org,
  ].filter((x) => x !== null);

  return {
    subject,
    message: lines.join('\n'),
  };
}

export function buildInterviewEmailDraft({
  candidateName,
  jobTitle,
  round,
  startAt,
  endAt,
  timezone = 'UTC',
  interviewerName,
  meetingLink = '',
  referenceCode = '',
  isReschedule = false,
  organizationName = '',
}) {
  const org = organizationName ? `${organizationName} Hiring Team` : 'AIRecruit360 Hiring Team';
  const trackUrl = buildTrackingUrl(referenceCode);
  const name = candidateName || 'Candidate';
  const role = jobTitle || 'the role';

  const startDate = new Date(startAt);
  const endDate = new Date(endAt);
  const dateText = Number.isNaN(startDate.getTime())
    ? String(startAt)
    : startDate.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
  const startTimeText = Number.isNaN(startDate.getTime())
    ? ''
    : startDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const endTimeText = Number.isNaN(endDate.getTime())
    ? ''
    : endDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  const subject = isReschedule
    ? `Rescheduled: ${round} Interview for ${role}`
    : `Interview Invitation: ${round} Round for ${role}`;

  const intro = isReschedule
    ? `Your ${round} interview for ${role} has been rescheduled. Please see the updated schedule below:`
    : `We would like to invite you to the ${round} interview for ${role}. Here are your interview details:`;

  const lines = [
    `Hi ${name},`,
    '',
    intro,
    '',
    `• Round: ${round} Interview`,
    `• Date: ${dateText}`,
    `• Time: ${startTimeText} – ${endTimeText} (${timezone})`,
    interviewerName ? `• Interviewer: ${interviewerName}` : null,
    meetingLink
      ? `• Join Meeting Link: ${meetingLink}`
      : '• Meeting Link: Will be updated on your application tracker shortly.',
    '',
    'You can also view your interview details and join directly from your application tracker:',
    `• Track & Join: ${trackUrl}`,
    referenceCode ? `• Reference Code: ${referenceCode}` : null,
    '',
    'Please reply to this email if you need to reschedule.',
    '',
    'Best regards,',
    org,
  ].filter((x) => x !== null);

  return {
    subject,
    message: lines.join('\n'),
  };
}

export function buildSubmissionConfirmationEmail({
  candidateName,
  jobTitle,
  referenceCode,
  statusToken,
  organizationName = '',
}) {
  const org = organizationName ? `${organizationName} Hiring Team` : 'AIRecruit360 Hiring Team';
  const trackUrl = buildTrackingUrl(referenceCode, statusToken);

  return {
    subject: `Application received for ${jobTitle} (${referenceCode})`,
    message: [
      `Hi ${candidateName || 'Candidate'},`,
      '',
      `Thank you for applying for the ${jobTitle} position. We have received your application.`,
      '',
      `• Reference Code: ${referenceCode}`,
      `• Track Application & Upcoming Interviews: ${trackUrl}`,
      '',
      'Save this email to check status updates or join scheduled interviews directly from your tracker.',
      '',
      'Best regards,',
      org,
    ].join('\n'),
  };
}
