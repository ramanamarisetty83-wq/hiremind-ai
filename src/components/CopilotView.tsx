import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Send, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import {
  CandidateEvaluation,
  CopilotMessage,
  JobRequisition,
  ScoringWeights,
} from '../types/hiremind';
import { MotionCard } from './motion/MotionPrimitives';

type CopilotAgentState = 'idle' | 'thinking' | 'responding' | 'error';

interface CopilotViewProps {
  activeJob: JobRequisition;
  candidates: CandidateEvaluation[];
  onInspectCandidateByCode: (candidateCode: string) => void;
  onApplyProposedWeights: (weights: ScoringWeights) => Promise<void>;
}

const SUGGESTED_QUESTIONS = [
  'Which candidates demonstrate PostgreSQL and async queue experience?',
  'Compare the top three candidates using verified evidence.',
  'Which required skills have insufficient or missing evidence?',
  'What happens to the ranking if Preferred Skills weight changes to 25%?',
];

export const CopilotView: React.FC<CopilotViewProps> = ({
  activeJob,
  candidates,
  onInspectCandidateByCode,
  onApplyProposedWeights,
}) => {
  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Ready to investigate ${candidates.length} evaluated candidates for "${activeJob.title}". Every answer is strictly grounded in extracted resume evidence and never mutates official scores without your explicit confirmation.`,
      createdAt: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedMsgId, setAppliedMsgId] = useState<string | null>(null);
  const [respondingFlash, setRespondingFlash] = useState(false);

  useEffect(() => {
    if (!respondingFlash) return;
    const t = setTimeout(() => setRespondingFlash(false), 1800);
    return () => clearTimeout(t);
  }, [respondingFlash]);

  const agentState: CopilotAgentState = error
    ? 'error'
    : loading
    ? 'thinking'
    : respondingFlash
    ? 'responding'
    : 'idle';

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || loading) return;

    const userMsg: CopilotMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: q,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const reply = await api.askCopilot(activeJob.id, q, nextHistory);
      setMessages([...nextHistory, reply]);
      setRespondingFlash(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Copilot failed to respond.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left: Investigation Agent Status + Prompts */}
      <MotionCard className="glass-surface rounded-lg p-5 space-y-5">
        <div className="rounded-lg border border-slate-800/80 bg-[#060D1A] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${
                agentState === 'error'
                  ? 'border-red-500/40 bg-red-950/40 text-red-400'
                  : agentState === 'thinking'
                  ? 'border-cyan-500/40 bg-cyan-950/40 text-cyan-400'
                  : agentState === 'responding'
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-400'
                  : 'border-violet-500/40 bg-violet-950/30 text-violet-300'
              }`}
            >
              {agentState === 'thinking' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="font-display text-sm font-semibold text-white">Investigation Copilot</p>
              <p
                className={`font-mono text-[11px] ${
                  agentState === 'error'
                    ? 'text-red-400'
                    : agentState === 'thinking'
                    ? 'text-cyan-400'
                    : agentState === 'responding'
                    ? 'text-emerald-400'
                    : 'text-violet-300'
                }`}
              >
                {agentState === 'error'
                  ? 'Error State'
                  : agentState === 'thinking'
                  ? 'Analyzing Evidence'
                  : agentState === 'responding'
                  ? 'Verified Reply'
                  : 'Standing By'}
              </p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Investigation Prompts
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Ask evidence-grounded questions across all parsed resumes for {activeJob.title}.
          </p>
        </div>

        <div className="space-y-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void sendQuestion(q)}
              className="w-full text-left rounded-md border border-slate-700/80 bg-[#091224] px-3 py-2 text-xs text-slate-200 hover:border-cyan-500/40 hover:bg-slate-800/80 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-800 text-xs text-slate-400 space-y-1.5">
          <p className="font-medium text-slate-200">Safeguards Active</p>
          <p>· Grounded strictly in verified source citations</p>
          <p>· Cannot autonomously reject candidates</p>
          <p>· Weight proposals require explicit recruiter confirmation</p>
        </div>
      </MotionCard>

      {/* Right: Conversational Thread */}
      <MotionCard delay={0.12} hoverLift={false} className="lg:col-span-2 glass-surface rounded-lg flex flex-col min-h-[560px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-lg p-4 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'ml-8 bg-cyan-500/15 border border-cyan-500/30 text-slate-100'
                  : 'mr-4 border border-slate-800 bg-[#091224] text-slate-200'
              }`}
            >
              <p className="font-mono text-[11px] text-cyan-400/80 mb-1">
                {msg.role === 'user' ? 'Recruiter' : 'HireMind Copilot'}
              </p>
              <p className="whitespace-pre-wrap">{msg.content}</p>

              {msg.citations && msg.citations.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-800 space-y-1.5">
                  <p className="font-medium text-slate-200">Cited Evidence</p>
                  {msg.citations.map((cit, i) => (
                    <div key={i} className="flex items-start justify-between gap-3 text-[11px]">
                      <span className="text-slate-300">
                        <strong className="font-mono text-white">
                          {cit.candidateCode} · Page {cit.pageNumber}
                        </strong>
                        : “{cit.quote}”
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectCandidateByCode(cit.candidateCode)}
                        className="inline-flex items-center gap-1 text-cyan-400 hover:underline shrink-0"
                      >
                        <span>Trace</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {msg.proposedAction && (
                <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-medium text-slate-200">
                    Proposed Action: {msg.proposedAction.label}
                  </span>
                  {appliedMsgId === msg.id ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium text-[11px]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Applied & Audited
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await onApplyProposedWeights(msg.proposedAction!.weights);
                        setAppliedMsgId(msg.id);
                      }}
                      className="rounded bg-cyan-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
                    >
                      Confirm & Apply Override
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="mr-4 rounded-lg border border-cyan-500/30 bg-[#091224] p-4 text-xs text-cyan-300 flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              <span>Investigating candidate evidence records…</span>
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="mx-5 mb-2 rounded border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="border-t border-slate-800 p-4 flex items-center gap-3"
        >
          <label htmlFor="copilot-input" className="sr-only">
            Ask Recruitment Investigation Copilot
          </label>
          <input
            id="copilot-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about candidate skills, evidence citations, or weight impact..."
            className="flex-1 rounded-md border border-slate-700 bg-[#091224] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </MotionCard>
    </div>
  );
};
