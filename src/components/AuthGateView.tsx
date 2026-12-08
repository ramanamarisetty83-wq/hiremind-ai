import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, FileSearch, Lock, Scale, ShieldCheck } from 'lucide-react';

interface AuthGateViewProps {
  onSignInGoogle: () => Promise<void>;
  onEnterSandbox: () => void;
  authError: string | null;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  onSignInGoogle,
  onEnterSandbox,
  authError,
}) => {
  const [loading, setLoading] = useState(false);

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await onSignInGoogle();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060D1A] text-slate-100 flex flex-col justify-center px-4 py-10">
      {/* Subtle Ambient Cyan & Violet Radial Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-24 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-24 h-96 w-96 rounded-full bg-violet-600/12 blur-3xl"
      />

      {/* Static Architectural Tech Grid Backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 tech-grid-bg opacity-70" />

      <div
        className="relative z-10 mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-5 border border-cyan-500/20 bg-[#0B1528]/95 rounded-xl overflow-hidden shadow-2xl"
      >
        <div className="lg:col-span-3 p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800/80">
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-white">
              HireMind <span className="text-cyan-400">AI</span>
            </p>
            <h1 className="mt-6 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white leading-tight">
              Evidence-Driven Recruitment Intelligence
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-lg">
              Screen multi-page candidate resumes with verifiable page citations, deterministic
              weighted scoring, semantic skill matching, and bias-aware FairScreen auditing.
            </p>

            <dl className="mt-8 space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <FileSearch className="h-4 w-4 text-cyan-400 shrink-0 mt-1" />
                <div>
                  <dt className="font-medium text-white">EvidenceTrace Page Citations</dt>
                  <dd className="text-slate-400 text-xs mt-0.5">
                    Every extracted claim links directly to verbatim source text and page numbers.
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Scale className="h-4 w-4 text-violet-400 shrink-0 mt-1" />
                <div>
                  <dt className="font-medium text-white">Deterministic What-If Rubric Engine</dt>
                  <dd className="text-slate-400 text-xs mt-0.5">
                    Transparent criterion weights normalized to 100% with immutable override logs.
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0 mt-1" />
                <div>
                  <dt className="font-medium text-white">FairScreen & Prompt-Injection Defense</dt>
                  <dd className="text-slate-400 text-xs mt-0.5">
                    PII redaction and untrusted-document isolation keep evaluations strictly merit-based.
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          <p className="mt-8 text-xs text-slate-400">
            Decision-support system only · Human recruiters retain full authority over hiring decisions.
          </p>
        </div>

        <div className="lg:col-span-2 bg-[#0F1B33]/95 text-slate-100 p-8 sm:p-10 flex flex-col justify-center">
          <h2 className="font-display text-xl font-semibold text-white">Workspace Access</h2>
          <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
            Sign in to persist requisitions and audit logs to your account, or open the seeded evaluation workspace.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200"
            >
              {authError}
            </div>
          )}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors"
            >
              <Lock className="h-4 w-4" />
              <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <button
              type="button"
              onClick={onEnterSandbox}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-slate-800 transition-colors"
            >
              <span>Open Evaluation Workspace</span>
              <ArrowRight className="h-4 w-4 text-cyan-400" />
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800 space-y-2 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span>4 synthetic candidate profiles pre-loaded</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-violet-400 shrink-0" />
              <span>Supports PDF, DOCX, and TXT resume uploads</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
