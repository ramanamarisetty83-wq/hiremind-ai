import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  GitCompare,
  LogOut,
  Menu,
  MessageSquare,
  Scale,
  Settings,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { JobRequisition, WorkspaceUser } from '../types/hiremind';

export type NavSection =
  | 'dashboard'
  | 'jobs'
  | 'uploads'
  | 'candidates'
  | 'detail'
  | 'compare'
  | 'copilot'
  | 'fairness'
  | 'reports'
  | 'settings';

interface LayoutShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  jobs: JobRequisition[];
  activeJob: JobRequisition;
  onSelectJob: (jobId: string) => void;
  user: WorkspaceUser;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Overview', icon: BarChart3 },
  { id: 'jobs', label: 'Job Requirements', icon: Briefcase },
  { id: 'uploads', label: 'Resume Queue', icon: UploadCloud },
  { id: 'candidates', label: 'Candidate Results', icon: Users },
  { id: 'detail', label: 'Candidate Analysis', icon: FileText },
  { id: 'compare', label: 'Comparison Matrix', icon: GitCompare },
  { id: 'copilot', label: 'AI Copilot', icon: MessageSquare },
  { id: 'fairness', label: 'Fairness & Audit', icon: Scale },
  { id: 'reports', label: 'Reports & Export', icon: Download },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Executive Overview',
  jobs: 'Job Description & Rubric',
  uploads: 'Resume Upload & Processing Queue',
  candidates: 'Candidate Results & What-If Simulator',
  detail: 'Candidate Evidence Analysis',
  compare: 'Candidate Comparison Matrix',
  copilot: 'Recruitment Investigation Copilot',
  fairness: 'FairScreen & Audit Trail',
  reports: 'Exportable Reports',
  settings: 'Platform Settings',
};

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeSection,
  onNavigate,
  jobs,
  activeJob,
  onSelectJob,
  user,
  onSignInGoogle,
  onSignOut,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#091224] text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          HireMind <span className="text-cyan-400">AI</span>
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-slate-800/80 px-4 py-3">
        <label htmlFor="active-job-select" className="block text-xs font-medium text-slate-400 mb-1.5">
          Active Requisition
        </label>
        <select
          id="active-job-select"
          value={activeJob?.id || ''}
          onChange={(e) => onSelectJob(e.target.value)}
          className="w-full rounded-md border border-slate-700/80 bg-[#0F1B33] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
        >
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.title}
            </option>
          ))}
        </select>
      </div>

      <nav aria-label="Primary Workspace Navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileMenuOpen(false);
              }}
              className={`relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive ? 'text-cyan-300' : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              {isActive && (
                <span className="absolute inset-0 rounded-md bg-cyan-500/12 border border-cyan-500/25" />
              )}
              <Icon className={`relative z-10 h-4 w-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
              <span className="relative z-10 truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4 space-y-3">
        <div className="flex items-start gap-2.5 text-xs">
          <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-medium text-slate-200 truncate">{user.displayName}</p>
            <p className="text-slate-400 truncate">
              {user.role === 'recruiter' ? 'Recruiter' : user.role} ·{' '}
              {user.isDemoMode ? 'Sandbox' : 'Verified'}
            </p>
          </div>
        </div>
        {user.isDemoMode ? (
          <button
            type="button"
            onClick={onSignInGoogle}
            className="w-full rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
          >
            Sign in with Google
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#060D1A] text-slate-100">
      {/* Subtle Ambient Background Gradient Mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(34,211,238,0.06),transparent_45%),radial-gradient(ellipse_at_bottom_left,rgba(139,92,246,0.07),transparent_50%)]"
      />

      {/* Desktop Fixed Sidebar */}
      <aside className="relative z-20 hidden lg:block lg:w-64 lg:shrink-0 border-r border-slate-800/80">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/75"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-8 border-b border-slate-800/80 bg-[#0B1528]/95 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-slate-400 hidden sm:inline whitespace-nowrap">
                {activeJob?.title || 'Workspace'}
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-400 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>Decision-Support Mode</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('uploads')}
              className="rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              Upload Resumes
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1380px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
