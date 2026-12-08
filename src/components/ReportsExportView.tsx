import React from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { CandidateEvaluation, JobRequisition } from '../types/hiremind';
import { MotionCard } from './motion/MotionPrimitives';

interface ReportsExportViewProps {
  activeJob: JobRequisition;
  candidates: CandidateEvaluation[];
}

export const ReportsExportView: React.FC<ReportsExportViewProps> = ({
  activeJob,
  candidates,
}) => {
  const sorted = [...candidates].sort((a, b) => b.matchScore - a.matchScore);

  const triggerDownload = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <MotionCard delay={0.04} className="glass-surface rounded-lg p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <FileSpreadsheet className="h-6 w-6 text-cyan-400" />
            <h2 className="font-display text-base font-semibold text-white">
              CSV Analytical Dataset
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Structured spreadsheet export including deterministic criterion scores, evidence
              coverage, matched/missing skills, SHA-256 document fingerprints, and uncertainty flags.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `/api/v1/reports/${encodeURIComponent(activeJob.id)}/csv`,
                `hiremind-${activeJob.id}-report.csv`
              )
            }
            className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-700 bg-[#091224] px-4 py-2 text-xs font-medium text-slate-100 hover:border-cyan-400/50 hover:bg-slate-800 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" />
            <span>Download CSV Report</span>
          </button>
        </MotionCard>

        <MotionCard delay={0.1} className="glass-surface rounded-lg p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <FileText className="h-6 w-6 text-violet-400" />
            <h2 className="font-display text-base font-semibold text-white">
              Executive PDF Evaluation Dossier
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Formatted compliance-ready PDF report containing active rubric weights, ranked
              candidate summaries, verbatim EvidenceTrace quotes, and recent audit log entries.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `/api/v1/reports/${encodeURIComponent(activeJob.id)}/pdf`,
                `hiremind-${activeJob.id}-report.pdf`
              )
            }
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PDF Report</span>
          </button>
        </MotionCard>
      </section>

      <MotionCard delay={0.16} hoverLift={false} className="glass-surface rounded-lg overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4">
          <h3 className="font-display text-sm font-semibold text-white">
            Report Preview · {activeJob.title}
          </h3>
          <p className="text-xs text-slate-400">
            {sorted.length} evaluated candidate record(s) included in export
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#091224] text-slate-400 font-medium">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Candidate ID</th>
                <th className="px-4 py-3 text-right">Match Score</th>
                <th className="px-4 py-3 text-right">Evidence</th>
                <th className="px-4 py-3">Verified Quotes</th>
                <th className="px-4 py-3">Uncertainty Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {sorted.map((c, idx) => (
                <tr key={c.id} className="hover:bg-slate-800/35">
                  <td className="px-4 py-3 font-mono text-slate-400">#{idx + 1}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-white">
                    {c.candidateCode}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-100">
                    {c.matchScore.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-400">
                    {c.evidenceCoverage}%
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">
                    {c.evidenceRecords.filter((e) => e.verifiedInSource).length} /{' '}
                    {c.evidenceRecords.length}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{c.uncertainties.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </MotionCard>
    </div>
  );
};
