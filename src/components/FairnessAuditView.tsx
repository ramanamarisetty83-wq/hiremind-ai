import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, ShieldCheck } from 'lucide-react';
import { AuditLogRecord, CandidateEvaluation } from '../types/hiremind';
import { AnimatedCounter, MotionCard } from './motion/MotionPrimitives';

interface FairnessAuditViewProps {
  candidates: CandidateEvaluation[];
  auditLogs: AuditLogRecord[];
}

export const FairnessAuditView: React.FC<FairnessAuditViewProps> = ({
  candidates,
  auditLogs,
}) => {
  const [filter, setFilter] = useState('');

  const piiCount = candidates.filter((c) => c.fairScreen.piiRedacted).length;
  const injectionCount = candidates.reduce(
    (acc, c) => acc + c.uncertainties.filter((u) => u.type === 'prompt_injection').length,
    0
  );
  const contradictionCount = candidates.reduce(
    (acc, c) => acc + c.uncertainties.filter((u) => u.type === 'contradiction').length,
    0
  );

  const filteredLogs = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actor.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
    );
  }, [auditLogs, filter]);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MotionCard delay={0.04} className="glass-surface rounded-lg p-5">
          <p className="text-xs font-medium text-slate-400">FairScreen PII Redaction</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            <AnimatedCounter value={piiCount} /> / {candidates.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Names, emails, phone numbers & demographic cues masked before scoring
          </p>
        </MotionCard>

        <MotionCard delay={0.1} className="glass-surface rounded-lg p-5">
          <p className="text-xs font-medium text-slate-400">Prompt Injections Neutralized</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-cyan-400 tabular-nums">
            <AnimatedCounter value={injectionCount} />
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Untrusted resume delimiters enforced across every evaluation
          </p>
        </MotionCard>

        <MotionCard delay={0.16} className="glass-surface rounded-lg p-5">
          <p className="text-xs font-medium text-slate-400">Timeline Contradictions Flagged</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-400 tabular-nums">
            <AnimatedCounter value={contradictionCount} />
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Surfaced for human recruiter review without automated rejection
          </p>
        </MotionCard>
      </section>

      <MotionCard delay={0.22} className="glass-surface rounded-lg p-5 space-y-3">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-cyan-400" />
          <span>FairScreen Governance Controls</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-300">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>Protected characteristics excluded from scoring prompts and deterministic weights.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>Missing resume details recorded as unknown rather than inferred as lack of ability.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>Match score, evidence coverage, and extraction confidence reported separately.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>Recruiter weight overrides and notes logged immutably with model version snapshots.</span>
          </div>
        </div>
      </MotionCard>

      <MotionCard delay={0.28} hoverLift={false} className="glass-surface rounded-lg overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Evaluation Audit Trail
            </h2>
            <p className="text-xs text-slate-400">
              Chronological record of rubric rules, model versions, and human overrides
            </p>
          </div>
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              aria-label="Filter audit logs"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter audit trail..."
              className="w-full rounded-md border border-slate-700 bg-[#091224] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#091224] text-slate-400 font-medium">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Model / Engine</th>
                <th className="px-4 py-3">Rule Snapshot</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/35">
                  <td className="px-4 py-3 font-mono text-slate-400 whitespace-nowrap tabular-nums">
                    {log.createdAt.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="px-4 py-3 font-mono font-medium text-cyan-300 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="px-4 py-3 text-slate-200 whitespace-nowrap">{log.actor}</td>
                  <td className="px-4 py-3 font-mono text-violet-300 whitespace-nowrap">
                    {log.modelVersion}
                  </td>
                  <td className="px-4 py-3 text-slate-400 max-w-[200px] truncate">
                    {log.ruleSnapshot}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </MotionCard>
    </div>
  );
};
