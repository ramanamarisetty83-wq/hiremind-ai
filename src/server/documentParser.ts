import crypto from 'crypto';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { analyzeResumeQuality, redactPiiAndCheckInjection } from '../engine/scoring.ts';
import {
  FairScreenReport,
  ParsedPage,
  ResumeQualityReport,
  UncertaintyFlag,
} from '../types/hiremind.ts';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md']);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ParsedDocumentOutput {
  fileName: string;
  mimeType: string;
  fileSize: number;
  fingerprint: string;
  pages: ParsedPage[];
  sanitizedText: string;
  qualityReport: ResumeQualityReport;
  fairScreen: FairScreenReport;
  injectionWarnings: UncertaintyFlag[];
}

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function splitTextIntoLogicalPages(raw: string, charsPerPage = 2600): ParsedPage[] {
  const explicitPages = raw
    .split(/\f/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (explicitPages.length > 1) {
    return explicitPages.map((text, idx) => ({ pageNumber: idx + 1, text }));
  }

  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [{ pageNumber: 1, text: '' }];
  }
  if (normalized.length <= charsPerPage) {
    return [{ pageNumber: 1, text: normalized }];
  }

  const pages: ParsedPage[] = [];
  const paragraphs = normalized.split(/\n{2,}/);
  let buffer = '';
  let pageNumber = 1;

  for (const para of paragraphs) {
    if (buffer.length + para.length > charsPerPage && buffer.trim().length > 0) {
      pages.push({ pageNumber, text: buffer.trim() });
      pageNumber += 1;
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim().length > 0) {
    pages.push({ pageNumber, text: buffer.trim() });
  }
  return pages.length > 0 ? pages : [{ pageNumber: 1, text: normalized }];
}

export async function parseUploadedDocument(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): Promise<ParsedDocumentOutput> {
  const ext = getExtension(file.originalname);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file type "${ext || file.mimetype}". Allowed formats: PDF, DOCX, TXT, MD.`);
  }
  if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File "${file.originalname}" must be between 1 byte and 10 MB.`);
  }

  let rawPages: ParsedPage[] = [];

  try {
    if (ext === '.pdf') {
      const result = await extractText(new Uint8Array(file.buffer), { mergePages: false });
      const textPages = Array.isArray(result.text) ? result.text : [String(result.text ?? '')];
      rawPages = textPages.map((txt, index) => ({
        pageNumber: index + 1,
        text: String(txt || '').trim(),
      }));
      if (rawPages.length === 0) {
        rawPages = [{ pageNumber: 1, text: '' }];
      }
    } else if (ext === '.docx') {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      rawPages = splitTextIntoLogicalPages(result.value || '');
    } else {
      const text = file.buffer.toString('utf8');
      rawPages = splitTextIntoLogicalPages(text);
    }
  } catch (err) {
    throw new Error(
      `Failed to parse "${file.originalname}": ${err instanceof Error ? err.message : 'Corrupt or unreadable document'}`
    );
  }

  const combinedRaw = rawPages.map((p) => p.text).join('\n\n').trim();
  const fingerprintSource = combinedRaw.length > 0 ? combinedRaw.toLowerCase().replace(/\s+/g, ' ') : file.buffer.toString('hex');
  const fingerprint = crypto.createHash('sha256').update(fingerprintSource).digest('hex');

  const sanitizedPages: ParsedPage[] = [];
  const allRedactedFields = new Set<string>();
  const allBiasFlags = new Set<string>();
  const allInjectionWarnings: UncertaintyFlag[] = [];

  for (const page of rawPages) {
    const check = redactPiiAndCheckInjection(page.text);
    sanitizedPages.push({ pageNumber: page.pageNumber, text: check.sanitizedText });
    check.fairScreen.redactedFields.forEach((f) => allRedactedFields.add(f));
    check.fairScreen.biasRiskFlags.forEach((f) => allBiasFlags.add(f));
    check.injectionWarnings.forEach((w) =>
      allInjectionWarnings.push({ ...w, pageNumber: page.pageNumber })
    );
  }

  const sanitizedText = sanitizedPages
    .map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text}`)
    .join('\n\n');

  const qualityReport = analyzeResumeQuality(sanitizedPages);

  return {
    fileName: file.originalname,
    mimeType: file.mimetype,
    fileSize: file.size,
    fingerprint,
    pages: sanitizedPages,
    sanitizedText,
    qualityReport,
    fairScreen: {
      piiRedacted: allRedactedFields.size > 0,
      redactedFields: Array.from(allRedactedFields),
      biasRiskFlags: Array.from(allBiasFlags),
      protectedAttributesExcluded: true,
    },
    injectionWarnings: allInjectionWarnings,
  };
}
