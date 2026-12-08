export interface ScoringWeights {
  requiredTechnicalSkills: number;
  relevantWorkExperience: number;
  responsibilitiesAlignment: number;
  educationAndQualifications: number;
  projectsAndAchievements: number;
  preferredSkills: number;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  requiredTechnicalSkills: 35,
  relevantWorkExperience: 25,
  responsibilitiesAlignment: 15,
  educationAndQualifications: 10,
  projectsAndAchievements: 10,
  preferredSkills: 5,
};

export type CriterionKey = keyof ScoringWeights;

export const CRITERION_LABELS: Record<CriterionKey, string> = {
  requiredTechnicalSkills: 'Required Technical Skills',
  relevantWorkExperience: 'Relevant Work Experience',
  responsibilitiesAlignment: 'Job Responsibilities Alignment',
  educationAndQualifications: 'Education & Qualifications',
  projectsAndAchievements: 'Projects & Achievements',
  preferredSkills: 'Preferred Skills',
};

export interface CriterionScores {
  requiredTechnicalSkills: number;
  relevantWorkExperience: number;
  responsibilitiesAlignment: number;
  educationAndQualifications: number;
  projectsAndAchievements: number;
  preferredSkills: number;
}

export interface CriterionBreakdown {
  key: CriterionKey;
  label: string;
  rawScore: number;
  normalizedWeight: number;
  weightedContribution: number;
}

export type SkillMatchStatus = 'exact' | 'equivalent' | 'partial' | 'missing';

export interface SkillMatch {
  skillName: string;
  requirementType: 'required' | 'preferred';
  status: SkillMatchStatus;
  matchedTerm?: string;
  similarityScore: number;
  explanation: string;
  evidenceIds: string[];
}

export interface EvidenceItem {
  id: string;
  claim: string;
  sourceQuote: string;
  pageNumber: number;
  relevance: string;
  confidence: number;
  verifiedInSource: boolean;
  category: 'skill' | 'experience' | 'education' | 'project' | 'certification';
}

export interface UncertaintyFlag {
  id: string;
  type:
    | 'contradiction'
    | 'timeline_gap'
    | 'unsupported_claim'
    | 'ambiguous_date'
    | 'prompt_injection'
    | 'quality_warning';
  severity: 'high' | 'medium' | 'low';
  message: string;
  pageNumber?: number;
}

export interface WorkExperienceItem {
  title: string;
  company: string;
  startDate: string;
  endDate: string;
  durationMonths: number | null;
  highlights: string[];
  pageNumber: number;
}

export interface EducationItem {
  degree: string;
  institution: string;
  year: string;
  pageNumber: number;
}

export interface CertificationItem {
  name: string;
  issuer: string;
  pageNumber: number;
}

export interface ProjectItem {
  name: string;
  summary: string;
  technologies: string[];
  pageNumber: number;
}

export interface ParsedPage {
  pageNumber: number;
  text: string;
}

export interface ResumeQualityReport {
  readabilityScore: number;
  completenessScore: number;
  pageCount: number;
  wordCount: number;
  hasStructuredDates: boolean;
  hasContactInfo: boolean;
  warnings: string[];
}

export interface FairScreenReport {
  piiRedacted: boolean;
  redactedFields: string[];
  biasRiskFlags: string[];
  protectedAttributesExcluded: boolean;
}

export interface RecruiterNote {
  id: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface CandidateEvaluation {
  id: string;
  jobId: string;
  resumeId: string;
  candidateCode: string;
  fingerprint: string;
  fileName: string;
  matchScore: number;
  evidenceCoverage: number;
  extractionConfidence: number;
  status: 'queued' | 'processing' | 'completed' | 'needs_review';
  criterionScores: CriterionScores;
  skillMatches: SkillMatch[];
  evidenceRecords: EvidenceItem[];
  uncertainties: UncertaintyFlag[];
  experiences: WorkExperienceItem[];
  education: EducationItem[];
  certifications: CertificationItem[];
  projects: ProjectItem[];
  pages: ParsedPage[];
  qualityReport: ResumeQualityReport;
  fairScreen: FairScreenReport;
  summary: string;
  recruiterNotes: RecruiterNote[];
  processingMs: number;
  tokenUsage: number;
  evaluatedAt: string;
  isDuplicateOf?: string;
}

export interface JobRequisition {
  id: string;
  title: string;
  department: string;
  rawDescription: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minYearsExperience: number;
  educationRequirement: string;
  certifications: string[];
  responsibilities: string[];
  technicalCompetencies: string[];
  weights: ScoringWeights;
  status: 'draft' | 'active' | 'completed';
  createdAt: string;
  updatedAt: string;
}

export interface ResumeUploadRecord {
  id: string;
  jobId: string;
  candidateCode: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fingerprint: string;
  isDuplicate: boolean;
  duplicateOf?: string;
  pages: ParsedPage[];
  sanitizedText: string;
  qualityReport: ResumeQualityReport;
  fairScreen: FairScreenReport;
  injectionWarnings: UncertaintyFlag[];
  status: 'uploaded' | 'queued' | 'processing' | 'completed' | 'failed';
  error?: string;
  uploadedAt: string;
}

export interface AnalysisBatchStatus {
  analysisId: string;
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  totalResumes: number;
  completedResumes: number;
  failedResumes: number;
  items: {
    resumeId: string;
    candidateCode: string;
    fileName: string;
    status: 'queued' | 'processing' | 'completed' | 'failed';
    error?: string;
  }[];
  startedAt: string;
  completedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  jobId: string;
  action: string;
  actor: string;
  modelVersion: string;
  ruleSnapshot: string;
  details: string;
  createdAt: string;
}

export interface ComparisonMatrixResult {
  id: string;
  jobId: string;
  candidateIds: string[];
  generatedAt: string;
  summary: string;
  rows: {
    candidateId: string;
    candidateCode: string;
    matchScore: number;
    evidenceCoverage: number;
    strongestSkills: string[];
    relevantExperienceYears: number | null;
    missingEvidence: string[];
    partialMatches: string[];
    qualificationAlignment: string;
    keyUncertainties: string[];
    evidenceBackedExplanation: string;
  }[];
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: { candidateCode: string; pageNumber: number; quote: string }[];
  proposedAction?: {
    type: 'weight_adjustment';
    label: string;
    weights: ScoringWeights;
  };
  createdAt: string;
}

export interface TelemetryMetrics {
  avgProcessingTimeMs: number;
  lastBatchTimeMs: number;
  totalEvaluationsRun: number;
  totalTokensUsed: number;
  cacheHits: number;
  cacheMisses: number;
  failureCount: number;
  concurrencyLimit: number;
  modelName: string;
  embeddingModelName: string;
}

export interface WorkspaceUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'recruiter' | 'hiring_manager' | 'auditor';
  organizationName: string;
  isDemoMode: boolean;
}
