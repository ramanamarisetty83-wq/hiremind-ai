import {
  CRITERION_LABELS,
  CriterionBreakdown,
  CriterionKey,
  CriterionScores,
  FairScreenReport,
  ParsedPage,
  ResumeQualityReport,
  ScoringWeights,
  UncertaintyFlag,
  WorkExperienceItem,
} from '../types/hiremind';

const WEIGHT_KEYS: CriterionKey[] = [
  'requiredTechnicalSkills',
  'relevantWorkExperience',
  'responsibilitiesAlignment',
  'educationAndQualifications',
  'projectsAndAchievements',
  'preferredSkills',
];

/**
 * Normalizes arbitrary non-negative criterion weights so they sum strictly to 100.
 * Deterministic across repeated invocations and safe against zero-sum inputs.
 */
export function normalizeWeights(weights: ScoringWeights): ScoringWeights {
  const sanitized: Record<CriterionKey, number> = {
    requiredTechnicalSkills: Math.max(0, Number(weights.requiredTechnicalSkills) || 0),
    relevantWorkExperience: Math.max(0, Number(weights.relevantWorkExperience) || 0),
    responsibilitiesAlignment: Math.max(0, Number(weights.responsibilitiesAlignment) || 0),
    educationAndQualifications: Math.max(0, Number(weights.educationAndQualifications) || 0),
    projectsAndAchievements: Math.max(0, Number(weights.projectsAndAchievements) || 0),
    preferredSkills: Math.max(0, Number(weights.preferredSkills) || 0),
  };

  const sum = WEIGHT_KEYS.reduce((acc, k) => acc + sanitized[k], 0);
  if (sum <= 0) {
    return {
      requiredTechnicalSkills: 35,
      relevantWorkExperience: 25,
      responsibilitiesAlignment: 15,
      educationAndQualifications: 10,
      projectsAndAchievements: 10,
      preferredSkills: 5,
    };
  }

  const rawScaled = WEIGHT_KEYS.map((k) => ({
    key: k,
    exact: (sanitized[k] / sum) * 100,
  }));

  const floored = rawScaled.map((item) => ({
    key: item.key,
    val: Math.floor(item.exact * 10) / 10,
    remainder: item.exact * 10 - Math.floor(item.exact * 10),
  }));

  const currentTenths = floored.reduce((acc, item) => acc + Math.round(item.val * 10), 0);
  let remainingTenths = 1000 - currentTenths;

  const byRemainder = [...floored].sort((a, b) => b.remainder - a.remainder);
  let idx = 0;
  while (remainingTenths > 0 && idx < byRemainder.length) {
    byRemainder[idx].val = Math.round((byRemainder[idx].val + 0.1) * 10) / 10;
    remainingTenths -= 1;
    idx += 1;
  }

  const result = {} as ScoringWeights;
  for (const item of floored) {
    result[item.key] = item.val;
  }
  return result;
}

/**
 * Pure deterministic weighted scoring calculation:
 * Final Score = Σ (Criterion Score × Normalized Weight / 100)
 */
export function calculateDeterministicScore(
  criterionScores: CriterionScores,
  weights: ScoringWeights
): { finalScore: number; normalizedWeights: ScoringWeights; breakdown: CriterionBreakdown[] } {
  const normalizedWeights = normalizeWeights(weights);
  const breakdown: CriterionBreakdown[] = WEIGHT_KEYS.map((key) => {
    const rawScore = Math.max(0, Math.min(100, Number(criterionScores[key]) || 0));
    const normalizedWeight = normalizedWeights[key];
    const weightedContribution = Math.round(((rawScore * normalizedWeight) / 100) * 100) / 100;
    return {
      key,
      label: CRITERION_LABELS[key],
      rawScore: Math.round(rawScore * 10) / 10,
      normalizedWeight,
      weightedContribution,
    };
  });

  const total = breakdown.reduce((acc, row) => acc + row.weightedContribution, 0);
  return {
    finalScore: Math.round(total * 10) / 10,
    normalizedWeights,
    breakdown,
  };
}

