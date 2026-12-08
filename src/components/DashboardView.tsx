import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import {
  AuditLogRecord,
  CandidateEvaluation,
  CRITERION_LABELS,
  CriterionKey,
  JobRequisition,
  ResumeUploadRecord,
  TelemetryMetrics,
} from '../types/hiremind';
import { NavSection } from './LayoutShell';
import { AnimatedCounter, MotionCard } from './motion/MotionPrimitives';

interface DashboardViewProps {
  jobs: JobRequisition[];
  activeJob: JobRequisition;
  resumes: ResumeUploadRecord[];
  candidates: CandidateEvaluation[];
  auditLogs: AuditLogRecord[];
  metrics: TelemetryMetrics;
  onNavigate: (section: NavSection) => void;
  onSelectCandidate: (candidateId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  jobs,
  activeJob,
  resumes,
  candidates,
  auditLogs,
  metrics,
  onNavigate,
  onSelectCandidate,
}) => {
  const completedCount = candidates.filter((c) => c.status === 'completed').length;
  const reviewCount = candidates.filter((c) => c.status === 'needs_review').length;
  const avgCoverage =
    candidates.length > 0
      ? Math.round(candidates.reduce((acc, c) => acc + c.evidenceCoverage, 0) / candidates.length)
      : 0;

  const chartData = [...candidates]
    .sort((a, b) => b.matchScore - a.matchScore)
    .map((c) => ({
      name: c.candidateCode,
      matchScore: Number(c.matchScore.toFixed(1)),
      evidenceCoverage: c.evidenceCoverage,
    }));

  const cacheTotal = metrics.cacheHits + metrics.cacheMisses;
  const cacheHitRate = cacheTotal > 0 ? Math.round((metrics.cacheHits / cacheTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Requisition Overview Banner */}
      <MotionCard>
        <section className="relative overflow-hidden rounded-xl border border-cyan-500/20 bg-[#0B1528] grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-cyan-400">
                Active Requisition · {activeJob.department}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-white leading-snug">
                {activeJob.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                {activeJob.requiredSkills.length} required skills · {activeJob.preferredSkills.length}{' '}
                preferred skills · Min {activeJob.minYearsExperience}+ yrs experience · Deterministic
                rubric & semantic evidence verification active.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('candidates')}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0F1B33] px-4 py-2 text-xs font-medium text-slate-100 hover:border-cyan-500/50 hover:bg-slate-800/80 whitespace-nowrap"
              >
                <span>Inspect Rankings</span>
                <ArrowRight className="h-3.5 w-3.5 text-cyan-400" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('copilot')}
                className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
              >
                Open AI Copilot
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 bg-[#081122] border-t lg:border-t-0 lg:border-l border-slate-800/80 flex flex-col justify-center space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-semibold text-white">Active Rubric Weights</span>
              <span className="font-mono text-cyan-400">100% Normalized</span>
            </div>
            <div className="space-y-2">
              {(Object.keys(CRITERION_LABELS) as CriterionKey[]).map((key) => (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 truncate pr-2">{CRITERION_LABELS[key]}</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {activeJob.weights[key].toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, activeJob.weights[key])}%` }}
                      className="h-full bg-gradient-to-r from-cyan-400 to-violet-400"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </MotionCard>

      {/* 4-Column KPI Strip with GSAP Counters */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MotionCard delay={0.12} className="glass-surface rounded-lg p-5">
          <p className="text-xs font-medium text-slate-400">Resumes Uploaded</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            <AnimatedCounter value={resumes.length} />
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {resumes.filter((r) => r.isDuplicate).length} duplicate fingerprints flagged
          </p>
        </MotionCard>

        <MotionCard delay={0.19} className="glass-surface rounded-lg p-5">
          <p className="text-xs font-medium text-slate-400">Active Job Analyses</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            <AnimatedCounter value={jobs.length} />
          </p>
          <p className="mt-1 text-xs text-slate-400">Normalized 100% scoring rubric</p>
        </MotionCard>

        <MotionCard delay={0.26} className="glass-surface rounded-lg p-5">
          <p className="text-xs font-medium text-slate-400">Completed Evaluations</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            <AnimatedCounter value={completedCount + reviewCount} />
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {completedCount} verified · {reviewCount} flagged for review
          </p>
        </MotionCard>

        <MotionCard delay={0.33} className="glass-surface rounded-lg p-5">
          <p className="text-xs font-medium text-slate-400">Avg Evidence Coverage</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-cyan-400 tabular-nums">
            <AnimatedCounter value={avgCoverage} suffix="%" />
          </p>
          <p className="mt-1 text-xs text-slate-400">Source-verified page citations</p>
        </MotionCard>
      </section>

      {/* Score Distribution + Measured System Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <MotionCard delay={0.38} className="lg:col-span-2 glass-surface rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Candidate Score vs. Evidence Coverage
              </h3>
              <p className="text-xs text-slate-400">
                Match score and verified evidence coverage kept strictly separate
              </p>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-700 rounded-md p-6">
              <p className="text-sm font-medium text-slate-200">No evaluated candidates yet</p>
              <p className="text-xs text-slate-400 mt-1">
                Upload PDF or DOCX resumes and start a batch evaluation to view score distributions.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('uploads')}
                className="mt-3 rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
              >
                Go to Resume Queue
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#091224',
                      border: '1px solid rgba(34,211,238,0.25)',
                      borderRadius: '6px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="matchScore"
                    name="Match Score (%)"
                    fill="#22D3EE"
                    radius={[3, 3, 0, 0]}
                    barSize={24}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="evidenceCoverage"
                    name="Evidence Coverage (%)"
                    fill="#8B5CF6"
                    radius={[3, 3, 0, 0]}
                    barSize={24}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </MotionCard>

        <MotionCard delay={0.44} className="glass-surface rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Pipeline Performance
            </h3>
            <p className="text-xs text-slate-400">Measured server execution metrics</p>

            <dl className="mt-5 space-y-3.5 text-sm">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <dt className="text-xs text-slate-400">Avg Time / Resume</dt>
                <dd className="font-mono text-xs font-semibold text-slate-100 tabular-nums">
                  {metrics.avgProcessingTimeMs} ms
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <dt className="text-xs text-slate-400">Last Batch Duration</dt>
                <dd className="font-mono text-xs font-semibold text-slate-100 tabular-nums">
                  {(metrics.lastBatchTimeMs / 1000).toFixed(2)} s
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <dt className="text-xs text-slate-400">Embedding Cache Hit Rate</dt>
                <dd className="font-mono text-xs font-semibold text-cyan-400 tabular-nums">
                  {cacheHitRate}% ({metrics.cacheHits}/{cacheTotal})
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <dt className="text-xs text-slate-400">Measured Tokens Consumed</dt>
                <dd className="font-mono text-xs font-semibold text-slate-100 tabular-nums">
                  {metrics.totalTokensUsed.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-xs text-slate-400">Active LLM Provider Model</dt>
                <dd className="font-mono text-xs font-medium text-violet-300">{metrics.modelName}</dd>
              </div>
            </dl>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="mt-5 w-full rounded-md border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800/80 transition-colors"
          >
            Configure Concurrency & Model
          </button>
        </MotionCard>
      </div>

      {/* Top Ranked Candidates & Recent Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MotionCard delay={0.5} className="glass-surface rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-semibold text-white">
              Top Evaluated Candidates
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('candidates')}
              className="text-xs font-medium text-cyan-400 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {candidates.slice(0, 4).map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                    <span className="font-mono">{c.candidateCode}</span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-normal text-slate-400 truncate">
                      {c.status === 'needs_review' ? 'Needs Review' : 'Verified'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">{c.summary}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-sm font-semibold text-cyan-300 tabular-nums">
                    {c.matchScore.toFixed(1)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectCandidate(c.id)}
                    className="rounded border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:bg-slate-800 whitespace-nowrap transition-colors"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            ))}
          </div>
        </MotionCard>

        <MotionCard delay={0.56} className="glass-surface rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-semibold text-white">
              Recent Audit Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('fairness')}
              className="text-xs font-medium text-cyan-400 hover:underline"
            >
              Full Audit Log
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-medium text-cyan-300">{log.action}</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {log.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{log.details}</p>
                <p className="text-xs text-slate-500">Actor: {log.actor}</p>
              </div>
            ))}
          </div>
        </MotionCard>
      </div>
    </div>
  );
};
