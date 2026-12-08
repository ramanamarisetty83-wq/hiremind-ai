import React, { useMemo, useState } from 'react';
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import { GitCompare } from 'lucide-react';
import { api } from '../lib/api';
import {
  CRITERION_LABELS,
  CandidateEvaluation,
  ComparisonMatrixResult,
  CriterionKey,
  JobRequisition,
} from '../types/hiremind';
import { MotionCard } from './motion/MotionPrimitives';

interface ComparisonViewProps {
  activeJob: JobRequisition;
  candidates: CandidateEvaluation[];
  onSelectCandidate: (candidateId: string) => void;
}

const RADAR_COLORS = ['#22D3EE', '#A78BFA', '#F59E0B', '#34D399', '#94A3B8'];

export const ComparisonView: React.FC<ComparisonViewProps> = ({
  activeJob,
  candidates,
  onSelectCandidate,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    candidates.slice(0, 3).map((c) => c.id)
  );
  const [matrix, setMatrix] = useState<ComparisonMatrixResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => selectedIds.includes(c.id)),
    [candidates, selectedIds]
  );

  const RADAR_SHORT_LABELS: Record<CriterionKey, string> = {
    requiredTechnicalSkills: 'Tech Skills',
    relevantWorkExperience: 'Experience',
    responsibilitiesAlignment: 'Responsibilities',
    educationAndQualifications: 'Education',
    projectsAndAchievements: 'Projects',
    preferredSkills: 'Preferred',
  };

  const radarData = useMemo(() => {
    return (Object.keys(CRITERION_LABELS) as CriterionKey[]).map((key) => {
      const point: Record<string, string | number> = {
        criterion: RADAR_SHORT_LABELS[key],
      };
      selectedCandidates.forEach((c) => {
        point[c.candidateCode] = c.criterionScores[key];
      });
      return point;
    });
  }, [selectedCandidates]);

  const toggleCandidate = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (selectedIds.length < 5) {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleGenerateMatrix = async () => {
    if (selectedIds.length < 2) {
      setError('Select at least 2 candidates to generate a comparison matrix.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await api.generateComparison(activeJob.id, selectedIds);
      setMatrix(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate comparison.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <MotionCard delay={0.04} hoverLift={false} className="glass-surface rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <h2 className="font-display text-base font-semibold text-white">
            Select Candidates to Compare (2–5)
          </h2>
          <div className="flex flex-wrap gap-2">
            {candidates.map((c) => {
              const checked = selectedIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCandidate(c.id)}
                  className={`rounded-md border px-3 py-1.5 font-mono text-xs transition-colors ${
                    checked
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-[#091224] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {c.candidateCode} · {c.matchScore.toFixed(1)}%
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerateMatrix}
          disabled={loading || selectedIds.length < 2}
          className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 shrink-0 whitespace-nowrap transition-colors"
        >
          <GitCompare className="h-3.5 w-3.5" />
          <span>{loading ? 'Synthesizing Comparison...' : 'Generate AI Comparison Matrix'}</span>
        </button>
      </MotionCard>

      {error && (
        <div role="alert" className="rounded-md border border-red-500/40 bg-red-950/50 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {matrix && (
        <MotionCard delay={0.05} className="rounded-lg border border-cyan-500/35 bg-cyan-950/35 p-4 text-xs text-cyan-100">
          <p className="font-semibold text-cyan-300 mb-1">Comparison Agent Synthesis</p>
          <p className="leading-relaxed">{matrix.summary}</p>
        </MotionCard>
      )}

      {/* Radar Chart + 3D Skill Constellation + Matrix Table */}
      {selectedCandidates.length >= 2 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <MotionCard delay={0.1} className="glass-surface rounded-lg p-5">
              <h3 className="font-display text-sm font-semibold text-white mb-2">
                Criterion Profile Overlay
              </h3>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart
                    data={radarData}
                    cx="50%"
                    cy="50%"
                    outerRadius="64%"
                    margin={{ top: 10, right: 24, bottom: 10, left: 24 }}
                  >
                    <PolarGrid stroke="rgba(148,163,184,0.2)" />
                    <PolarAngleAxis dataKey="criterion" tick={{ fontSize: 11, fill: '#CBD5E1' }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#64748B' }} />
                    {selectedCandidates.map((c, idx) => (
                      <Radar
                        key={c.id}
                        name={c.candidateCode}
                        dataKey={c.candidateCode}
                        stroke={RADAR_COLORS[idx % RADAR_COLORS.length]}
                        fill={RADAR_COLORS[idx % RADAR_COLORS.length]}
                        fillOpacity={0.18}
                        isAnimationActive={false}
                      />
                    ))}
                    <Legend wrapperStyle={{ fontSize: '11px', color: '#CBD5E1' }} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </MotionCard>

            <MotionCard className="glass-surface rounded-lg p-5 flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Required Skill Alignment Matrix
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Exact, semantic equivalent, partial, and missing skill coverage
                  </p>
                </div>
                <span className="text-[11px] font-mono text-cyan-400 whitespace-nowrap">
                  Exact · Equiv · Partial
                </span>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400 font-medium">
                    <tr>
                      <th className="py-2 pr-3">Required Skill</th>
                      {selectedCandidates.map((c) => (
                        <th key={c.id} className="py-2 px-2 font-mono text-white text-center">
                          {c.candidateCode}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {activeJob.requiredSkills.slice(0, 8).map((skill) => (
                      <tr key={skill}>
                        <td className="py-2 pr-3 text-slate-200 font-medium">{skill}</td>
                        {selectedCandidates.map((c) => {
                          const match = c.skillMatches.find(
                            (sm) => sm.skillName.toLowerCase() === skill.toLowerCase()
                          );
                          const status = match?.status || 'missing';
                          return (
                            <td key={c.id} className="py-2 px-2 text-center font-mono text-[11px]">
                              <span
                                className={
                                  status === 'exact'
                                    ? 'text-emerald-400 font-semibold'
                                    : status === 'equivalent'
                                    ? 'text-cyan-400 font-semibold'
                                    : status === 'partial'
                                    ? 'text-amber-400'
                                    : 'text-slate-500'
                                }
                              >
                                {status === 'exact'
                                  ? 'Exact'
                                  : status === 'equivalent'
                                  ? 'Equiv'
                                  : status === 'partial'
                                  ? 'Partial'
                                  : '—'}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </MotionCard>
          </div>

          <MotionCard delay={0.2} hoverLift={false} className="glass-surface rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#091224] text-slate-400 font-medium">
                  <tr>
                    <th className="px-4 py-3 w-44">Evaluation Dimension</th>
                    {selectedCandidates.map((c) => (
                      <th key={c.id} className="px-4 py-3 font-mono text-white">
                        <button
                          type="button"
                          onClick={() => onSelectCandidate(c.id)}
                          className="hover:text-cyan-400 hover:underline"
                        >
                          {c.candidateCode}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-300">Match / Evidence</td>
                    {selectedCandidates.map((c) => (
                      <td key={c.id} className="px-4 py-3 font-mono tabular-nums">
                        <strong className="text-white">{c.matchScore.toFixed(1)}%</strong> ·{' '}
                        <span className="text-cyan-400">{c.evidenceCoverage}% cov</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-300">Strongest Skills</td>
                    {selectedCandidates.map((c) => (
                      <td key={c.id} className="px-4 py-3 text-slate-200">
                        {c.skillMatches
                          .filter((s) => s.status === 'exact' || s.status === 'equivalent')
                          .map((s) => s.skillName)
                          .slice(0, 4)
                          .join(', ') || 'None'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-300">Partial Matches</td>
                    {selectedCandidates.map((c) => (
                      <td key={c.id} className="px-4 py-3 text-amber-300">
                        {c.skillMatches
                          .filter((s) => s.status === 'partial')
                          .map((s) => s.skillName)
                          .join(', ') || 'None'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-300">Missing Evidence</td>
                    {selectedCandidates.map((c) => (
                      <td key={c.id} className="px-4 py-3 text-red-400">
                        {c.skillMatches
                          .filter((s) => s.status === 'missing')
                          .map((s) => s.skillName)
                          .join(', ') || 'None'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-300">Qualification Alignment</td>
                    {selectedCandidates.map((c) => {
                      const row = matrix?.rows.find((r) => r.candidateId === c.id);
                      return (
                        <td key={c.id} className="px-4 py-3 text-slate-300">
                          {row?.qualificationAlignment ||
                            (c.education[0]
                              ? `${c.education[0].degree} (${c.education[0].institution})`
                              : 'Unknown')}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-300">Uncertainties</td>
                    {selectedCandidates.map((c) => (
                      <td key={c.id} className="px-4 py-3 text-slate-400">
                        {c.uncertainties.length > 0
                          ? c.uncertainties.map((u) => u.message).join(' | ')
                          : 'No contradictions detected'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-300">Evidence Explanation</td>
                    {selectedCandidates.map((c) => {
                      const row = matrix?.rows.find((r) => r.candidateId === c.id);
                      return (
                        <td key={c.id} className="px-4 py-3 text-slate-300">
                          {row?.evidenceBackedExplanation || c.summary}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </MotionCard>
        </div>
      )}
    </div>
  );
};