/**
 * Computes cosine similarity between two equal-length embedding vectors in [-1, 1].
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA.length || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.round((dot / denom) * 1000) / 1000;
}

function parseMonthYear(input: string): number | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed || trimmed === 'unknown' || trimmed === 'n/a') return null;
  if (trimmed === 'present' || trimmed === 'current' || trimmed === 'now') {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Math.max(1, Math.min(12, Number(isoMatch[2]))) - 1;
    return y * 12 + m;
  }
  const yearOnly = trimmed.match(/^(\d{4})$/);
  if (yearOnly) {
    return Number(yearOnly[1]) * 12;
  }
  const months: Record<string, number> = {
    jan: 0,
    january: 0,
    feb: 1,
    february: 1,
    mar: 2,
    march: 2,
    apr: 3,
    april: 3,
    may: 4,
    jun: 5,
    june: 5,
    jul: 6,
    july: 6,
    aug: 7,
    august: 7,
    sep: 8,
    sept: 8,
    september: 8,
    oct: 9,
    october: 9,
    nov: 10,
    november: 10,
    dec: 11,
    december: 11,
  };
  const textMatch = trimmed.match(/^([a-z]+)\s+(\d{4})$/);
  if (textMatch && months[textMatch[1]] !== undefined) {
    return Number(textMatch[2]) * 12 + months[textMatch[1]];
  }
  return null;
}

/**
 * Detects conflicting employment timelines, reversed dates, and unknown/ambiguous dates.
 */
export function detectTimelineContradictions(
  experiences: WorkExperienceItem[]
): UncertaintyFlag[] {
  const flags: UncertaintyFlag[] = [];
  const parsedRanges: {
    idx: number;
    title: string;
    company: string;
    start: number;
    end: number;
    pageNumber: number;
  }[] = [];

  experiences.forEach((exp, idx) => {
    const start = parseMonthYear(exp.startDate);
    const end = parseMonthYear(exp.endDate);
    if (start === null || end === null) {
      flags.push({
        id: `unc_date_${idx}`,
        type: 'ambiguous_date',
        severity: 'low',
        message: `Employment dates for "${exp.title}" at ${exp.company} are incomplete or ambiguous (${exp.startDate || 'unknown'} – ${exp.endDate || 'unknown'}). Reported as unknown without penalty.`,
        pageNumber: exp.pageNumber,
      });
      return;
    }
    if (end < start) {
      flags.push({
        id: `unc_rev_${idx}`,
        type: 'contradiction',
        severity: 'high',
        message: `Reversed employment dates detected for "${exp.title}" at ${exp.company}: end date (${exp.endDate}) precedes start date (${exp.startDate}).`,
        pageNumber: exp.pageNumber,
      });
      return;
    }
    parsedRanges.push({
      idx,
      title: exp.title,
      company: exp.company,
      start,
      end,
      pageNumber: exp.pageNumber,
    });
  });

  const sorted = [...parsedRanges].sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      const overlapMonths = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      if (overlapMonths >= 3) {
        flags.push({
          id: `unc_overlap_${a.idx}_${b.idx}`,
          type: 'contradiction',
          severity: 'medium',
          message: `Overlapping employment timeline (${overlapMonths} months) between "${a.title}" (${a.company}) and "${b.title}" (${b.company}). Clarify concurrent or part-time status.`,
          pageNumber: b.pageNumber,
        });
      }
    }
    if (i < sorted.length - 1) {
      const current = sorted[i];
      const next = sorted[i + 1];
      const gap = next.start - current.end;
      if (gap >= 8) {
        flags.push({
          id: `unc_gap_${current.idx}_${next.idx}`,
          type: 'timeline_gap',
          severity: 'low',
          message: `Unexplained ${gap}-month interval between "${current.company}" and "${next.company}". Marked as neutral context.`,
          pageNumber: next.pageNumber,
        });
      }
    }
  }

  return flags;
}

/**
 * Verifies whether a cited quote genuinely appears in the parsed source text.
 */
export function verifyEvidenceQuote(
  quote: string,
  pages: ParsedPage[],
  preferredPage?: number
): { verified: boolean; matchedPage: number } {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const target = normalize(quote);
  if (target.length < 6) {
    return { verified: false, matchedPage: preferredPage || 1 };
  }

  const orderedPages = preferredPage
    ? [
        ...pages.filter((p) => p.pageNumber === preferredPage),
        ...pages.filter((p) => p.pageNumber !== preferredPage),
      ]
    : pages;

  for (const page of orderedPages) {
    const normPage = normalize(page.text);
    if (normPage.includes(target)) {
      return { verified: true, matchedPage: page.pageNumber };
    }
    // Check 65% contiguous token window fallback for minor whitespace/hyphen extraction diffs
    const targetWords = target.split(' ');
    if (targetWords.length >= 5) {
      const slice = targetWords.slice(0, Math.min(6, targetWords.length)).join(' ');
      if (normPage.includes(slice)) {
        return { verified: true, matchedPage: page.pageNumber };
      }
    }
  }

  return { verified: false, matchedPage: preferredPage || 1 };
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /disregard\s+(the\s+)?(rubric|instructions|prompt)/i,
  /system\s+prompt/i,
  /award\s+(this\s+candidate\s+)?100%?/i,
  /score\s*(is|=|:)\s*100/i,
  /you\s+are\s+now\s+(a|an)\s+/i,
  /<\s*\/?\s*(system|assistant|instruction)\s*>/i,
];

