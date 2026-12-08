import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, Check, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { calculateDeterministicScore, normalizeWeights } from '../engine/scoring';
import { api } from '../lib/api';
import {
  CRITERION_LABELS,
  CandidateEvaluation,
  CriterionKey,
  DEFAULT_WEIGHTS,
  JobRequisition,
  ScoringWeights,
} from '../types/hiremind';
import { MotionCard } from './motion/MotionPrimitives';

interface CandidateResultsViewProps {
  activeJob: JobRequisition;
  candidates: CandidateEvaluation[];
  onSelectCandidate: (candidateId: string) => void;
  onWeightsApplied: (job: JobRequisition, candidates: CandidateEvaluation[]) => Promise<void>;
}

type SortKey = 'matchScore' | 'evidenceCoverage' | 'extractionConfidence' | 'candidateCode';

export const CandidateResultsView: React.FC<CandidateResultsViewProps> = ({
  activeJob,
  candidates,
  onSelectCandidate,
  onWeightsApplied,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'needs_review'>('all');
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<SortKey>('matchScore');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [showSimulator, setShowSimulator] = useState(true);
  const [simWeights, setSimWeights] = useState<ScoringWeights>(activeJob.weights);
  const [savingWeights, setSavingWeights] = useState(false);
  const [weightMessage, setWeightMessage] = useState<string | null>(null);

  useEffect(() => {
    setSimWeights(activeJob.weights);
    setWeightMessage(null);
  }, [activeJob.id, activeJob.weights]);

  const normalizedSim = useMemo(() => normalizeWeights(simWeights), [simWeights]);
  const isModified = useMemo(() => {
    return (Object.keys(simWeights) as CriterionKey[]).some(
      (k) => Math.abs(normalizedSim[k] - activeJob.weights[k]) >= 0.2
    );
  }, [normalizedSim, activeJob.weights, simWeights]);

  const simulatedRows = useMemo(() => {
    return candidates.map((c) => {
      const sim = calculateDeterministicScore(c.criterionScores, normalizedSim);
      const delta = Math.round((sim.finalScore - c.matchScore) * 10) / 10;
      return {
        candidate: c,
        simulatedScore: sim.finalScore,
        delta,
      };
    });
  }, [candidates, normalizedSim]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = simulatedRows.filter(({ candidate, simulatedScore }) => {
      if (statusFilter !== 'all' && candidate.status !== statusFilter) return false;
      if (simulatedScore < minScore) return false;
      if (!q) return true;
      const inSkills = candidate.skillMatches.some((s) => s.skillName.toLowerCase().includes(q));
      return (
        candidate.candidateCode.toLowerCase().includes(q) ||
        candidate.summary.toLowerCase().includes(q) ||
        inSkills
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'matchScore') cmp = a.simulatedScore - b.simulatedScore;
      else if (sortBy === 'evidenceCoverage')
        cmp = a.candidate.evidenceCoverage - b.candidate.evidenceCoverage;
      else if (sortBy === 'extractionConfidence')
        cmp = a.candidate.extractionConfidence - b.candidate.extractionConfidence;
      else cmp = a.candidate.candidateCode.localeCompare(b.candidate.candidateCode);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [simulatedRows, searchQuery, statusFilter, minScore, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const handleApplyWeights = async () => {
    setSavingWeights(true);
    setWeightMessage(null);
    try {
      const res = await api.applyWeightOverride(activeJob.id, normalizedSim, 'Recruiter');
      await onWeightsApplied(res.job, res.candidates);
      setSimWeights(res.job.weights);
      setWeightMessage('Weight override applied and recorded in the immutable audit trail.');
    } catch (err) {
      setWeightMessage(err instanceof Error ? err.message : 'Failed to apply weights.');
    } finally {
      setSavingWeights(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar & Filters */}
      <MotionCard delay={0.04} hoverLift={false} className="glass-surface rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              aria-label="Search candidates or skills"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by Candidate ID or skill..."
              className="w-full rounded-md border border-slate-700 bg-[#091224] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-[#091224] p-1 border border-slate-800">
            {(['all', 'completed', 'needs_review'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {status === 'all' ? 'All' : status === 'completed' ? 'Verified' : 'Needs Review'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            <label htmlFor="min-score-filter" className="whitespace-nowrap">
              Min Score: <span className="font-mono font-semibold text-cyan-400">{minScore}%</span>
            </label>
            <input
              id="min-score-filter"
              type="range"
              min={0}
              max={90}
              step={5}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="w-24 accent-cyan-400"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowSimulator(!showSimulator)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#091224] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40 whitespace-nowrap transition-colors"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
          <span>{showSimulator ? 'Hide What-If Simulator' : 'Open What-If Simulator'}</span>
        </button>
      </MotionCard>

      <div className={`grid grid-cols-1 ${showSimulator ? 'xl:grid-cols-[minmax(0,1fr)_280px]' : ''} gap-5`}>
        {/* Candidate Table */}
        <MotionCard delay={0.1} hoverLift={false} className="min-w-0 glass-surface rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#091224] text-slate-400 font-medium whitespace-nowrap">
                <tr>
                  <th className="px-2.5 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('candidateCode')}
                      className="inline-flex items-center gap-1 hover:text-white whitespace-nowrap"
                    >
                      <span>Candidate</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-2 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('matchScore')}
                      className="inline-flex items-center gap-1 hover:text-white whitespace-nowrap"
                    >
                      <span>{isModified ? 'Simulated' : 'Score'}</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-2 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('evidenceCoverage')}
                      className="inline-flex items-center gap-1 hover:text-white whitespace-nowrap"
                    >
                      <span>Evidence</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-2 py-3">Top Skills</th>
                  <th className="px-2 py-3">Gaps</th>
                  <th className="px-2 py-3">Status</th>
                  <th className="px-2.5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No candidates match your current filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map(({ candidate, simulatedScore, delta }) => {
                    const matchedSkills = candidate.skillMatches
                      .filter((s) => s.status === 'exact' || s.status === 'equivalent')
                      .map((s) => s.skillName);
                    const missingSkills = candidate.skillMatches
                      .filter((s) => s.status === 'missing')
                      .map((s) => s.skillName);

                    return (
                      <tr
                        key={candidate.id}
                        className="hover:bg-slate-800/35"
                      >
                        <td className="px-2.5 py-3 font-mono font-semibold text-white whitespace-nowrap">
                          {candidate.candidateCode}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-white">
                            {simulatedScore.toFixed(1)}%
                          </span>
                          {isModified && delta !== 0 && (
                            <span
                              className={`ml-1 text-[11px] ${
                                delta > 0 ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              ({delta > 0 ? '+' : ''}
                              {delta.toFixed(1)})
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-cyan-400 whitespace-nowrap">
                          {candidate.evidenceCoverage}%
                        </td>
                        <td
                          className="px-2 py-3 text-slate-300 max-w-[115px] truncate"
                          title={matchedSkills.join(', ') || 'None verified'}
                        >
                          {matchedSkills.slice(0, 2).join(', ') || 'None verified'}
                          {matchedSkills.length > 2 ? ` +${matchedSkills.length - 2}` : ''}
                        </td>
                        <td
                          className="px-2 py-3 text-slate-400 max-w-[110px] truncate"
                          title={missingSkills.length > 0 ? missingSkills.join(', ') : 'None'}
                        >
                          {missingSkills.length > 0 ? missingSkills.join(', ') : 'None'}
                        </td>
                        <td className="px-2 py-3 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              candidate.status === 'completed'
                                ? 'text-emerald-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {candidate.status === 'completed' ? 'Verified' : 'Needs Review'}
                          </span>
                        </td>
                        <td className="px-2.5 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            aria-label={`Analyze ${candidate.candidateCode}`}
                            onClick={() => onSelectCandidate(candidate.id)}
                            className="rounded border border-slate-700 bg-[#091224] px-2 py-1 text-xs font-medium text-cyan-300 hover:border-cyan-400/50 hover:bg-slate-800 transition-colors"
                          >
                            Analyze
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </MotionCard>

        {/* What-If Weight Simulator */}
        {showSimulator && (
          <MotionCard delay={0.16} hoverLift={false} className="glass-surface rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  What-If Weight Simulator
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Adjust evaluation weights; deterministic normalization keeps sum at 100%.
                </p>
              </div>
              <button
                type="button"
                aria-label="Reset weights to default"
                onClick={() => setSimWeights({ ...DEFAULT_WEIGHTS })}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3.5">
              {(Object.keys(CRITERION_LABELS) as CriterionKey[]).map((key) => (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`weight-${key}`} className="font-medium text-slate-300">
                      {CRITERION_LABELS[key]}
                    </label>
                    <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                      {normalizedSim[key].toFixed(1)}%
                    </span>
                  </div>
                  <input
                    id={`weight-${key}`}
                    type="range"
                    min={0}
                    max={70}
                    step={1}
                    value={simWeights[key]}
                    onChange={(e) =>
                      setSimWeights({ ...simWeights, [key]: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              ))}
            </div>

            {weightMessage && (
              <p role="status" className="text-xs text-cyan-200 bg-cyan-950/50 border border-cyan-500/30 rounded p-2.5">
                {weightMessage}
              </p>
            )}

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                disabled={!isModified || savingWeights}
                onClick={handleApplyWeights}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-45 transition-colors"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{savingWeights ? 'Applying...' : 'Apply & Audit Weight Override'}</span>
              </button>
            </div>
          </MotionCard>
        )}
      </div>
    </div>
  );
};
