import { useEffect, useState, type FormEvent } from 'react';
import { Mail, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import type { EmailNotificationResult, EmailStatus, User } from '../types';
import { ErrorBanner } from '../components/common/StateViews';

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [organizationName, setOrganizationName] = useState(user?.organizationName || '');
  const [defaultTimezone, setDefaultTimezone] = useState(
    user?.preferences?.defaultTimezone || 'UTC'
  );
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [emailStatus, setEmailStatus] = useState<EmailStatus | null>(null);
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailTestMsg, setEmailTestMsg] = useState('');
  const [emailTestErr, setEmailTestErr] = useState('');

  useEffect(() => {
    void api
      .get<EmailStatus>('/email/status')
      .then((res) => setEmailStatus(res))
      .catch(() => {});
  }, []);

  const handleTestEmail = async () => {
    setEmailTestMsg('');
    setEmailTestErr('');
    setTestingEmail(true);
    try {
      const res = await api.post<EmailNotificationResult>('/email/test');
      if (res.sent) {
        setEmailTestMsg(`Test email sent to ${user?.email}.`);
      } else {
        setEmailTestErr(res.reason || 'Test email could not be sent.');
      }
    } catch (err) {
      setEmailTestErr(err instanceof ApiError ? err.message : 'Test email failed.');
    } finally {
      setTestingEmail(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const res = await api.patch<{ user: User }>('/auth/profile', {
        name: name.trim(),
        jobTitle: jobTitle.trim(),
        organizationName: organizationName.trim(),
        preferences: { defaultTimezone: defaultTimezone.trim() || 'UTC' },
      });
      setUser(res.user);
      setProfileMsg('Profile settings saved.');
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    if (newPassword !== confirmPassword) {
      setPwErr('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      await api.patch('/auth/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg('Password changed successfully.');
    } catch (err) {
      setPwErr(err instanceof ApiError ? err.message : 'Could not change password.');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172033]">Settings</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Update your recruiter profile, workspace display name, and account password.
        </p>
      </div>

      <section className="card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#172033]">Recruiter Profile</h2>
        {profileErr && <ErrorBanner message={profileErr} />}
        {profileMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            {profileMsg}
          </div>
        )}
        <form onSubmit={handleProfileSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-name" className="label">Full name</label>
              <input id="set-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="set-title" className="label">Role title</label>
              <input id="set-title" className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-org" className="label">Organization name</label>
              <input id="set-org" className="input" value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} />
            </div>
            <div>
              <label htmlFor="set-tz" className="label">Default timezone</label>
              <input id="set-tz" className="input" value={defaultTimezone} onChange={(e) => setDefaultTimezone(e.target.value)} />
            </div>
          </div>
          <p className="text-xs text-[#64748B]">Email: <strong>{user?.email}</strong></p>
          <button type="submit" disabled={savingProfile} className="btn-primary">
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </section>

      <section className="card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#172033]">Change Password</h2>
        {pwErr && <ErrorBanner message={pwErr} />}
        {pwMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            {pwMsg}
          </div>
        )}
        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label htmlFor="pw-current" className="label">Current password</label>
            <input id="pw-current" type="password" className="input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pw-new" className="label">New password</label>
              <input id="pw-new" type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="pw-confirm" className="label">Confirm new password</label>
              <input id="pw-confirm" type="password" className="input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
            </div>
          </div>
          <button type="submit" disabled={savingPw} className="btn-primary">
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </section>

      <section className="card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-[#1677E8]" />
            <h2 className="text-base font-bold text-[#172033]">Candidate Email Notifications (SMTP)</h2>
          </div>
          {emailStatus && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                emailStatus.configured
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {emailStatus.configured ? 'Configured' : 'Not configured'}
            </span>
          )}
        </div>

        <p className="text-sm text-[#475569]">
          {emailStatus?.message ||
            'Configure SMTP credentials in server/.env to deliver stage updates and interview invitations to candidates.'}
        </p>

        {emailTestErr && <ErrorBanner message={emailTestErr} />}
        {emailTestMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            {emailTestMsg}
          </div>
        )}

        <div className="rounded-xl bg-[#F8FAFD] border border-[#E6ECF5] p-4 text-xs text-[#475569] space-y-1.5">
          <p className="font-semibold text-[#172033]">Required variables in server/.env (example for Gmail):</p>
          <pre className="font-mono text-[11px] text-[#172033] overflow-x-auto">
{`SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-16-char-app-password
SMTP_FROM="AIRecruit360 Hiring <your-email@gmail.com>"`}
          </pre>
          <p className="text-[11px] text-[#64748B]">
            For Gmail, enable 2-Step Verification and generate an App Password instead of using your regular Gmail password. Restart the server after editing <code className="font-mono">server/.env</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleTestEmail}
          disabled={testingEmail}
          className="btn-secondary"
        >
          <Send className="h-4 w-4" />
          {testingEmail ? 'Sending test email...' : `Send Test Email to ${user?.email || 'me'}`}
        </button>
      </section>
    </div>
  );
}
