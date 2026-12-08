import {
  AnalysisBatchStatus,
  AuditLogRecord,
  CandidateEvaluation,
  ComparisonMatrixResult,
  CopilotMessage,
  JobRequisition,
  RecruiterNote,
  ResumeUploadRecord,
  ScoringWeights,
  TelemetryMetrics,
} from '../types/hiremind';

export interface WorkspacePayload {
  jobs: JobRequisition[];
  activeJob: JobRequisition;
  resumes: ResumeUploadRecord[];
  candidates: CandidateEvaluation[];
  auditLogs: AuditLogRecord[];
  metrics: TelemetryMetrics;
  settings: {
    concurrencyLimit: number;
    retentionDays: number;
    fairScreenEnabled: boolean;
    modelName: string;
    embeddingModelName: string;
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getWorkspace: (jobId?: string) =>
    requestJson<WorkspacePayload>(
      jobId ? `/api/v1/workspace?jobId=${encodeURIComponent(jobId)}` : '/api/v1/workspace'
    ),

  analyzeJobDescription: (formDataOrText: FormData | { rawDescription: string }) => {
    if (formDataOrText instanceof FormData) {
      return requestJson<
        Omit<JobRequisition, 'id' | 'weights' | 'status' | 'createdAt' | 'updatedAt'>
      >('/api/v1/jobs/analyze', { method: 'POST', body: formDataOrText });
    }
    return requestJson<
      Omit<JobRequisition, 'id' | 'weights' | 'status' | 'createdAt' | 'updatedAt'>
    >('/api/v1/jobs/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formDataOrText),
    });
  },

  createJob: (payload: Partial<JobRequisition>) =>
    requestJson<JobRequisition>('/api/v1/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateJob: (jobId: string, payload: Partial<JobRequisition>) =>
    requestJson<JobRequisition>(`/api/v1/jobs/${encodeURIComponent(jobId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  applyWeightOverride: (jobId: string, weights: ScoringWeights, actor: string) =>
    requestJson<{ job: JobRequisition; candidates: CandidateEvaluation[] }>(
      `/api/v1/jobs/${encodeURIComponent(jobId)}/weights`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weights, actor }),
      }
    ),

  uploadResumes: (jobId: string, files: File[]) => {
    const fd = new FormData();
    fd.append('jobId', jobId);
    files.forEach((f) => fd.append('files', f));
    return requestJson<{ uploaded: ResumeUploadRecord[] }>('/api/v1/resumes/upload', {
      method: 'POST',
      body: fd,
    });
  },

  deleteResume: (resumeId: string) =>
    requestJson<{ deleted: boolean }>(`/api/v1/resumes/${encodeURIComponent(resumeId)}`, {
      method: 'DELETE',
    }),

  startAnalysis: (jobId: string, resumeIds?: string[]) =>
    requestJson<AnalysisBatchStatus>('/api/v1/analysis/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, resumeIds }),
    }),

  getAnalysisStatus: (analysisId: string) =>
    requestJson<AnalysisBatchStatus>(
      `/api/v1/analysis/${encodeURIComponent(analysisId)}/status`
    ),

  addCandidateNote: (candidateId: string, content: string, authorName: string) =>
    requestJson<RecruiterNote>(`/api/v1/candidates/${encodeURIComponent(candidateId)}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, authorName }),
    }),

  generateComparison: (jobId: string, candidateIds: string[]) =>
    requestJson<ComparisonMatrixResult>('/api/v1/comparisons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, candidateIds }),
    }),

  askCopilot: (jobId: string, question: string, history: CopilotMessage[]) =>
    requestJson<CopilotMessage>('/api/v1/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, question, history }),
    }),

  updateSettings: (payload: {
    concurrencyLimit?: number;
    retentionDays?: number;
    fairScreenEnabled?: boolean;
    modelName?: string;
  }) =>
    requestJson<WorkspacePayload['settings']>('/api/v1/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
