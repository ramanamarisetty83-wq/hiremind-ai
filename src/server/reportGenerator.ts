import { jsPDF } from 'jspdf';
import {
  AuditLogRecord,
  CandidateEvaluation,
  JobRequisition,
} from '../types/hiremind.ts';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvReport(
  job: JobRequisition,
  candidates: CandidateEvaluation[]
): string {
  const headers = [
    'Candidate ID',
    'Match Score (%)',
    'Evidence Coverage (%)',
    'Extraction Confidence (%)',
    'Status',
    'Required Tech Skills',
    'Work Experience',
    'Responsibilities',
    'Education',
    'Projects',
    'Preferred Skills',
    'Matched Skills',
    'Missing Skills',
    'Uncertainty Flags',
    'Document Fingerprint',
    'Evaluated At',
  ];

  const sorted = [...candidates].sort((a, b) => b.matchScore - a.matchScore);
  const rows = sorted.map((c) => {
    const matched = c.skillMatches
      .filter((s) => s.status !== 'missing')
      .map((s) => `${s.skillName} [${s.status}]`)
      .join('; ');
    const missing = c.skillMatches
      .filter((s) => s.status === 'missing')
      .map((s) => s.skillName)
      .join('; ');
    const flags = c.uncertainties.map((u) => `[${u.type}] ${u.message}`).join(' | ');

    return [
      c.candidateCode,
      c.matchScore.toFixed(1),
      c.evidenceCoverage,
      c.extractionConfidence,
      c.status,
      c.criterionScores.requiredTechnicalSkills,
      c.criterionScores.relevantWorkExperience,
      c.criterionScores.responsibilitiesAlignment,
      c.criterionScores.educationAndQualifications,
      c.criterionScores.projectsAndAchievements,
      c.criterionScores.preferredSkills,
      matched,
      missing,
      flags,
      c.fingerprint.slice(0, 16),
      c.evaluatedAt,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const metaComment = `# HireMind AI Evaluation Report - ${job.title} (${job.department})`;
  return [metaComment, headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function generatePdfReport(
  job: JobRequisition,
  candidates: CandidateEvaluation[],
  auditLogs: AuditLogRecord[]
): Buffer {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  const addLine = (text: string, size = 10, bold = false, color: [number, number, number] = [15, 23, 42]) => {
    if (y > 730) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const wrapped = doc.splitTextToSize(text, pageWidth - 88);
    doc.text(wrapped, 44, y);
    y += wrapped.length * (size * 1.35) + 4;
  };

  addLine('HireMind AI — Evidence-Driven Candidate Evaluation Report', 16, true, [11, 21, 40]);
  addLine(`Requisition: ${job.title} · ${job.department}`, 11, true, [8, 145, 178]);
  addLine(
    `Generated: ${new Date().toISOString()} · Decision-Support Only (FairScreen PII Redaction Active)`,
    9,
    false,
    [100, 116, 139]
  );
  y += 6;

  addLine(
    `Active Weights: Tech ${job.weights.requiredTechnicalSkills}% | Exp ${job.weights.relevantWorkExperience}% | Resp ${job.weights.responsibilitiesAlignment}% | Edu ${job.weights.educationAndQualifications}% | Proj ${job.weights.projectsAndAchievements}% | Pref ${job.weights.preferredSkills}%`,
    9,
    false,
    [51, 65, 85]
  );
  y += 10;

  const sorted = [...candidates].sort((a, b) => b.matchScore - a.matchScore);
  sorted.forEach((c, index) => {
    addLine(
      `#${index + 1}  ${c.candidateCode} — Match: ${c.matchScore.toFixed(1)}% | Evidence Coverage: ${c.evidenceCoverage}% | Confidence: ${c.extractionConfidence}%`,
      11,
      true,
      [15, 23, 42]
    );
    addLine(`Summary: ${c.summary}`, 9.5, false, [51, 65, 85]);

    const missing = c.skillMatches.filter((s) => s.status === 'missing').map((s) => s.skillName);
    if (missing.length > 0) {
      addLine(`Missing Evidence: ${missing.join(', ')}`, 9, false, [185, 28, 28]);
    }
    if (c.uncertainties.length > 0) {
      addLine(
        `Uncertainty Indicators: ${c.uncertainties.map((u) => u.message).join(' | ')}`,
        9,
        false,
        [180, 83, 9]
      );
    }
    const topEv = c.evidenceRecords.slice(0, 2);
    topEv.forEach((ev) => {
      addLine(
        `  [Page ${ev.pageNumber}] "${ev.sourceQuote}"`,
        8.5,
        false,
        [71, 85, 105]
      );
    });
    y += 8;
  });

  if (auditLogs.length > 0) {
    y += 6;
    addLine('Recent Audit Trail', 12, true, [11, 21, 40]);
    auditLogs.slice(0, 6).forEach((log) => {
      addLine(
        `${log.createdAt.slice(0, 19)} · ${log.action} (${log.actor}): ${log.details}`,
        8.5,
        false,
        [71, 85, 105]
      );
    });
  }

  return Buffer.from(doc.output('arraybuffer'));
}
