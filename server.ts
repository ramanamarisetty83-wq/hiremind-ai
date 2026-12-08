import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { calculateDeterministicScore, normalizeWeights } from './src/engine/scoring.ts';
import {
  INITIAL_METRICS,
  SEED_AUDIT_LOGS,
  SEED_CANDIDATES,
  SEED_JOB,
} from './src/engine/seedData.ts';
import {
  analyzeJobDescriptionWithAgent,
  evaluateResumeWithAgents,
  generateComparisonMatrix,
  runCopilotInvestigation,
  telemetryCounters,
} from './src/server/aiAgents.ts';
import { parseUploadedDocument } from './src/server/documentParser.ts';
import { generateCsvReport, generatePdfReport } from './src/server/reportGenerator.ts';
import {
  AnalysisBatchStatus,
  AuditLogRecord,
  CandidateEvaluation,
  ComparisonMatrixResult,
  CopilotMessage,
  JobRequisition,
  ResumeUploadRecord,
  ScoringWeights,
} from './src/types/hiremind.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security headers & request parsing
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.json({ limit: '2mb' }));

// Simple sliding-window rate limiter on /api/v1/*
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
app.use('/api/v1', (req, res, next) => {
  const ip = req.ip || 'local';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt < now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (bucket.count >= 240) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
  }
  bucket.count += 1;
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 20 },
});

// Server-side in-memory store seeded with deterministic synthetic dataset
const store = {
  jobs: new Map<string, JobRequisition>([[SEED_JOB.id, SEED_JOB]]),
  activeJobId: SEED_JOB.id,
  resumes: new Map<string, ResumeUploadRecord>(
    SEED_CANDIDATES.map((c) => [
      c.resumeId,
      {
        id: c.resumeId,
        jobId: c.jobId,
        candidateCode: c.candidateCode,
        fileName: c.fileName,
        mimeType: c.fileName.endsWith('.docx')
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf',
        fileSize: 48200,
        fingerprint: c.fingerprint,
        isDuplicate: false,
        pages: c.pages,
        sanitizedText: c.pages.map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text}`).join('\n\n'),
        qualityReport: c.qualityReport,
        fairScreen: c.fairScreen,
        injectionWarnings: c.uncertainties.filter((u) => u.type === 'prompt_injection'),
        status: 'completed',
        uploadedAt: c.evaluatedAt,
      },
    ])
  ),
  evaluations: new Map<string, CandidateEvaluation>(SEED_CANDIDATES.map((c) => [c.id, c])),
  analyses: new Map<string, AnalysisBatchStatus>(),
  comparisons: new Map<string, ComparisonMatrixResult>(),
  auditLogs: [...SEED_AUDIT_LOGS] as AuditLogRecord[],
  settings: {
    concurrencyLimit: 3,
    retentionDays: 90,
    fairScreenEnabled: true,
    modelName: process.env.LLM_MODEL || 'gemini-4-hydrogen',
    embeddingModelName: process.env.EMBEDDING_MODEL || 'gemini-embedding-2',
  },
  lastBatchTimeMs: INITIAL_METRICS.lastBatchTimeMs,
};

function recordAudit(jobId: string, action: string, actor: string, details: string) {
  const job = store.jobs.get(jobId);
  const w = job?.weights;
  const ruleSnapshot = w
    ? `Tech ${w.requiredTechnicalSkills}% / Exp ${w.relevantWorkExperience}% / Resp ${w.responsibilitiesAlignment}% / Edu ${w.educationAndQualifications}% / Proj ${w.projectsAndAchievements}% / Pref ${w.preferredSkills}%`
    : 'Default policy';
  store.auditLogs.unshift({
    id: `audit_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    jobId,
    action,
    actor,
    modelVersion: store.settings.modelName,
    ruleSnapshot,
    details,
    createdAt: new Date().toISOString(),
  });
}

function getTelemetry() {
  const evals = Array.from(store.evaluations.values());
  const avgMs =
    evals.length > 0
      ? Math.round(evals.reduce((acc, e) => acc + e.processingMs, 0) / evals.length)
      : INITIAL_METRICS.avgProcessingTimeMs;
  return {
    avgProcessingTimeMs: avgMs,
    lastBatchTimeMs: store.lastBatchTimeMs,
    totalEvaluationsRun: evals.length,
    totalTokensUsed: telemetryCounters.totalTokensUsed,
    cacheHits: telemetryCounters.cacheHits,
    cacheMisses: telemetryCounters.cacheMisses,
    failureCount: telemetryCounters.failureCount,
    concurrencyLimit: store.settings.concurrencyLimit,
    modelName: store.settings.modelName,
    embeddingModelName: store.settings.embeddingModelName,
  };
}

// Health & Readiness
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'hiremind-api', timestamp: new Date().toISOString() });
});

