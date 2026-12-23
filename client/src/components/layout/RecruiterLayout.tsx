import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  CalendarClock,
  ExternalLink,
  FileBadge2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import type { ActivityItem } from '../../types';
import { formatRelativeTime, getInitials } from '../../utils/format';
import { BrandLogo } from '../common/BrandLogo';

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/candidates', label: 'Candidates', icon: Users },
  { to: '/interviews', label: 'Interviews', icon: CalendarClock },
  { to: '/offers', label: 'Offers', icon: FileBadge2 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/ai-insights', label: 'AI Insights', icon: Sparkles },
];

const SECONDARY_NAV = [
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/feedback', label: 'Feedback', icon: MessageSquarePlus },
];

export function RecruiterLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const openNotifications = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setProfileOpen(false);
    if (next) {
      try {
        const res = await api.get<{ activities: ActivityItem[] }>(
          '/dashboard/recent-activity?limit=6'
        );
        setActivities(res.activities);
      } catch {
        setActivities([]);
      }
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
      isActive
        ? 'bg-[#EFF6FF] text-[#1677E8]'
        : 'text-[#475569] hover:bg-[#F3F6FB] hover:text-[#172033]'
    }`;

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5 border-b border-[#E6ECF5]">
        <Link to="/dashboard" onClick={() => setSidebarOpen(false)}>
          <BrandLogo />
        </Link>
        <button
          type="button"
          className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F3F6FB] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Main navigation">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={navLinkClass}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-[#E6ECF5] px-3 py-4 space-y-1">
        {SECONDARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={navLinkClass}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <Link
          to="/careers"
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex items-center justify-between rounded-xl border border-[#DCE4F0] bg-[#F8FAFD] px-3.5 py-2.5 text-xs font-semibold text-[#172033] hover:bg-[#EFF6FF] hover:text-[#1677E8] hover:border-[#BFDBFE] transition"
        >
          <span>Public Careers Portal</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-white border-r border-[#E6ECF5]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#172033]/35 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-white shadow-xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E6ECF5] bg-white/95 backdrop-blur px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-[#E6ECF5] p-2 text-[#475569] hover:bg-[#F3F6FB] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block text-sm text-[#64748B]">
              {user?.organizationName ? (
                <span>
                  Workspace: <strong className="font-semibold text-[#172033]">{user.organizationName}</strong>
                </span>
              ) : (
                <span>Recruiter Workspace</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={openNotifications}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6ECF5] bg-white text-[#475569] hover:bg-[#F3F6FB]"
                aria-label="Recent notifications"
              >
                <Bell className="h-4 w-4" />
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-[#E6ECF5] bg-white p-3 shadow-soft z-30">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-sm font-semibold text-[#172033]">Recent Activity</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#64748B] hover:text-[#172033]"
                    >
                      Close
                    </button>
                  </div>
                  {activities.length === 0 ? (
                    <p className="px-2 py-6 text-center text-xs text-[#64748B]">
                      No recent activity yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EEF2F7] max-h-72 overflow-y-auto">
                      {activities.map((item) => (
                        <li key={item._id} className="px-1 py-2.5 text-xs">
                          <p className="text-[#172033] leading-snug">{item.summary}</p>
                          <p className="mt-1 text-[#64748B]">{formatRelativeTime(item.createdAt)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Profile dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl border border-[#E6ECF5] bg-white py-1.5 pl-1.5 pr-3 hover:bg-[#F3F6FB] transition"
                aria-label="Account menu"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1677E8] text-xs font-bold text-white">
                  {getInitials(user?.name)}
                </div>
                <span className="hidden sm:block max-w-[140px] truncate text-sm font-medium text-[#172033]">
                  {user?.name || 'Recruiter'}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E6ECF5] bg-white p-1.5 shadow-soft z-30">
                  <div className="border-b border-[#EEF2F7] px-3 py-2 mb-1">
                    <p className="text-sm font-semibold text-[#172033] truncate">{user?.name}</p>
                    <p className="text-xs text-[#64748B] truncate">{user?.email}</p>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#334155] hover:bg-[#F3F6FB]"
                  >
                    <Settings className="h-4 w-4" />
                    Settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
