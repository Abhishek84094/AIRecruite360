import { Link, NavLink, Outlet } from 'react-router-dom';
import { BrandLogo } from '../common/BrandLogo';

export function PublicLayout() {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition ${
      isActive ? 'text-[#1677E8]' : 'text-[#475569] hover:text-[#172033]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC]">
      <header className="sticky top-0 z-20 border-b border-[#E6ECF5] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/careers">
            <BrandLogo />
          </Link>
          <nav className="flex items-center gap-4 sm:gap-6">
            <NavLink to="/careers" end className={linkClass}>
              Open Roles
            </NavLink>
            <NavLink to="/application-status" className={linkClass}>
              Track Application
            </NavLink>
            <Link to="/login" className="btn-primary !py-2 !px-3.5 text-xs sm:text-sm">
              Recruiter Sign In
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-[#E6ECF5] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 px-4 py-5 text-xs text-[#64748B] sm:px-6">
          <span>AIRecruit360 — Recruitment Management Platform</span>
          <span>Human-reviewed hiring. Candidate documents are kept private and access-controlled.</span>
        </div>
      </footer>
    </div>
  );
}