app.get('/ready', (_req, res) => {
  res.json({
    ready: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    activeJobs: store.jobs.size,
  });
});

// Workspace Snapshot
app.get('/api/v1/workspace', (req, res) => {
  const jobId = String(req.query.jobId || store.activeJobId);
  const activeJob = store.jobs.get(jobId) || Array.from(store.jobs.values())[0];
  const candidates = Array.from(store.evaluations.values())
    .filter((c) => c.jobId === activeJob?.id)
    .sort((a, b) => b.matchScore - a.matchScore);
  const resumes = Array.from(store.resumes.values()).filter((r) => r.jobId === activeJob?.id);

  res.json({
    jobs: Array.from(store.jobs.values()),
    activeJob,
    resumes,
    candidates,
    auditLogs: store.auditLogs.filter((l) => !activeJob || l.jobId === activeJob.id),
    metrics: getTelemetry(),
    settings: store.settings,
  });
});

// Job Description Intelligence Agent
app.post('/api/v1/jobs/analyze', upload.single('file'), async (req, res, next) => {
  try {
    let rawDescription = String(req.body?.rawDescription || '').trim();
    if (req.file) {
      const parsed = await parseUploadedDocument(req.file);
      rawDescription = parsed.pages.map((p) => p.text).join('\n\n');
    }
    if (rawDescription.length < 30) {
      return res.status(400).json({ error: 'Job description must be at least 30 characters.' });
    }
    const extracted = await analyzeJobDescriptionWithAgent(rawDescription, store.settings.modelName);
    res.json({ rawDescription, ...extracted });
  } catch (err) {
    next(err);
  }
});

