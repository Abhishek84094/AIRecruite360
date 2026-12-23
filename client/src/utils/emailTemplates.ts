import type { ApplicationStage, InterviewRound } from '../types';

export function buildTrackerUrl(referenceCode?: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  if (!referenceCode) return `${origin}/application-status`;
  return `${origin}/application-status?ref=${encodeURIComponent(referenceCode)}`;
}

export function buildStageEmailPreview({
  candidateName,
  jobTitle,
  stage,
  referenceCode,
  note = '',
  organizationName = '',
}: {
  candidateName?: string;
  jobTitle?: string;
  stage: ApplicationStage | string;
  referenceCode?: string;
  note?: string;
  organizationName?: string;
}): { subject: string; message: string } {
  const org = organizationName ? `${organizationName} Hiring Team` : 'AIRecruit360 Hiring Team';
  const trackUrl = buildTrackerUrl(referenceCode);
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
    note.trim() ? `\nNote from the recruiting team:\n${note.trim()}` : null,
    '',
    'You can track your live application status and any upcoming interview details anytime here:',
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

export function buildInterviewEmailPreview({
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
}: {
  candidateName?: string;
  jobTitle?: string;
  round: InterviewRound | string;
  startAt: string;
  endAt: string;
  timezone?: string;
  interviewerName?: string;
  meetingLink?: string;
  referenceCode?: string;
  isReschedule?: boolean;
  organizationName?: string;
}): { subject: string; message: string } {
  const org = organizationName ? `${organizationName} Hiring Team` : 'AIRecruit360 Hiring Team';
  const trackUrl = buildTrackerUrl(referenceCode);
  const name = candidateName || 'Candidate';
  const role = jobTitle || 'the role';

  const startDate = new Date(startAt);
  const endDate = new Date(endAt);
  const dateText = Number.isNaN(startDate.getTime())
    ? startAt || 'TBD'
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
    startTimeText && endTimeText ? `• Time: ${startTimeText} – ${endTimeText} (${timezone})` : null,
    interviewerName ? `• Interviewer: ${interviewerName}` : null,
    meetingLink.trim()
      ? `• Join Meeting Link: ${meetingLink.trim()}`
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
