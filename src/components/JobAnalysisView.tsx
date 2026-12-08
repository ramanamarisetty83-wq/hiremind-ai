import React, { useState } from 'react';
import { FileUp, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { JobRequisition } from '../types/hiremind';
import { MotionCard } from './motion/MotionPrimitives';

interface JobAnalysisViewProps {
  activeJob: JobRequisition;
  onJobSaved: (job: JobRequisition) => Promise<void>;
}

export const JobAnalysisView: React.FC<JobAnalysisViewProps> = ({ activeJob, onJobSaved }) => {
  const [mode, setMode] = useState<'edit' | 'create'>('edit');
  const [title, setTitle] = useState(activeJob.title);
  const [department, setDepartment] = useState(activeJob.department);
  const [rawDescription, setRawDescription] = useState(activeJob.rawDescription);
  const [requiredSkills, setRequiredSkills] = useState<string[]>(activeJob.requiredSkills);
  const [preferredSkills, setPreferredSkills] = useState<string[]>(activeJob.preferredSkills);
  const [minYearsExperience, setMinYearsExperience] = useState(activeJob.minYearsExperience);
  const [educationRequirement, setEducationRequirement] = useState(activeJob.educationRequirement);
  const [responsibilities, setResponsibilities] = useState<string[]>(activeJob.responsibilities);

  const [newReqSkill, setNewReqSkill] = useState('');
  const [newPrefSkill, setNewPrefSkill] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const switchMode = (nextMode: 'edit' | 'create') => {
    setMode(nextMode);
    setFeedback(null);
    if (nextMode === 'edit') {
      setTitle(activeJob.title);
      setDepartment(activeJob.department);
      setRawDescription(activeJob.rawDescription);
      setRequiredSkills(activeJob.requiredSkills);
      setPreferredSkills(activeJob.preferredSkills);
      setMinYearsExperience(activeJob.minYearsExperience);
      setEducationRequirement(activeJob.educationRequirement);
      setResponsibilities(activeJob.responsibilities);
    } else {
      setTitle('');
      setDepartment('Engineering');
      setRawDescription('');
      setRequiredSkills([]);
      setPreferredSkills([]);
      setMinYearsExperience(3);
      setEducationRequirement("Bachelor's degree in Computer Science or related field");
      setResponsibilities([]);
    }
  };

  const handleAnalyzeText = async () => {
    if (rawDescription.trim().length < 30) {
      setFeedback({ type: 'error', text: 'Enter at least 30 characters in the job description.' });
      return;
    }
    setAnalyzing(true);
    setFeedback(null);
    try {
      const extracted = await api.analyzeJobDescription({ rawDescription });
      setTitle(extracted.title);
      setDepartment(extracted.department);
      setRequiredSkills(extracted.requiredSkills);
      setPreferredSkills(extracted.preferredSkills);
      setMinYearsExperience(extracted.minYearsExperience);
      setEducationRequirement(extracted.educationRequirement);
      setResponsibilities(extracted.responsibilities);
      setFeedback({
        type: 'success',
        text: `Extracted ${extracted.requiredSkills.length} required skills and ${extracted.preferredSkills.length} preferred skills. Review and edit below before saving.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to analyze job description.',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleUploadJdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzing(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const extracted = await api.analyzeJobDescription(fd);
      setRawDescription(extracted.rawDescription);
      setTitle(extracted.title);
      setDepartment(extracted.department);
      setRequiredSkills(extracted.requiredSkills);
      setPreferredSkills(extracted.preferredSkills);
      setMinYearsExperience(extracted.minYearsExperience);
      setEducationRequirement(extracted.educationRequirement);
      setResponsibilities(extracted.responsibilities);
      setFeedback({
        type: 'success',
        text: `Parsed "${file.name}" and extracted structured requirements.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to parse job description file.',
      });
    } finally {
      setAnalyzing(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !rawDescription.trim()) {
      setFeedback({ type: 'error', text: 'Job title and description are required.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved =
        mode === 'create'
          ? await api.createJob({
              title,
              department,
              rawDescription,
              requiredSkills,
              preferredSkills,
              minYearsExperience,
              educationRequirement,
              responsibilities,
            })
          : await api.updateJob(activeJob.id, {
              title,
              department,
              rawDescription,
              requiredSkills,
              preferredSkills,
              minYearsExperience,
              educationRequirement,
              responsibilities,
            });
      await onJobSaved(saved);
      setMode('edit');
      setFeedback({
        type: 'success',
        text: mode === 'create' ? `Created requisition "${saved.title}".` : `Updated "${saved.title}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save job requisition.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-lg bg-[#0B1528] border border-slate-800 p-1">
          <button
            type="button"
            onClick={() => switchMode('edit')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'edit'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Edit Active Requisition
          </button>
          <button
            type="button"
            onClick={() => switchMode('create')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'create'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Create New Job Analysis
          </button>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-700 bg-[#0B1528] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40 transition-colors">
          <FileUp className="h-3.5 w-3.5 text-cyan-400" />
          <span>Upload JD (PDF / DOCX / TXT)</span>
          <input
            type="file"
            accept=".pdf,.docx,.txt,.md"
            onChange={handleUploadJdFile}
            className="sr-only"
          />
        </label>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-4 py-3 text-xs ${
            feedback.type === 'error'
              ? 'border-red-500/40 bg-red-950/50 text-red-200'
              : 'border-cyan-500/40 bg-cyan-950/40 text-cyan-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MotionCard delay={0.06} hoverLift={false} className="glass-surface rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              Job Description Input
            </h2>
            <button
              type="button"
              onClick={handleAnalyzeText}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{analyzing ? 'Extracting...' : 'Extract Requirements'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="jd-title" className="block text-xs font-medium text-slate-300 mb-1">
                Role Title
              </label>
              <input
                id="jd-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Senior Backend Engineer"
                required
                className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="jd-dept" className="block text-xs font-medium text-slate-300 mb-1">
                Department
              </label>
              <input
                id="jd-dept"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Platform Engineering"
                className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="jd-raw" className="block text-xs font-medium text-slate-300 mb-1">
              Full Job Description Text
            </label>
            <textarea
              id="jd-raw"
              rows={13}
              value={rawDescription}
              onChange={(e) => setRawDescription(e.target.value)}
              placeholder="Paste the complete job description or upload a PDF/DOCX file above..."
              required
              className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 text-sm text-slate-200 leading-relaxed focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </MotionCard>

        <MotionCard delay={0.12} hoverLift={false} className="glass-surface rounded-lg p-5 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Extracted Requirements Review
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Recruiters review and edit structured criteria before candidate evaluation runs.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="jd-min-exp" className="block text-xs font-medium text-slate-300 mb-1">
                Minimum Experience (Years)
              </label>
              <input
                id="jd-min-exp"
                type="number"
                min={0}
                max={30}
                value={minYearsExperience}
                onChange={(e) => setMinYearsExperience(Number(e.target.value))}
                className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 font-mono text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="jd-edu" className="block text-xs font-medium text-slate-300 mb-1">
                Education Requirement
              </label>
              <input
                id="jd-edu"
                type="text"
                value={educationRequirement}
                onChange={(e) => setEducationRequirement(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-300 mb-2">
              Required Technical Skills ({requiredSkills.length})
            </p>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                aria-label="Add required skill"
                value={newReqSkill}
                onChange={(e) => setNewReqSkill(e.target.value)}
                placeholder="Add required skill..."
                className="flex-1 rounded-md border border-slate-700 bg-[#091224] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (newReqSkill.trim()) {
                    setRequiredSkills([...requiredSkills, newReqSkill.trim()]);
                    setNewReqSkill('');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="divide-y divide-slate-800 border border-slate-800 bg-[#091224] rounded-md max-h-40 overflow-y-auto">
              {requiredSkills.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">No required skills added yet.</p>
              ) : (
                requiredSkills.map((skill, idx) => (
                  <div key={`${skill}-${idx}`} className="flex items-center justify-between px-3 py-1.5 text-xs">
                    <span className="text-slate-200">{skill}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${skill}`}
                      onClick={() => setRequiredSkills(requiredSkills.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-300 mb-2">
              Preferred Skills ({preferredSkills.length})
            </p>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                aria-label="Add preferred skill"
                value={newPrefSkill}
                onChange={(e) => setNewPrefSkill(e.target.value)}
                placeholder="Add preferred skill..."
                className="flex-1 rounded-md border border-slate-700 bg-[#091224] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (newPrefSkill.trim()) {
                    setPreferredSkills([...preferredSkills, newPrefSkill.trim()]);
                    setNewPrefSkill('');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="divide-y divide-slate-800 border border-slate-800 bg-[#091224] rounded-md max-h-32 overflow-y-auto">
              {preferredSkills.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">No preferred skills added yet.</p>
              ) : (
                preferredSkills.map((skill, idx) => (
                  <div key={`${skill}-${idx}`} className="flex items-center justify-between px-3 py-1.5 text-xs">
                    <span className="text-slate-200">{skill}</span>
                    <button
                      type="button"
                      aria-label={`Remove preferred ${skill}`}
                      onClick={() => setPreferredSkills(preferredSkills.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors"
            >
              {saving
                ? 'Saving...'
                : mode === 'create'
                ? 'Create Job Requisition'
                : 'Save Requirement Changes'}
            </button>
          </div>
        </MotionCard>
      </form>
    </div>
  );
};
