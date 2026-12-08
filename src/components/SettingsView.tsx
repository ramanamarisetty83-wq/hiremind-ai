import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../lib/api';
import { MotionCard } from './motion/MotionPrimitives';

interface SettingsViewProps {
  settings: {
    concurrencyLimit: number;
    retentionDays: number;
    fairScreenEnabled: boolean;
    modelName: string;
    embeddingModelName: string;
  };
  onSettingsUpdated: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSettingsUpdated }) => {
  const [concurrencyLimit, setConcurrencyLimit] = useState(settings.concurrencyLimit);
  const [retentionDays, setRetentionDays] = useState(settings.retentionDays);
  const [fairScreenEnabled, setFairScreenEnabled] = useState(settings.fairScreenEnabled);
  const [modelName, setModelName] = useState(settings.modelName);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await api.updateSettings({
        concurrencyLimit,
        retentionDays,
        fairScreenEnabled,
        modelName,
      });
      await onSettingsUpdated();
      setStatusMsg('Workspace settings updated and logged in the audit trail.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <MotionCard delay={0.04} hoverLift={false}>
        <form
          onSubmit={handleSubmit}
          className="glass-surface rounded-lg p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Processing, Model & Retention Policy
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Configure worker concurrency, FairScreen privacy enforcement, and active AI model selection.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="model-select" className="block text-xs font-medium text-slate-300 mb-1">
                Primary Reasoning Model
              </label>
              <select
                id="model-select"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Balanced Fast Reasoning)</option>
                <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (High-Throughput Screening)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="concurrency-input" className="block text-xs font-medium text-slate-300 mb-1">
                  Batch Concurrency Limit (1–6)
                </label>
                <input
                  id="concurrency-input"
                  type="number"
                  min={1}
                  max={6}
                  value={concurrencyLimit}
                  onChange={(e) => setConcurrencyLimit(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="retention-input" className="block text-xs font-medium text-slate-300 mb-1">
                  Document Retention Window (Days)
                </label>
                <input
                  id="retention-input"
                  type="number"
                  min={7}
                  max={365}
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-700 bg-[#091224] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <input
                id="fairscreen-toggle"
                type="checkbox"
                checked={fairScreenEnabled}
                onChange={(e) => setFairScreenEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 accent-cyan-400"
              />
              <label htmlFor="fairscreen-toggle" className="text-xs font-medium text-slate-300">
                Enforce FairScreen PII redaction and untrusted-resume prompt isolation
              </label>
            </div>
          </div>

          {statusMsg && (
            <div role="status" className="rounded border border-cyan-500/40 bg-cyan-950/40 px-3 py-2 text-xs text-cyan-200">
              {statusMsg}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Platform Settings'}</span>
            </button>
          </div>
        </form>
      </MotionCard>
    </div>
  );
};