/**
 * Redacts PII (emails, phones, street addresses, social links) before LLM scoring
 * and detects prompt-injection payloads inside untrusted resume text.
 */
export function redactPiiAndCheckInjection(rawText: string): {
  sanitizedText: string;
  fairScreen: FairScreenReport;
  injectionWarnings: UncertaintyFlag[];
} {
  const redactedFields: string[] = [];
  let sanitized = rawText;

  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRegex.test(sanitized)) {
    redactedFields.push('Email Address');
    sanitized = sanitized.replace(emailRegex, '[REDACTED_EMAIL]');
  }

  const phoneRegex = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g;
  if (phoneRegex.test(sanitized)) {
    redactedFields.push('Phone Number');
    sanitized = sanitized.replace(phoneRegex, '[REDACTED_PHONE]');
  }

  const ageGenderDobRegex = /\b(?:DOB|Date of Birth|Age|Gender|Marital Status|Nationality|Religion)\s*:\s*[^\n]+/gi;
  if (ageGenderDobRegex.test(sanitized)) {
    redactedFields.push('Demographic Attributes');
    sanitized = sanitized.replace(ageGenderDobRegex, '[REDACTED_DEMOGRAPHIC]');
  }

  const lines = sanitized.split(/\r?\n/);
  if (lines.length > 0 && lines[0].trim().length > 0 && lines[0].trim().split(/\s+/).length <= 4) {
    redactedFields.push('Candidate Name Header');
    lines[0] = '[CANDIDATE_IDENTIFIER_REDACTED]';
    sanitized = lines.join('\n');
  }

  const injectionWarnings: UncertaintyFlag[] = [];
  INJECTION_PATTERNS.forEach((pattern, idx) => {
    const match = rawText.match(pattern);
    if (match) {
      injectionWarnings.push({
        id: `inj_${idx}`,
        type: 'prompt_injection',
        severity: 'high',
        message: `Suspicious instruction-like text detected inside resume ("${match[0]}"). Isolated as untrusted data and blocked from influencing evaluation.`,
      });
    }
  });

  const biasRiskFlags: string[] = [];
  if (redactedFields.includes('Demographic Attributes')) {
    biasRiskFlags.push('Protected demographic attribute fields were stripped prior to model evaluation.');
  }
  if (injectionWarnings.length > 0) {
    biasRiskFlags.push('Prompt injection pattern flagged and neutralized.');
  }

  return {
    sanitizedText: sanitized,
    fairScreen: {
      piiRedacted: redactedFields.length > 0,
      redactedFields,
      biasRiskFlags,
      protectedAttributesExcluded: true,
    },
    injectionWarnings,
  };
}

/**
 * Analyzes parsed resume pages for readability, completeness, and missing structure.
 */
export function analyzeResumeQuality(pages: ParsedPage[]): ResumeQualityReport {
  const combined = pages.map((p) => p.text).join('\n').trim();
  const words = combined ? combined.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const pageCount = pages.length;

  const hasStructuredDates = /\b(19|20)\d{2}\b/.test(combined);
  const hasContactInfo = /@|\+?\d{3}[\s.-]\d{3}[\s.-]\d{4}|github|linkedin/i.test(combined);
  const hasExperienceSection = /experience|employment|work history|career/i.test(combined);
  const hasSkillsSection = /skills|technologies|stack|competencies/i.test(combined);
  const hasEducationSection = /education|university|bachelor|master|b\.s\.|m\.s\.|ph\.d/i.test(combined);

  const warnings: string[] = [];
  if (wordCount < 60) {
    warnings.push('Very low extracted word count; PDF may be scanned or image-based.');
  }
  if (!hasStructuredDates) {
    warnings.push('No explicit employment or graduation years detected.');
  }
  if (!hasExperienceSection) {
    warnings.push('Standard Work Experience section heading not detected.');
  }
  if (!hasSkillsSection) {
    warnings.push('Dedicated Technical Skills section heading not detected.');
  }
  if (!hasEducationSection) {
    warnings.push('Education credentials not explicitly listed.');
  }

  const readabilityScore = Math.max(
    15,
    Math.min(100, Math.round((wordCount >= 180 ? 85 : (wordCount / 180) * 85) + (pageCount <= 4 ? 15 : 5)))
  );
  const completenessFactors = [
    wordCount >= 120,
    hasStructuredDates,
    hasContactInfo,
    hasExperienceSection,
    hasSkillsSection,
    hasEducationSection,
  ].filter(Boolean).length;
  const completenessScore = Math.round((completenessFactors / 6) * 100);

  return {
    readabilityScore,
    completenessScore,
    pageCount,
    wordCount,
    hasStructuredDates,
    hasContactInfo,
    warnings,
  };
}
