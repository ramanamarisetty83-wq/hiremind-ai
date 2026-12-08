import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Play,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  AnalysisBatchStatus,
  CandidateEvaluation,
  JobRequisition,
  ResumeUploadRecord,
} from '../types/hiremind';
import { MotionCard } from './motion/MotionPrimitives';

type PipelinePhase = 'idle' | 'uploading' | 'queued' | 'processing' | 'completed' | 'failed';

interface ResumeUploadViewProps {
  activeJob: JobRequisition;
  resumes: ResumeUploadRecord[];
  candidates: CandidateEvaluation[];
  onRefreshWorkspace: () => Promise<void>;
  onViewResults: () => void;
}

export const ResumeUploadView: React.FC<ResumeUploadViewProps> = ({
  activeJob,
  resumes,
  candidates,
  onRefreshWorkspace,
  onViewResults,
}) => {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeBatch, setActiveBatch] = useState<AnalysisBatchStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!activeBatch || activeBatch.status === 'completed' || activeBatch.status === 'failed') {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const latest = await api.getAnalysisStatus(activeBatch.analysisId);
        setActiveBatch(latest);
        if (latest.status === 'completed' || latest.status === 'failed') {
          await onRefreshWorkspace();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Lost connection while polling batch status.');
      }
    }, 900);
    return () => clearInterval(timer);
  }, [activeBatch, onRefreshWorkspace]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await api.uploadResumes(activeJob.id, files);
      const dupCount = res.uploaded.filter((r) => r.isDuplicate).length;
      const injCount = res.uploaded.filter((r) => r.injectionWarnings.length > 0).length;
      const parts = [`Uploaded ${res.uploaded.length} resume(s) with PII redaction applied.`];
      if (dupCount > 0) parts.push(`${dupCount} duplicate fingerprint(s) flagged.`);
      if (injCount > 0) parts.push(`${injCount} prompt-injection payload(s) isolated.`);
      setInfo(parts.join(' '));
      await onRefreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleStartBatch = async () => {
    setError(null);
    setInfo(null);
    try {
      const batch = await api.startAnalysis(activeJob.id);
      setActiveBatch(batch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start batch analysis.');
    }
  };

  const handleDelete = async (resumeId: string, code: string) => {
    try {
      await api.deleteResume(resumeId);
      setInfo(`Removed ${code} from queue.`);
      await onRefreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete resume.');
    }
  };

  const pendingCount = resumes.filter((r) => r.status === 'uploaded' || r.status === 'failed').length;

  // Derive strictly factual pipeline state from live backend statuses
  const scannerPhase: PipelinePhase = useMemo(() => {
    if (error || activeBatch?.status === 'failed') return 'failed';
    if (uploading) return 'uploading';
    if (activeBatch?.status === 'queued') return 'queued';
    if (activeBatch?.status === 'processing') return 'processing';
    if (activeBatch?.status === 'completed') {
      return activeBatch.failedResumes === activeBatch.totalResumes && activeBatch.totalResumes > 0
        ? 'failed'
        : 'completed';
    }
    return resumes.some((r) => r.status === 'completed') ? 'completed' : 'idle';
  }, [error, uploading, activeBatch, resumes]);

  const progressRatio = useMemo(() => {
    if (activeBatch && activeBatch.totalResumes > 0) {
      return (activeBatch.completedResumes + activeBatch.failedResumes) / activeBatch.totalResumes;
    }
    if (resumes.length === 0) return 0;
    return resumes.filter((r) => r.status === 'completed').length / resumes.length;
  }, [activeBatch, resumes]);

  const extractedSkillLabels = useMemo(() => {
    const set = new Set<string>();
    candidates.forEach((c) => {
      c.skillMatches
        .filter((s) => s.status === 'exact' || s.status === 'equivalent')
        .forEach((s) => set.add(s.skillName));
    });
    return Array.from(set).slice(0, 10);
  }, [candidates]);

  const stageLabel =
    scannerPhase === 'failed'
      ? 'Pipeline Halted — Review Errors'
      : scannerPhase === 'uploading'
      ? 'Stage 1/3 · Document Ingestion & PII Redaction'
      : scannerPhase === 'queued'
      ? 'Stage 2/3 · Queued in Evaluation Worker Pool'
      : scannerPhase === 'processing'
      ? `Stage 2/3 · Semantic Extraction (${activeBatch?.completedResumes || 0}/${activeBatch?.totalResumes || 0})`
      : scannerPhase === 'completed'
      ? 'Stage 3/3 · Verified & Ranked'
      : 'Scanner Ready · Awaiting Submission';

  return (
    <div className="space-y-6">
      {/* Interactive 3D Scanner + Upload Dropzone */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <MotionCard delay={0.04} hoverLift={false} className="lg:col-span-7">
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFiles(e.dataTransfer.files);
            }}
            className={`h-full rounded-xl border-2 border-dashed p-8 text-center flex flex-col justify-center transition-colors ${
              dragging
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700/80 bg-[#0B1528]/90 hover:border-cyan-500/40'
            }`}
          >
            <UploadCloud className="mx-auto h-9 w-9 text-cyan-400" />
            <h2 className="mt-3 font-display text-base font-semibold text-white">
              Upload Candidate Resumes
            </h2>
            <p className="mt-1 text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
              Accepts PDF, DOCX, and TXT files up to 10 MB each. Resumes undergo SHA-256 duplicate
              fingerprinting, readability analysis, and FairScreen PII redaction on ingestion.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <label className="cursor-pointer rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors">
                <span>{uploading ? 'Parsing Documents...' : 'Select Resume Files'}</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.md"
                  disabled={uploading}
                  onChange={(e) => {
                    void handleFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={handleStartBatch}
                disabled={pendingCount === 0 || activeBatch?.status === 'processing'}
                className="inline-flex items-center gap-1.5 rounded-md border border-violet-500/40 bg-violet-500/20 px-4 py-2 text-xs font-medium text-violet-200 hover:bg-violet-500/30 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {activeBatch?.status === 'processing'
                    ? 'Processing Batch...'
                    : `Evaluate Pending (${pendingCount})`}
                </span>
              </button>
            </div>
          </section>
        </MotionCard>

        {/* Live 2D Document Processing Status Panel */}
        <MotionCard className="lg:col-span-5 glass-surface rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Document Processing Status
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">{stageLabel}</p>
            </div>
            {(scannerPhase === 'processing' || scannerPhase === 'uploading' || scannerPhase === 'queued') && (
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400 shrink-0" />
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-800/80 bg-[#060D1A] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Batch Progress</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  scannerPhase === 'failed'
                    ? 'text-red-400'
                    : scannerPhase === 'completed'
                    ? 'text-emerald-400'
                    : 'text-cyan-400'
                }`}
              >
                {Math.round(progressRatio * 100)}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${Math.round(progressRatio * 100)}%` }}
                className={`h-full ${
                  scannerPhase === 'failed'
                    ? 'bg-red-500'
                    : scannerPhase === 'completed'
                    ? 'bg-emerald-400'
                    : 'bg-cyan-400'
                }`}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono">
              <div className={scannerPhase === 'uploading' ? 'text-cyan-300 font-semibold' : 'text-slate-400'}>
                1. Ingestion
              </div>
              <div
                className={
                  scannerPhase === 'queued' || scannerPhase === 'processing'
                    ? 'text-cyan-300 font-semibold'
                    : 'text-slate-400'
                }
              >
                2. Verification
              </div>
              <div
                className={
                  scannerPhase === 'completed'
                    ? 'text-emerald-400 font-semibold'
                    : scannerPhase === 'failed'
                    ? 'text-red-400 font-semibold'
                    : 'text-slate-400'
                }
              >
                3. {scannerPhase === 'failed' ? 'Failed' : 'Ranked'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Verified Skills Detected</span>
              <span className="font-mono text-cyan-400 tabular-nums">
                {extractedSkillLabels.length}
              </span>
            </div>
            {extractedSkillLabels.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-300">
                {extractedSkillLabels.slice(0, 6).map((skill, idx) => (
                  <span key={skill} className="font-mono text-cyan-300">
                    {idx > 0 ? '· ' : ''}
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>
        </MotionCard>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-500/40 bg-red-950/50 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}
      {info && (
        <div role="status" className="rounded-md border border-cyan-500/40 bg-cyan-950/40 px-4 py-3 text-xs text-cyan-200">
          {info}
        </div>
      )}

      {/* Live Batch Progress Panel */}
      {activeBatch && (
        <MotionCard delay={0.05} className="glass-surface rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Batch Processing Status · <span className="font-mono text-cyan-400">{activeBatch.analysisId}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {activeBatch.completedResumes} of {activeBatch.totalResumes} completed
                {activeBatch.failedResumes > 0 ? ` · ${activeBatch.failedResumes} failed` : ''}
              </p>
            </div>
            {activeBatch.status === 'completed' && activeBatch.completedResumes > 0 && (
              <button
                type="button"
                onClick={onViewResults}
                className="rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                View Ranked Results
              </button>
            )}
          </div>

          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                activeBatch.status === 'failed' ? 'bg-red-500' : 'bg-cyan-400'
              }`}
              style={{
                width: `${Math.round(progressRatio * 100)}%`,
              }}
            />
          </div>

          <div className="divide-y divide-slate-800/80 text-xs">
            {activeBatch.items.map((item) => (
              <div key={item.resumeId} className="py-2 flex items-center justify-between gap-4">
                <span className="font-mono text-slate-200">
                  {item.candidateCode} · {item.fileName}
                </span>
                <span
                  className={`font-medium ${
                    item.status === 'completed'
                      ? 'text-emerald-400'
                      : item.status === 'failed'
                      ? 'text-red-400'
                      : 'text-cyan-400'
                  }`}
                >
                  {item.status.toUpperCase()}
                  {item.error ? ` — ${item.error}` : ''}
                </span>
              </div>
            ))}
          </div>
        </MotionCard>
      )}

      {/* Uploaded Queue & Quality / Fingerprint Table */}
      <MotionCard delay={0.18} hoverLift={false} className="glass-surface rounded-lg overflow-hidden">
        <div className="border-b border-slate-800/80 px-5 py-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Document Queue & Quality Analyzer
            </h3>
            <p className="text-xs text-slate-400">
              {resumes.length} document(s) registered for {activeJob.title}
            </p>
          </div>
        </div>

        {resumes.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No resumes uploaded yet for this requisition. Use the upload dropzone above to ingest PDF or DOCX files.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#091224] text-slate-400 font-medium">
                <tr>
                  <th className="px-4 py-3">Candidate ID</th>
                  <th className="px-4 py-3">File & Pages</th>
                  <th className="px-4 py-3">SHA-256 Fingerprint</th>
                  <th className="px-4 py-3 text-right">Quality</th>
                  <th className="px-4 py-3">Safety & Alerts</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {resumes.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/35">
                    <td className="px-4 py-3 font-mono font-medium text-white whitespace-nowrap">
                      {r.candidateCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 text-slate-200">
                        <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[180px]">{r.fileName}</span>
                        <span className="text-slate-500 font-mono">({r.pages.length}p)</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-400 whitespace-nowrap">
                      {r.fingerprint.slice(0, 12)}…
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-200">
                      {r.qualityReport.readabilityScore}% / {r.qualityReport.completenessScore}%
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      {r.isDuplicate && (
                        <div className="inline-flex items-center gap-1 text-amber-400 font-medium mr-2">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Duplicate of {r.duplicateOf}</span>
                        </div>
                      )}
                      {r.injectionWarnings.length > 0 && (
                        <div className="inline-flex items-center gap-1 text-red-400 font-medium mr-2">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>Injection neutralized</span>
                        </div>
                      )}
                      {!r.isDuplicate && r.injectionWarnings.length === 0 && (
                        <div className="inline-flex items-center gap-1 text-slate-300">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          <span>
                            {r.fairScreen.piiRedacted
                              ? `Redacted (${r.fairScreen.redactedFields.length})`
                              : 'Clean'}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          r.status === 'completed'
                            ? 'text-emerald-400'
                            : r.status === 'failed'
                            ? 'text-red-400'
                            : r.status === 'processing' || r.status === 'queued'
                            ? 'text-cyan-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Delete ${r.candidateCode}`}
                        onClick={() => handleDelete(r.id, r.candidateCode)}
                        className="rounded p-1 text-slate-400 hover:bg-red-950/60 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </MotionCard>
    </div>
  );
};
