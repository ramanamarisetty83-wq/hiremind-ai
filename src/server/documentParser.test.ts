import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUploadedDocument } from './documentParser';

test('parseUploadedDocument extracts TXT resume, computes SHA-256 fingerprint, and detects duplicates', async () => {
  const sampleText = `Alex Mercer
alex@example.org | 555-234-5678

EXPERIENCE
Senior Python Engineer (2021-01 - 2025-05)
Built FastAPI services and PostgreSQL indexes.

SKILLS
Python, FastAPI, PostgreSQL, Docker

EDUCATION
B.S. Computer Science`;

  const buf = Buffer.from(sampleText, 'utf8');
  const parsed1 = await parseUploadedDocument({
    originalname: 'resume_v1.txt',
    mimetype: 'text/plain',
    size: buf.length,
    buffer: buf,
  });
  const parsed2 = await parseUploadedDocument({
    originalname: 'resume_v2.txt',
    mimetype: 'text/plain',
    size: buf.length,
    buffer: buf,
  });

  assert.equal(parsed1.fingerprint, parsed2.fingerprint);
  assert.equal(parsed1.pages.length, 1);
  assert.equal(parsed1.fairScreen.piiRedacted, true);
  assert.ok(!parsed1.sanitizedText.includes('alex@example.org'));
});

test('parseUploadedDocument rejects unsupported file formats and empty files', async () => {
  await assert.rejects(
    () =>
      parseUploadedDocument({
        originalname: 'malware.exe',
        mimetype: 'application/octet-stream',
        size: 120,
        buffer: Buffer.from('binary'),
      }),
    /Unsupported file type/
  );

  await assert.rejects(
    () =>
      parseUploadedDocument({
        originalname: 'empty.pdf',
        mimetype: 'application/pdf',
        size: 0,
        buffer: Buffer.alloc(0),
      }),
    /must be between/
  );
});
