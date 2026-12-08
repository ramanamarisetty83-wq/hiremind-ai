import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSearch,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react';
import { calculateDeterministicScore } from '../engine/scoring';
import { api } from '../lib/api';
import {
  CandidateEvaluation,
  EvidenceItem,
  JobRequisition,
  RecruiterNote,
} from '../types/hiremind';
import { AnimatedMatchRing, MotionCard } from './motion/MotionPrimitives';

interface CandidateDetailViewProps {
  activeJob: JobRequisition;
  candidate: CandidateEvaluation | null;
  allCandidates: CandidateEvaluation[];
  onSelectCandidate: (candidateId: string) => void;
  onBackToResults: () => void;
  onNoteAdded: (candidateId: string, note: RecruiterNote) => Promise<void>;
}

export const CandidateDetailView: React.FC<CandidateDetailViewProps> = ({
  activeJob,
  candidate,
  allCandidates,
  onSelectCandidate,
  onBackToResults,
  onNoteAdded,
}) => {
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(
    candidate?.evidenceRecords[0] || null
  );
  const [activePage, setActivePage] = useState<number>(
    candidate?.evidenceRecords[0]?.pageNumber || 1
  );
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setSelectedEvidence(candidate?.evidenceRecords[0] || null);
    setActivePage(candidate?.evidenceRecords[0]?.pageNumber || 1);
  }, [candidate?.id]);

  const scoreBreakdown = useMemo(() => {
    if (!candidate) return null;
    return calculateDeterministicScore(candidate.criterionScores, activeJob.weights);
  }, [candidate, activeJob.weights]);

  if (!candidate) {
    return (
      <div className="glass-surface rounded-lg p-10 text-center space-y-3">
        <p className="text-sm font-medium text-slate-200">No candidate selected</p>
        <button
          type="button"
          onClick={onBackToResults}
          className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
        >
          Return to Candidate Results
        </button>
      </div>
    );
  }

  const currentPageObj =
    candidate.pages.find((p) => p.pageNumber === activePage) || candidate.pages[0];

  const handleSelectEvidence = (ev: EvidenceItem) => {
    setSelectedEvidence(ev);
    setActivePage(ev.pageNumber);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setSavingNote(true);
    try {
      const note = await api.addCandidateNote(candidate.id, noteInput.trim(), 'Recruiter');
      await onNoteAdded(candidate.id, note);
      setNoteInput('');
    } finally {
      setSavingNote(false);
    }
  };

  const renderHighlightedText = (pageText: string, quote?: string) => {
    if (!quote || quote.length < 8) return pageText;
    const idx = pageText.toLowerCase().indexOf(quote.toLowerCase().slice(0, 32));
    if (idx === -1) return pageText;
    const matchEnd = Math.min(pageText.length, idx + quote.length);
    return (
      <>
        {pageText.slice(0, idx)}
        <mark className="bg-cyan-400/35 text-cyan-100 border border-cyan-400/50 rounded px-1">
          {pageText.slice(idx, matchEnd)}
        </mark>
        {pageText.slice(matchEnd)}
      </>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Candidate Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToResults}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-cyan-300 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Candidate Results</span>
        </button>

        <div className="flex items-center gap-2">
          <label htmlFor="candidate-switcher" className="text-xs text-slate-400">
            Inspect Candidate:
          </label>
          <select
            id="candidate-switcher"
            value={candidate.id}
            onChange={(e) => {
              const next = allCandidates.find((c) => c.id === e.target.value);
              onSelectCandidate(e.target.value);
              setSelectedEvidence(next?.evidenceRecords[0] || null);
              setActivePage(next?.evidenceRecords[0]?.pageNumber || 1);
            }}
            className="rounded-md border border-slate-700 bg-[#0B1528] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            {allCandidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.candidateCode} ({c.matchScore.toFixed(1)}%)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Candidate Summary Header with Animated Match Rings */}
      <MotionCard delay={0.04} className="glass-surface rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono font-semibold text-white text-base">
                {candidate.candidateCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>{candidate.fileName}</span>
              <span aria-hidden="true">·</span>
              <span>Fingerprint {candidate.fingerprint.slice(0, 10)}</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{candidate.summary}</p>
          </div>

          <div className="flex items-center gap-5 border-t lg:border-t-0 lg:border-l border-slate-800 pt-4 lg:pt-0 lg:pl-6 shrink-0">
            <AnimatedMatchRing
              value={candidate.matchScore}
              label="Match Score"
              tone={candidate.matchScore >= 75 ? 'cyan' : 'amber'}
            />
            <AnimatedMatchRing
              value={candidate.evidenceCoverage}
              label="Evidence Cov."
              tone="violet"
            />
            <AnimatedMatchRing
              value={candidate.extractionConfidence}
              label="Extraction"
              tone="emerald"
            />
          </div>
        </div>
      </MotionCard>

      {/* Uncertainty & Contradiction Alerts */}
      {candidate.uncertainties.length > 0 && (
        <MotionCard delay={0.1} className="rounded-lg border border-amber-500/35 bg-amber-950/35 p-4 space-y-2">
          <h2 className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span>Uncertainty & Contradiction Indicators ({candidate.uncertainties.length})</span>
          </h2>
          <ul className="space-y-1.5 text-xs text-amber-100/90">
            {candidate.uncertainties.map((u) => (
              <li key={u.id}>
                <span className="font-mono font-semibold uppercase mr-1.5 text-amber-300">[{u.type}]</span>
                {u.message}
                {u.pageNumber ? ` (Page ${u.pageNumber})` : ''}
              </li>
            ))}
          </ul>
        </MotionCard>
      )}

      {/* EvidenceTrace Split-Pane */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MotionCard delay={0.14} hoverLift={false} className="glass-surface rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
              <FileSearch className="h-4 w-4 text-cyan-400" />
              <span>EvidenceTrace Citations</span>
            </h2>
            <span className="text-xs text-slate-400">Click any claim to trace source page</span>
          </div>

          <div className="divide-y divide-slate-800/70 max-h-[380px] overflow-y-auto pr-1">
            {candidate.evidenceRecords.map((ev) => {
              const isSelected = selectedEvidence?.id === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => handleSelectEvidence(ev)}
                  className={`w-full text-left py-3 px-2.5 rounded-md transition-all ${
                    isSelected
                      ? 'bg-cyan-500/12 border border-cyan-500/30'
                      : 'hover:bg-slate-800/45 border border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-white">{ev.claim}</span>
                    <span className="font-mono text-cyan-400 shrink-0">Page {ev.pageNumber}</span>
                  </div>
                  <p className="mt-1 text-xs italic text-slate-300">“{ev.sourceQuote}”</p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400">
                    <span>{ev.verifiedInSource ? 'Verified in source' : 'Unverified quote'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{ev.confidence}% conf</span>
                  </div>
                </button>
              );
            })}
          </div>
        </MotionCard>

        <MotionCard delay={0.18} hoverLift={false} className="glass-surface rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
            <h3 className="font-display text-sm font-semibold text-white">
              Sanitized Source Page Viewer
            </h3>
            <div className="flex items-center gap-1">
              {candidate.pages.map((p) => (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => setActivePage(p.pageNumber)}
                  className={`rounded px-2.5 py-1 font-mono text-xs transition-colors ${
                    activePage === p.pageNumber
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  P{p.pageNumber}
                </button>
              ))}
            </div>
          </div>

          <pre className="flex-1 whitespace-pre-wrap font-mono text-xs text-slate-200 leading-relaxed bg-[#060D1A] border border-slate-800 rounded-md p-4 max-h-[360px] overflow-y-auto">
            {currentPageObj
              ? renderHighlightedText(
                  currentPageObj.text,
                  selectedEvidence?.pageNumber === currentPageObj.pageNumber
                    ? selectedEvidence.sourceQuote
                    : undefined
                )
              : 'No page content available.'}
          </pre>
        </MotionCard>
      </section>

      {/* Score Breakdown + Skill Gap Intelligence */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <MotionCard delay={0.22} className="glass-surface rounded-lg p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Deterministic Score Breakdown
          </h2>
          <div className="space-y-3">
            {scoreBreakdown?.breakdown.map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono text-slate-100 tabular-nums">
                    {item.rawScore} × {item.normalizedWeight}% ={' '}
                    <strong className="text-cyan-300">{item.weightedContribution.toFixed(1)}</strong>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${Math.max(0, Math.min(100, item.rawScore))}%` }}
                    className="h-full bg-gradient-to-r from-cyan-400 to-violet-400"
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-slate-800 flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0" />
            <span>
              FairScreen redacted:{' '}
              {candidate.fairScreen.redactedFields.join(', ') || 'No PII detected'}
            </span>
          </div>
        </MotionCard>

        <MotionCard delay={0.26} hoverLift={false} className="lg:col-span-2 glass-surface rounded-lg overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-4">
            <h2 className="font-display text-base font-semibold text-white">
              Skill Gap Intelligence
            </h2>
            <p className="text-xs text-slate-400">
              Distinguishes exact matches from semantic equivalents, partials, and missing evidence
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#091224] text-slate-400 font-medium">
                <tr>
                  <th className="px-4 py-2.5">Requirement</th>
                  <th className="px-4 py-2.5">Match Type</th>
                  <th className="px-4 py-2.5">Candidate Evidence</th>
                  <th className="px-4 py-2.5 text-right">Cosine Sim.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {candidate.skillMatches.map((sm, idx) => (
                  <tr key={`${sm.skillName}-${idx}`} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-medium text-white">
                      {sm.skillName}{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        ({sm.requirementType})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          sm.status === 'exact'
                            ? 'text-emerald-400'
                            : sm.status === 'equivalent'
                            ? 'text-cyan-400'
                            : sm.status === 'partial'
                            ? 'text-amber-400'
                            : 'text-red-400'
                        }`}
                      >
                        {sm.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">
                      {sm.matchedTerm ? (
                        <div>
                          <span className="font-medium text-white">{sm.matchedTerm}</span>
                          <p className="text-[11px] text-slate-400">{sm.explanation}</p>
                        </div>
                      ) : (
                        <span className="text-slate-400">{sm.explanation}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-100">
                      <div className="inline-flex items-center gap-2">
                        <div className="hidden sm:block w-14 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${Math.round(sm.similarityScore * 100)}%` }}
                            className={`h-full ${
                              sm.status === 'missing'
                                ? 'bg-red-500'
                                : sm.status === 'partial'
                                ? 'bg-amber-400'
                                : 'bg-cyan-400'
                            }`}
                          />
                        </div>
                        <span>{(sm.similarityScore * 100).toFixed(0)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MotionCard>
      </div>

      {/* Experience Timeline & Recruiter Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MotionCard delay={0.3} className="glass-surface rounded-lg p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Extracted Experience & Education Timeline
          </h2>
          <div className="divide-y divide-slate-800/70">
            {candidate.experiences.map((exp, idx) => (
              <div key={idx} className="py-3 first:pt-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    {exp.title} · {exp.company}
                  </span>
                  <span className="font-mono text-cyan-400">
                    {exp.startDate} – {exp.endDate} (P{exp.pageNumber})
                  </span>
                </div>
                <ul className="mt-1.5 list-disc pl-4 space-y-1 text-xs text-slate-300">
                  {exp.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            ))}
            {candidate.education.map((edu, idx) => (
              <div key={`edu-${idx}`} className="py-3 flex items-center justify-between text-xs">
                <span className="text-slate-200 font-medium">
                  {edu.degree} — {edu.institution}
                </span>
                <span className="font-mono text-slate-400">
                  {edu.year} (P{edu.pageNumber})
                </span>
              </div>
            ))}
          </div>
        </MotionCard>

        <MotionCard delay={0.34} className="glass-surface rounded-lg p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Recruiter Review Notes
          </h2>
          <form onSubmit={handleAddNote} className="space-y-2.5">
            <label htmlFor="recruiter-note-input" className="sr-only">
              Add recruiter note
            </label>
            <textarea
              id="recruiter-note-input"
              rows={3}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Record interview follow-up questions or evidence verification notes..."
              className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingNote || !noteInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>{savingNote ? 'Saving...' : 'Save Recruiter Note'}</span>
            </button>
          </form>

          <div className="divide-y divide-slate-800/70">
            {candidate.recruiterNotes.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">No recruiter notes recorded yet.</p>
            ) : (
              candidate.recruiterNotes.map((n) => (
                <div key={n.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium text-slate-200 inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-cyan-400" />
                      {n.authorName}
                    </span>
                    <span className="font-mono">{n.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <p className="text-xs text-slate-300">{n.content}</p>
                </div>
              ))
            )}
          </div>
        </MotionCard>
      </div>
    </div>
  );
};