// Create & List Jobs
app.post('/api/v1/jobs', (req, res) => {
  const {
    title,
    department,
    rawDescription,
    requiredSkills,
    preferredSkills,
    minYearsExperience,
    educationRequirement,
    certifications,
    responsibilities,
    technicalCompetencies,
    weights,
  } = req.body || {};

  if (!title || !rawDescription) {
    return res.status(400).json({ error: 'Job title and description are required.' });
  }

  const normalizedWeights = normalizeWeights(weights || SEED_JOB.weights);
  const id = `job_${Date.now()}`;
  const now = new Date().toISOString();
  const job: JobRequisition = {
    id,
    title: String(title).trim(),
    department: String(department || 'Engineering').trim(),
    rawDescription: String(rawDescription).trim(),
    requiredSkills: Array.isArray(requiredSkills) ? requiredSkills : [],
    preferredSkills: Array.isArray(preferredSkills) ? preferredSkills : [],
    minYearsExperience: Number(minYearsExperience) || 0,
    educationRequirement: String(educationRequirement || 'Not specified'),
    certifications: Array.isArray(certifications) ? certifications : [],
    responsibilities: Array.isArray(responsibilities) ? responsibilities : [],
    technicalCompetencies: Array.isArray(technicalCompetencies) ? technicalCompetencies : [],
    weights: normalizedWeights,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  store.jobs.set(job.id, job);
  store.activeJobId = job.id;
  recordAudit(job.id, 'JOB_CREATED', 'Recruiter', `Created job requisition "${job.title}" with normalized rubric weights.`);
  res.status(201).json(job);
});

app.get('/api/v1/jobs', (_req, res) => {
  res.json(Array.from(store.jobs.values()));
});

app.get('/api/v1/jobs/:jobId', (req, res) => {
  const job = store.jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
});

app.put('/api/v1/jobs/:jobId', (req, res) => {
  const existing = store.jobs.get(req.params.jobId);
  if (!existing) return res.status(404).json({ error: 'Job not found' });

  const updated: JobRequisition = {
    ...existing,
    ...req.body,
    id: existing.id,
    weights: req.body?.weights ? normalizeWeights(req.body.weights) : existing.weights,
    updatedAt: new Date().toISOString(),
  };
  store.jobs.set(updated.id, updated);
  store.activeJobId = updated.id;
  recordAudit(updated.id, 'JOB_REQUIREMENTS_UPDATED', 'Recruiter', `Updated requirements for "${updated.title}".`);
  res.json(updated);
});

app.put('/api/v1/jobs/:jobId/weights', (req, res) => {
  const job = store.jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const newWeights = normalizeWeights(req.body?.weights as ScoringWeights);
  const actor = String(req.body?.actor || 'Recruiter');
  job.weights = newWeights;
  job.updatedAt = new Date().toISOString();
  store.jobs.set(job.id, job);

  // Recalculate all candidate scores deterministically
  const updatedCandidates: CandidateEvaluation[] = [];
  for (const [evalId, candidate] of store.evaluations.entries()) {
    if (candidate.jobId === job.id) {
      const { finalScore } = calculateDeterministicScore(candidate.criterionScores, newWeights);
      const updated = { ...candidate, matchScore: finalScore };
      store.evaluations.set(evalId, updated);
      updatedCandidates.push(updated);
    }
  }

  recordAudit(
    job.id,
    'WEIGHT_OVERRIDE_APPLIED',
    actor,
    `Updated rubric weights and deterministically recalculated ${updatedCandidates.length} candidate scores.`
  );

  res.json({
    job,
    candidates: updatedCandidates.sort((a, b) => b.matchScore - a.matchScore),
  });
});

// Resume Upload & Duplicate Fingerprinting
app.post('/api/v1/resumes/upload', upload.array('files', 20), async (req, res, next) => {
  try {
    const jobId = String(req.body?.jobId || store.activeJobId);
    const job = store.jobs.get(jobId);
    if (!job) return res.status(404).json({ error: 'Target job requisition not found.' });

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'Please select at least one PDF, DOCX, or TXT resume file.' });
    }

    const existingForJob = Array.from(store.resumes.values()).filter((r) => r.jobId === jobId);
    const results: ResumeUploadRecord[] = [];

    for (const file of files) {
      const parsed = await parseUploadedDocument(file);
      const duplicateMatch = existingForJob.find((r) => r.fingerprint === parsed.fingerprint);
      const codeNum = String(500 + store.resumes.size + 1).padStart(4, '0');
      const resumeId = `res_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

      const record: ResumeUploadRecord = {
        id: resumeId,
        jobId,
        candidateCode: `CAND-${codeNum}`,
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        fileSize: parsed.fileSize,
        fingerprint: parsed.fingerprint,
        isDuplicate: Boolean(duplicateMatch),
        duplicateOf: duplicateMatch?.candidateCode,
        pages: parsed.pages,
        sanitizedText: parsed.sanitizedText,
        qualityReport: parsed.qualityReport,
        fairScreen: parsed.fairScreen,
        injectionWarnings: parsed.injectionWarnings,
        status: 'uploaded',
        uploadedAt: new Date().toISOString(),
      };

      store.resumes.set(record.id, record);
      existingForJob.push(record);
      results.push(record);

      if (record.isDuplicate) {
        recordAudit(
          jobId,
          'DUPLICATE_RESUME_DETECTED',
          'Fingerprint Guard',
          `Submission "${record.fileName}" (${record.candidateCode}) matches SHA-256 fingerprint of ${record.duplicateOf}.`
        );
      }
      if (record.injectionWarnings.length > 0) {
        recordAudit(
          jobId,
          'PROMPT_INJECTION_NEUTRALIZED',
          'FairScreen Security Guard',
          `Detected suspicious prompt-override text in "${record.fileName}" (${record.candidateCode}).`
        );
      }
    }

    res.status(201).json({ uploaded: results });
  } catch (err) {
    next(err);
  }
});

app.get('/api/v1/resumes', (req, res) => {
  const jobId = String(req.query.jobId || store.activeJobId);
  res.json(Array.from(store.resumes.values()).filter((r) => r.jobId === jobId));
});

app.delete('/api/v1/resumes/:resumeId', (req, res) => {
  const resume = store.resumes.get(req.params.resumeId);
  if (!resume) return res.status(404).json({ error: 'Resume not found' });
  store.resumes.delete(resume.id);
  store.evaluations.delete(`eval_${resume.id}`);
  recordAudit(resume.jobId, 'RESUME_DELETED', 'Recruiter', `Deleted resume ${resume.candidateCode} (${resume.fileName}).`);
  res.json({ deleted: true, id: resume.id });
});

// Async Batch Processing Engine
async function runBatchWorker(analysisId: string, job: JobRequisition, resumeIds: string[]) {
  const batch = store.analyses.get(analysisId);
  if (!batch) return;
  batch.status = 'processing';
  const batchStart = Date.now();

  const concurrency = Math.max(1, Math.min(6, store.settings.concurrencyLimit));
  let cursor = 0;

  async function worker() {
    while (cursor < resumeIds.length) {
      const idx = cursor++;
      const resumeId = resumeIds[idx];
      const resume = store.resumes.get(resumeId);
      const item = batch!.items.find((i) => i.resumeId === resumeId);
      if (!resume || !item) continue;

      item.status = 'processing';
      resume.status = 'processing';
      try {
        const evaluation = await evaluateResumeWithAgents(resume, job, store.settings.modelName);
        store.evaluations.set(evaluation.id, evaluation);
        resume.status = 'completed';
        item.status = 'completed';
        batch!.completedResumes += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Evaluation failed';
        resume.status = 'failed';
        resume.error = msg;
        item.status = 'failed';
        item.error = msg;
        batch!.failedResumes += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, resumeIds.length) }, () => worker()));

  batch.status = batch.failedResumes === batch.totalResumes && batch.totalResumes > 0 ? 'failed' : 'completed';
  batch.completedAt = new Date().toISOString();
  store.lastBatchTimeMs = Date.now() - batchStart;

  recordAudit(
    job.id,
    'BATCH_EVALUATION_COMPLETED',
    'HireMind Scoring Engine',
    `Processed ${batch.totalResumes} resumes (${batch.completedResumes} succeeded, ${batch.failedResumes} failed) in ${store.lastBatchTimeMs}ms.`
  );
}

app.post('/api/v1/analysis/start', (req, res) => {
  const jobId = String(req.body?.jobId || store.activeJobId);
  const job = store.jobs.get(jobId);
  if (!job) return res.status(404).json({ error: 'Job requisition not found.' });

  const requestedIds: string[] | undefined = Array.isArray(req.body?.resumeIds)
    ? req.body.resumeIds
    : undefined;

  const targetResumes = Array.from(store.resumes.values()).filter((r) => {
    if (r.jobId !== jobId) return false;
    if (requestedIds) return requestedIds.includes(r.id);
    return r.status === 'uploaded' || r.status === 'failed';
  });

  if (targetResumes.length === 0) {
    return res.status(400).json({ error: 'No pending uploaded resumes found for this job.' });
  }

  const analysisId = `an_${Date.now()}`;
  const batch: AnalysisBatchStatus = {
    analysisId,
    jobId,
    status: 'queued',
    totalResumes: targetResumes.length,
    completedResumes: 0,
    failedResumes: 0,
    items: targetResumes.map((r) => {
      r.status = 'queued';
      return {
        resumeId: r.id,
        candidateCode: r.candidateCode,
        fileName: r.fileName,
        status: 'queued',
      };
    }),
    startedAt: new Date().toISOString(),
  };

  store.analyses.set(analysisId, batch);
  // Launch asynchronously without blocking HTTP response
  void runBatchWorker(
    analysisId,
    job,
    targetResumes.map((r) => r.id)
  );

  res.status(202).json(batch);
});

app.get('/api/v1/analysis/:analysisId', (req, res) => {
  const batch = store.analyses.get(req.params.analysisId);
  if (!batch) return res.status(404).json({ error: 'Analysis batch not found' });
  res.json(batch);
});

app.get('/api/v1/analysis/:analysisId/status', (req, res) => {
  const batch = store.analyses.get(req.params.analysisId);
  if (!batch) return res.status(404).json({ error: 'Analysis batch not found' });
  res.json(batch);
});

// Candidates & Evidence
app.get('/api/v1/candidates', (req, res) => {
  const jobId = String(req.query.jobId || store.activeJobId);
  const statusFilter = req.query.status ? String(req.query.status) : null;
  const minScore = req.query.minScore ? Number(req.query.minScore) : 0;

  let list = Array.from(store.evaluations.values()).filter((c) => c.jobId === jobId);
  if (statusFilter && statusFilter !== 'all') {
    list = list.filter((c) => c.status === statusFilter);
  }
  if (minScore > 0) {
    list = list.filter((c) => c.matchScore >= minScore);
  }
  list.sort((a, b) => b.matchScore - a.matchScore);
  res.json(list);
});

app.get('/api/v1/candidates/:candidateId', (req, res) => {
  const candidate = store.evaluations.get(req.params.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate evaluation not found' });
  res.json(candidate);
});

app.get('/api/v1/candidates/:candidateId/evidence', (req, res) => {
  const candidate = store.evaluations.get(req.params.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate evaluation not found' });
  res.json({
    candidateCode: candidate.candidateCode,
    evidenceRecords: candidate.evidenceRecords,
    pages: candidate.pages,
    uncertainties: candidate.uncertainties,
  });
});

app.post('/api/v1/candidates/:candidateId/notes', (req, res) => {
  const candidate = store.evaluations.get(req.params.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate evaluation not found' });
  const content = String(req.body?.content || '').trim();
  const authorName = String(req.body?.authorName || 'Recruiter').trim();
  if (!content) return res.status(400).json({ error: 'Note content is required.' });

  const note = {
    id: `note_${Date.now()}`,
    authorName,
    content,
    createdAt: new Date().toISOString(),
  };
  candidate.recruiterNotes.unshift(note);
  recordAudit(
    candidate.jobId,
    'RECRUITER_NOTE_ADDED',
    authorName,
    `Added human review note to ${candidate.candidateCode}.`
  );
  res.status(201).json(note);
});

// Candidate Comparison Matrix
app.post('/api/v1/comparisons', async (req, res, next) => {
  try {
    const jobId = String(req.body?.jobId || store.activeJobId);
    const job = store.jobs.get(jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const candidateIds: string[] = Array.isArray(req.body?.candidateIds) ? req.body.candidateIds : [];
    const selected = Array.from(store.evaluations.values()).filter(
      (c) => c.jobId === jobId && (candidateIds.length === 0 || candidateIds.includes(c.id))
    );
    if (selected.length < 2) {
      return res.status(400).json({ error: 'Select at least 2 evaluated candidates to compare.' });
    }

    const matrix = await generateComparisonMatrix(job, selected.slice(0, 5), store.settings.modelName);
    store.comparisons.set(matrix.id, matrix);
    recordAudit(
      jobId,
      'COMPARISON_MATRIX_GENERATED',
      'Comparison Agent',
      `Compared ${selected.slice(0, 5).map((c) => c.candidateCode).join(', ')} across standardized criteria.`
    );
    res.status(201).json(matrix);
  } catch (err) {
    next(err);
  }
});

app.get('/api/v1/comparisons/:comparisonId', (req, res) => {
  const cmp = store.comparisons.get(req.params.comparisonId);
  if (!cmp) return res.status(404).json({ error: 'Comparison not found' });
  res.json(cmp);
});

// Recruitment Investigation Copilot
app.post('/api/v1/agent/chat', async (req, res, next) => {
  try {
    const jobId = String(req.body?.jobId || store.activeJobId);
    const job = store.jobs.get(jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const question = String(req.body?.question || '').trim();
    if (!question) return res.status(400).json({ error: 'Question cannot be empty.' });

    const history: CopilotMessage[] = Array.isArray(req.body?.history) ? req.body.history : [];
    const candidates = Array.from(store.evaluations.values()).filter((c) => c.jobId === jobId);

    const reply = await runCopilotInvestigation(
      question,
      job,
      candidates,
      history,
      store.settings.modelName
    );
    res.json(reply);
  } catch (err) {
    next(err);
  }
});

// Exportable Reports (CSV & PDF)
app.get('/api/v1/reports/:jobId/csv', (req, res) => {
  const job = store.jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  const candidates = Array.from(store.evaluations.values()).filter((c) => c.jobId === job.id);
  const csv = generateCsvReport(job, candidates);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="hiremind-${job.id}-report.csv"`);
  res.send(csv);
});

