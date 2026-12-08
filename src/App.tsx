import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { AuthGateView } from './components/AuthGateView';
import { CandidateDetailView } from './components/CandidateDetailView';
import { CandidateResultsView } from './components/CandidateResultsView';
import { ComparisonView } from './components/ComparisonView';
import { CopilotView } from './components/CopilotView';
import { DashboardView } from './components/DashboardView';
import { FairnessAuditView } from './components/FairnessAuditView';
import { JobAnalysisView } from './components/JobAnalysisView';
import { LayoutShell, NavSection } from './components/LayoutShell';
import { ReportsExportView } from './components/ReportsExportView';
import { ResumeUploadView } from './components/ResumeUploadView';
import { SettingsView } from './components/SettingsView';
import { api, WorkspacePayload } from './lib/api';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  ensureUserProfileInFirestore,
  syncEvaluationToFirestore,
  syncJobToFirestore,
  syncNoteToFirestore,
} from './lib/firestoreSync';
import {
  CandidateEvaluation,
  JobRequisition,
  RecruiterNote,
  ScoringWeights,
  WorkspaceUser,
} from './types/hiremind';

export default function App() {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [enteredWorkspace, setEnteredWorkspace] = useState<boolean>(autostart);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<WorkspaceUser>({
    uid: 'sandbox_recruiter',
    email: 'sandbox@hiremind.local',
    displayName: 'Evaluation Recruiter',
    role: 'recruiter',
    organizationName: 'HireMind Sandbox',
    isDemoMode: true,
  });

  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (jobId?: string) => {
    try {
      setLoadError(null);
      const data = await api.getWorkspace(jobId);
      setWorkspace(data);
      setSelectedCandidateId((prev) => {
        if (prev && data.candidates.some((c) => c.id === prev)) return prev;
        return data.candidates[0]?.id || null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email || 'recruiter@hiremind.local',
          displayName: fbUser.displayName || 'Recruiter',
          role: 'recruiter',
          organizationName: 'HireMind Enterprise Workspace',
          isDemoMode: false,
        });
        setEnteredWorkspace(true);
        void ensureUserProfileInFirestore({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
        }).catch(() => {});
      }
    });
    void loadWorkspace();
    return unsub;
  }, [loadWorkspace]);

  const handleSignInGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setEnteredWorkspace(true);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in cancelled or unavailable.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUser({
      uid: 'sandbox_recruiter',
      email: 'sandbox@hiremind.local',
      displayName: 'Evaluation Recruiter',
      role: 'recruiter',
      organizationName: 'HireMind Sandbox',
      isDemoMode: true,
    });
    setEnteredWorkspace(false);
  };

  if (!enteredWorkspace) {
    return (
      <AuthGateView
        onSignInGoogle={handleSignInGoogle}
        onEnterSandbox={() => setEnteredWorkspace(true)}
        authError={authError}
      />
    );
  }

  if (loading || !workspace) {
    return (
      <div className="min-h-screen bg-[#060D1A] flex items-center justify-center p-6">
        {loadError ? (
          <div className="glass-surface rounded-lg p-6 max-w-md text-center space-y-3">
            <p className="text-sm font-medium text-red-400">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-300">Loading HireMind recruitment intelligence workspace…</p>
        )}
      </div>
    );
  }

  const activeCandidate =
    workspace.candidates.find((c) => c.id === selectedCandidateId) ||
    workspace.candidates[0] ||
    null;

  const handleSelectCandidate = (candidateId: string) => {
    setSelectedCandidateId(candidateId);
    setActiveSection('detail');
  };

  const handleInspectByCode = (candidateCode: string) => {
    const match = workspace.candidates.find(
      (c) => c.candidateCode.toLowerCase() === candidateCode.toLowerCase()
    );
    if (match) {
      setSelectedCandidateId(match.id);
      setActiveSection('detail');
    }
  };

  const handleJobSaved = async (savedJob: JobRequisition) => {
    if (!user.isDemoMode) {
      void syncJobToFirestore(savedJob).catch(() => {});
    }
    await loadWorkspace(savedJob.id);
  };

  const handleWeightsApplied = async (
    updatedJob: JobRequisition,
    updatedCandidates: CandidateEvaluation[]
  ) => {
    if (!user.isDemoMode) {
      void syncJobToFirestore(updatedJob).catch(() => {});
      updatedCandidates.forEach((c) => void syncEvaluationToFirestore(c).catch(() => {}));
    }
    await loadWorkspace(updatedJob.id);
  };

  const handleApplyProposedWeights = async (weights: ScoringWeights) => {
    const res = await api.applyWeightOverride(workspace.activeJob.id, weights, user.displayName);
    await handleWeightsApplied(res.job, res.candidates);
  };

  const handleNoteAdded = async (candidateId: string, note: RecruiterNote) => {
    if (!user.isDemoMode) {
      void syncNoteToFirestore(candidateId, note).catch(() => {});
    }
    await loadWorkspace(workspace.activeJob.id);
  };

  return (
    <LayoutShell
      activeSection={activeSection}
      onNavigate={setActiveSection}
      jobs={workspace.jobs}
      activeJob={workspace.activeJob}
      onSelectJob={(jobId) => void loadWorkspace(jobId)}
      user={user}
      onSignInGoogle={() => void handleSignInGoogle()}
      onSignOut={() => void handleSignOut()}
    >
      <div>
            {activeSection === 'dashboard' && (
              <DashboardView
                jobs={workspace.jobs}
                activeJob={workspace.activeJob}
                resumes={workspace.resumes}
                candidates={workspace.candidates}
                auditLogs={workspace.auditLogs}
                metrics={workspace.metrics}
                onNavigate={setActiveSection}
                onSelectCandidate={handleSelectCandidate}
              />
            )}

            {activeSection === 'jobs' && (
              <JobAnalysisView activeJob={workspace.activeJob} onJobSaved={handleJobSaved} />
            )}

            {activeSection === 'uploads' && (
              <ResumeUploadView
                activeJob={workspace.activeJob}
                resumes={workspace.resumes}
                candidates={workspace.candidates}
                onRefreshWorkspace={() => loadWorkspace(workspace.activeJob.id)}
                onViewResults={() => setActiveSection('candidates')}
              />
            )}

            {activeSection === 'candidates' && (
              <CandidateResultsView
                activeJob={workspace.activeJob}
                candidates={workspace.candidates}
                onSelectCandidate={handleSelectCandidate}
                onWeightsApplied={handleWeightsApplied}
              />
            )}

            {activeSection === 'detail' && (
              <CandidateDetailView
                activeJob={workspace.activeJob}
                candidate={activeCandidate}
                allCandidates={workspace.candidates}
                onSelectCandidate={(id) => setSelectedCandidateId(id)}
                onBackToResults={() => setActiveSection('candidates')}
                onNoteAdded={handleNoteAdded}
              />
            )}

            {activeSection === 'compare' && (
              <ComparisonView
                activeJob={workspace.activeJob}
                candidates={workspace.candidates}
                onSelectCandidate={handleSelectCandidate}
              />
            )}

            {activeSection === 'copilot' && (
              <CopilotView
                activeJob={workspace.activeJob}
                candidates={workspace.candidates}
                onInspectCandidateByCode={handleInspectByCode}
                onApplyProposedWeights={handleApplyProposedWeights}
              />
            )}

            {activeSection === 'fairness' && (
              <FairnessAuditView
                candidates={workspace.candidates}
                auditLogs={workspace.auditLogs}
              />
            )}

            {activeSection === 'reports' && (
              <ReportsExportView
                activeJob={workspace.activeJob}
                candidates={workspace.candidates}
              />
            )}

            {activeSection === 'settings' && (
              <SettingsView
                settings={workspace.settings}
                onSettingsUpdated={() => loadWorkspace(workspace.activeJob.id)}
              />
            )}
      </div>
    </LayoutShell>
  );
}
