import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AuditLogRecord,
  CandidateEvaluation,
  JobRequisition,
  RecruiterNote,
} from '../types/hiremind';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export async function ensureUserProfileInFirestore(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<void> {
  if (!auth.currentUser) return;
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: user.email || 'recruiter@hiremind.local',
        displayName: (user.displayName || 'Recruiter').slice(0, 120),
        role: 'recruiter',
        organizationName: 'HireMind Enterprise Workspace',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (user.displayName || 'Recruiter').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncJobToFirestore(job: JobRequisition): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeJobId = sanitizeId(job.id);
  const path = `jobs/${safeJobId}`;
  try {
    const ref = doc(db, 'jobs', safeJobId);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeJobId,
        ownerId: uid,
        title: job.title.slice(0, 200),
        department: job.department.slice(0, 120),
        rawDescription: job.rawDescription.slice(0, 20000),
        requiredSkills: job.requiredSkills.slice(0, 50),
        preferredSkills: job.preferredSkills.slice(0, 50),
        minYearsExperience: job.minYearsExperience,
        educationRequirement: job.educationRequirement.slice(0, 200),
        weights: job.weights,
        status: job.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (existing.data()?.status !== 'completed') {
      await updateDoc(ref, {
        title: job.title.slice(0, 200),
        department: job.department.slice(0, 120),
        rawDescription: job.rawDescription.slice(0, 20000),
        requiredSkills: job.requiredSkills.slice(0, 50),
        preferredSkills: job.preferredSkills.slice(0, 50),
        minYearsExperience: job.minYearsExperience,
        educationRequirement: job.educationRequirement.slice(0, 200),
        weights: job.weights,
        status: job.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncEvaluationToFirestore(candidate: CandidateEvaluation): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeId = sanitizeId(candidate.id);
  const safeJobId = sanitizeId(candidate.jobId);
  const path = `evaluations/${safeId}`;
  try {
    const ref = doc(db, 'evaluations', safeId);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        jobId: safeJobId,
        candidateCode: candidate.candidateCode.slice(0, 64),
        fingerprint: candidate.fingerprint.slice(0, 128),
        matchScore: candidate.matchScore,
        evidenceCoverage: candidate.evidenceCoverage,
        extractionConfidence: candidate.extractionConfidence,
        status: candidate.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        matchScore: candidate.matchScore,
        evidenceCoverage: candidate.evidenceCoverage,
        extractionConfidence: candidate.extractionConfidence,
        status: candidate.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncNoteToFirestore(
  evaluationId: string,
  note: RecruiterNote
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeNoteId = sanitizeId(note.id);
  const safeEvalId = sanitizeId(evaluationId);
  const path = `notes/${safeNoteId}`;
  try {
    await setDoc(doc(db, 'notes', safeNoteId), {
      id: safeNoteId,
      ownerId: uid,
      evaluationId: safeEvalId,
      authorName: note.authorName.slice(0, 120),
      content: note.content.slice(0, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncAuditLogToFirestore(log: AuditLogRecord): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeId = sanitizeId(log.id);
  const safeJobId = sanitizeId(log.jobId);
  const path = `auditLogs/${safeId}`;
  try {
    await setDoc(doc(db, 'auditLogs', safeId), {
      id: safeId,
      ownerId: uid,
      jobId: safeJobId,
      action: log.action.slice(0, 120),
      summary: log.details.slice(0, 1000),
      modelVersion: log.modelVersion.slice(0, 80),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