app.get('/api/v1/reports/:jobId/pdf', (req, res) => {
  const job = store.jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  const candidates = Array.from(store.evaluations.values()).filter((c) => c.jobId === job.id);
  const logs = store.auditLogs.filter((l) => l.jobId === job.id);
  const pdfBuffer = generatePdfReport(job, candidates, logs);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="hiremind-${job.id}-report.pdf"`);
  res.send(pdfBuffer);
});

// Audit, Metrics & Settings
app.get('/api/v1/audit', (req, res) => {
  const jobId = req.query.jobId ? String(req.query.jobId) : null;
  const logs = jobId ? store.auditLogs.filter((l) => l.jobId === jobId) : store.auditLogs;
  res.json(logs);
});

app.get('/api/v1/metrics', (_req, res) => {
  res.json(getTelemetry());
});

app.put('/api/v1/settings', (req, res) => {
  const { concurrencyLimit, retentionDays, fairScreenEnabled, modelName } = req.body || {};
  if (typeof concurrencyLimit === 'number') {
    store.settings.concurrencyLimit = Math.max(1, Math.min(6, concurrencyLimit));
  }
  if (typeof retentionDays === 'number') {
    store.settings.retentionDays = Math.max(7, Math.min(365, retentionDays));
  }
  if (typeof fairScreenEnabled === 'boolean') {
    store.settings.fairScreenEnabled = fairScreenEnabled;
  }
  if (typeof modelName === 'string' && modelName.trim()) {
    store.settings.modelName = modelName.trim();
  }
  recordAudit(
    store.activeJobId,
    'PLATFORM_SETTINGS_UPDATED',
    'Workspace Admin',
    `Concurrency=${store.settings.concurrencyLimit}, Retention=${store.settings.retentionDays}d, FairScreen=${store.settings.fairScreenEnabled}, Model=${store.settings.modelName}`
  );
  res.json(store.settings);
});

// Centralized API Error Handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[HireMind API Error]', err?.message || err);
  const message = err instanceof Error ? err.message : 'Internal server error';
  const status =
    message.includes('Unsupported file') || message.includes('must be')
      ? 400
      : message.includes('high demand') || message.includes('503')
      ? 503
      : 500;
  res.status(status).json({ error: message });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HireMind AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
