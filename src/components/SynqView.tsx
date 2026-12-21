import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Play,
  SlidersHorizontal,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  buildResearchPlan,
  computeSynqStats,
  SYNQ_AGENT_META,
  type SynqAgentName,
  type SynqReasoningMode,
  type SynqResearchPlan,
  type SynqRunRecord,
  type SynqWorkspaceState,
} from '../lib/synqEngine';
import { isSafeExternalUrl } from '../utils/ultronLogic';

interface SynqViewProps {
  workspace: SynqWorkspaceState;
  running: boolean;
  error: string | null;
  hasDocs: boolean;
  accentColor: string;
  onRunResearch: (params: {
    query: string;
    agents?: SynqAgentName[];
    reasoningMode?: SynqReasoningMode;
  }) => void;
  onSelectRun: (runId: string) => void;
  onDeleteRun: (runId: string) => void;
  onSpeakText: (text: string) => void;
}

type InspectorTab = 'report' | 'evidence' | 'eval' | 'memory';

const EXAMPLE_QUERIES = [
  'Compare GraphRAG vs hybrid BM25 vector RAG for mobile AI memory',
  'Fix 429 rate-limit stalls and calculate 12000 * 0.0004 + 2.5 latency budget',
  'Best persistent memory architecture for autonomous voice agents',
];

const ALL_AGENTS: SynqAgentName[] = [
  'research_agent',
  'knowledge_agent',
  'github_agent',
  'graphrag_agent',
  'arxiv_agent',
  'websearch_agent',
  'math_agent',
];

export function SynqView({
  workspace,
  running,
  error,
  hasDocs,
  accentColor,
  onRunResearch,
  onSelectRun,
  onDeleteRun,
  onSpeakText,
}: SynqViewProps) {
  const [query, setQuery] = useState('');
  const [planOpen, setPlanOpen] = useState(false);
  const [planDraft, setPlanDraft] = useState<SynqResearchPlan | null>(null);
  const [selectedAgents, setSelectedAgents] = useState<SynqAgentName[]>([]);
  const [reasoningMode, setReasoningMode] = useState<SynqReasoningMode>('tot_debate');
  const [tab, setTab] = useState<InspectorTab>('report');

  const stats = useMemo(() => computeSynqStats(workspace.runs), [workspace.runs]);
  const activeRun: SynqRunRecord | null = useMemo(
    () => workspace.runs.find((r) => r.id === workspace.activeRunId) ?? workspace.runs[0] ?? null,
    [workspace.activeRunId, workspace.runs]
  );

  const handleOpenPlan = () => {
    const q = query.trim();
    if (!q) return;
    const plan = buildResearchPlan(q, { hasDocs });
    setPlanDraft(plan);
    setSelectedAgents(plan.selectedAgents);
    setReasoningMode(plan.reasoningMode);
    setPlanOpen(true);
  };

  const handleToggleAgent = (agent: SynqAgentName) => {
    setSelectedAgents((prev) =>
      prev.includes(agent) ? (prev.length > 1 ? prev.filter((a) => a !== agent) : prev) : [...prev, agent]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || running) return;
    onRunResearch({
      query: q,
      agents: planOpen ? selectedAgents : undefined,
      reasoningMode: planOpen ? reasoningMode : undefined,
    });
    setPlanOpen(false);
  };

  const downloadText = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxTiming = useMemo(() => {
    if (!activeRun) return 1;
    return Math.max(1, ...Object.values(activeRun.nodeTimingsMs));
  }, [activeRun]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 lg:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl font-display font-semibold text-white">SYNQ Research Engine</h1>
          <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
            {stats.totalRuns} run(s) · {Math.round(stats.verificationPassRate * 100)}% verified · {Math.round(stats.realInferenceRate * 100)}% real LLM · {workspace.memories.length} memories
          </p>
        </div>

        {activeRun && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadText(`${activeRun.id}.md`, activeRun.markdownReport, 'text/markdown')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>Export .md</span>
            </button>
            <button
              type="button"
              onClick={() => downloadText(`${activeRun.id}.json`, JSON.stringify(activeRun, null, 2), 'application/json')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>Export .json</span>
            </button>
          </div>
        )}
      </div>

      {/* Query Composer */}
      <form onSubmit={handleSubmit} className="mt-5 rounded-3xl border border-white/[0.08] bg-[#191920] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask a technical comparison, architecture, or quantitative research question…"
            aria-label="Research query"
            className="min-h-[48px] flex-1 rounded-2xl border border-white/12 bg-[#09090B] px-4 text-sm text-white focus:border-white/35 focus:outline-none"
          />
          <button
            type="button"
            disabled={!query.trim() || running}
            onClick={handleOpenPlan}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-white/12 bg-white/[0.04] px-4 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Plan mode</span>
          </button>
          <button
            type="submit"
            disabled={!query.trim() || running}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            <Play className="h-4 w-4" />
            <span>{running ? 'Researching…' : 'Run research'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {EXAMPLE_QUERIES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setQuery(ex)}
              className="min-h-[36px] rounded-lg border border-white/[0.08] bg-[#09090B] px-3 text-left text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              {ex}
            </button>
          ))}
        </div>

        {planOpen && planDraft && (
          <div className="rounded-2xl border border-white/12 bg-[#09090B] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">
                Adaptive plan · Intent: {planDraft.intent.intent}
              </span>
              <div className="flex gap-1 rounded-lg bg-white/[0.06] p-1">
                {(['direct', 'tot_debate'] as SynqReasoningMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setReasoningMode(mode)}
                    className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                      reasoningMode === mode ? 'bg-white/[0.15] text-white' : 'text-zinc-400'
                    }`}
                  >
                    {mode === 'direct' ? 'Direct reasoning' : 'ToT + Debate'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ALL_AGENTS.map((a) => {
                const checked = selectedAgents.includes(a);
                return (
                  <label
                    key={a}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.08] bg-[#191920] px-3 text-xs text-zinc-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleAgent(a)}
                      className="h-4 w-4 accent-rose-500"
                    />
                    <span className="truncate">{SYNQ_AGENT_META[a].label}</span>
                  </label>
                );
              })}
            </div>

            {planDraft.clarifyQuestions.length > 0 && (
              <div className="text-[11px] text-zinc-400">
                Clarify hints: {planDraft.clarifyQuestions.join(' · ')}
              </div>
            )}
          </div>
        )}
      </form>

      {error && (
        <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Main Split: History + Active Run Inspector */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        <aside className="space-y-4 lg:col-span-4">
          {/* Aggregate Observability Stats */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <h2 className="text-sm font-display font-semibold text-white">Engine metrics</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div>
                <p className="text-zinc-500">Completion</p>
                <p className="mt-0.5 text-lg font-semibold text-white">{Math.round(stats.completionRate * 100)}%</p>
              </div>
              <div>
                <p className="text-zinc-500">Avg faithfulness</p>
                <p className="mt-0.5 text-lg font-semibold text-white">
                  {stats.avgFaithfulness !== null ? stats.avgFaithfulness.toFixed(2) : '—'}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Avg latency</p>
                <p className="mt-0.5 text-base font-semibold text-zinc-100">{stats.avgLatencyMs}ms</p>
              </div>
              <div>
                <p className="text-zinc-500">Cumulative cost</p>
                <p className="mt-0.5 text-base font-semibold text-zinc-100">${stats.totalCostUsd.toFixed(4)}</p>
              </div>
            </div>
          </section>

          {/* Run History with Cascade Delete */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <h2 className="text-sm font-display font-semibold text-white">Run history</h2>
            {workspace.runs.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">No research runs yet. Launch your first query above.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {workspace.runs.map((run) => {
                  const selected = activeRun?.id === run.id;
                  return (
                    <li key={run.id} className="flex items-start justify-between gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectRun(run.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className={`text-xs font-medium truncate ${selected ? 'text-white' : 'text-zinc-300'}`}>
                          {run.query}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                          {run.plan.intent.intent} · {run.fusedKnowledge.totalEvidence} evidence · {Math.round(run.reflection.confidence * 100)}% conf
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRun(run.id)}
                        aria-label="Delete run and linked memories"
                        className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>

        <section className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-white/[0.08] bg-[#191920] p-1">
            {[
              { id: 'report' as const, label: 'Report' },
              { id: 'evidence' as const, label: 'Evidence' },
              { id: 'eval' as const, label: 'Eval & Trace' },
              { id: 'memory' as const, label: 'Memory' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!activeRun && tab !== 'memory' ? (
            <div className="rounded-3xl border border-white/[0.08] bg-[#191920] p-8 text-center">
              <p className="text-sm text-zinc-300">
                7 concurrent specialist agents (Research, Knowledge, live GitHub, GraphRAG, live arXiv, Web, and safe Math) with knowledge fusion, context selection, verification, and 8 real evaluation scores.
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                Enter a research query above or click an example prompt to run SYNQ.
              </p>
            </div>
          ) : (
            <>
              {tab === 'report' && activeRun && (
                <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/[0.07]">
                    <div className="min-w-0">
                      <h2 className="text-base font-display font-semibold text-white">{activeRun.query}</h2>
                      <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                        {activeRun.plan.intent.intent} · {activeRun.plan.reasoningMode} · {activeRun.reasoning.modelUsed} · Confidence {Math.round(activeRun.reflection.confidence * 100)}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSpeakText(`${activeRun.reasoning.summary} ${activeRun.reasoning.recommendation}`)}
                      aria-label="Speak report summary"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs text-zinc-200 hover:bg-white/[0.09] cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span>Speak</span>
                    </button>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-zinc-300">Executive summary</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-100">{activeRun.reasoning.summary}</p>
                  </div>

                  <div className="rounded-2xl border border-white/[0.08] bg-[#09090B] p-4">
                    <h3 className="text-xs font-semibold text-zinc-300">Recommendation</h3>
                    <p className="mt-1 text-sm leading-relaxed text-zinc-100">{activeRun.reasoning.recommendation}</p>
                  </div>

                  {activeRun.reasoning.debateNotes && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-2xl border border-white/[0.07] bg-[#09090B] p-3">
                        <p className="text-[11px] font-semibold text-emerald-400">Pro branch</p>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-300">{activeRun.reasoning.debateNotes.pro}</p>
                      </div>
                      <div className="rounded-2xl border border-white/[0.07] bg-[#09090B] p-3">
                        <p className="text-[11px] font-semibold text-amber-400">Con branch</p>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-300">{activeRun.reasoning.debateNotes.con}</p>
                      </div>
                      <div className="rounded-2xl border border-white/[0.07] bg-[#09090B] p-3">
                        <p className="text-[11px] font-semibold text-zinc-200">Synthesis</p>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-300">{activeRun.reasoning.debateNotes.synthesis}</p>
                      </div>
                    </div>
                  )}

                  {activeRun.reasoning.comparisonPoints.length > 0 && (
                    <div className="overflow-x-auto ultron-scroll">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.08] text-zinc-400">
                            <th className="py-2 pr-3 font-medium">Subject</th>
                            <th className="py-2 pr-3 font-medium">Strengths</th>
                            <th className="py-2 pr-3 font-medium">Tradeoffs</th>
                            <th className="py-2 font-medium">Best for</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05] text-zinc-200">
                          {activeRun.reasoning.comparisonPoints.map((p, idx) => (
                            <tr key={idx}>
                              <td className="py-2.5 pr-3 font-medium text-white">{p.subject}</td>
                              <td className="py-2.5 pr-3">{p.strengths}</td>
                              <td className="py-2.5 pr-3 text-zinc-400">{p.tradeoffs}</td>
                              <td className="py-2.5">{p.bestFor}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div>
                    <h3 className="text-xs font-semibold text-zinc-300">
                      Claim verification ({activeRun.verification.passed ? 'Passed' : 'Needs review'} · {activeRun.verification.method})
                    </h3>
                    <ul className="mt-2 divide-y divide-white/[0.06]">
                      {activeRun.verification.checks.map((c, idx) => (
                        <li key={idx} className="py-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-zinc-200">{c.claim}</p>
                            <span
                              className={`shrink-0 tabular-nums font-medium ${
                                c.status === 'supported'
                                  ? 'text-emerald-400'
                                  : c.status === 'partial'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {c.status} ({c.overlapScore.toFixed(2)})
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {(activeRun.reflection.signals.length > 0 || activeRun.reflection.gaps.length > 0) && (
                    <div className="border-t border-white/[0.07] pt-3 text-xs text-zinc-400 space-y-1">
                      {activeRun.reflection.signals.map((s, i) => (
                        <p key={`s${i}`} className="flex items-center gap-1.5 text-zinc-300">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          <span>{s}</span>
                        </p>
                      ))}
                      {activeRun.reflection.gaps.map((g, i) => (
                        <p key={`g${i}`}>Gap · {g}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'evidence' && activeRun && (
                <div className="space-y-4">
                  <div className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4 text-xs text-zinc-300 tabular-nums">
                    Context selection: sent <strong>{activeRun.contextStats.selectedCount}/{activeRun.contextStats.totalAvailable}</strong> items to reasoning ({activeRun.contextStats.selectedChars}/{activeRun.contextStats.rawChars} chars, ~{activeRun.contextStats.estimatedTokensSaved} tokens saved). Verification read the full un-truncated pool.
                  </div>

                  {activeRun.fusedKnowledge.clusters.map((cluster) => (
                    <section key={cluster.label} className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
                        <h3 className="text-sm font-display font-semibold text-white">{cluster.label}</h3>
                        <span className="text-[11px] text-zinc-400">
                          {cluster.sources.join(', ')}
                          {cluster.crossSourceAgreement ? ' · cross-source agreement' : ''}
                          {cluster.contradiction ? ' · tradeoff detected' : ''}
                        </span>
                      </div>
                      <ul className="mt-3 divide-y divide-white/[0.05]">
                        {cluster.evidence.map((ev) => (
                          <li key={ev.id} className="py-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-medium text-zinc-100">{ev.sourceTitle}</span>
                              {ev.sourceUrl && isSafeExternalUrl(ev.sourceUrl) && (
                                <a
                                  href={ev.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex shrink-0 items-center gap-1 text-zinc-400 hover:text-white"
                                >
                                  <span>Source</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            <p className="mt-1 text-zinc-300 leading-relaxed">{ev.claim}</p>
                            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                              {ev.agent} · {ev.tool} · rel {ev.relevanceScore.toFixed(2)} · conf {ev.confidence.toFixed(2)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}

              {tab === 'eval' && activeRun && (
                <div className="space-y-4">
                  <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
                    <h2 className="text-sm font-display font-semibold text-white">8 Evaluation metrics</h2>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs tabular-nums">
                      {[
                        { label: 'Faithfulness', val: activeRun.evalScores.faithfulness ?? 'n/a' },
                        { label: 'Hallucination', val: activeRun.evalScores.hallucinationRate ?? 'n/a' },
                        { label: 'Citation acc', val: activeRun.evalScores.citationAccuracy ?? 'n/a' },
                        { label: 'Retrieval (heur.)', val: activeRun.evalScores.retrievalQuality },
                        { label: 'Planning eff.', val: activeRun.evalScores.planningEfficiency },
                        { label: 'Tool usage', val: activeRun.evalScores.toolUsageQuality },
                        { label: 'Tokens (in/out)', val: `${activeRun.evalScores.totalInputTokens}/${activeRun.evalScores.totalOutputTokens}` },
                        { label: 'Latency', val: `${activeRun.evalScores.latencyMs}ms` },
                      ].map((m) => (
                        <div key={m.label} className="rounded-2xl border border-white/[0.07] bg-[#09090B] p-3">
                          <p className="text-[11px] text-zinc-500">{m.label}</p>
                          <p className="mt-0.5 text-base font-semibold text-white">{m.val}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 space-y-1 text-[11px] text-zinc-400">
                      <p>{activeRun.evalBreakdown.faithfulnessNote}</p>
                      <p>{activeRun.evalBreakdown.retrievalNote}</p>
                      <p>{activeRun.evalBreakdown.planningNote}</p>
                      <p>{activeRun.evalBreakdown.toolUsageNote}</p>
                    </div>
                  </section>

                  <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
                    <h2 className="text-sm font-display font-semibold text-white">Pipeline node latency</h2>
                    <div className="mt-3 space-y-2">
                      {Object.entries(activeRun.nodeTimingsMs).map(([node, ms]) => (
                        <div key={node} className="flex items-center gap-3 text-xs tabular-nums">
                          <span className="w-28 shrink-0 text-zinc-400">{node}</span>
                          <div className="h-2 flex-1 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.max(4, Math.round((ms / maxTiming) * 100))}%`, backgroundColor: accentColor }}
                            />
                          </div>
                          <span className="w-14 text-right font-mono text-zinc-300">{ms}ms</span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5 overflow-x-auto ultron-scroll">
                    <h2 className="text-sm font-display font-semibold text-white">ToolRegistry trace (redacted)</h2>
                    <table className="mt-3 w-full text-left text-xs tabular-nums">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-zinc-400">
                          <th className="py-2 pr-3 font-medium">Agent</th>
                          <th className="py-2 pr-3 font-medium">Tool</th>
                          <th className="py-2 pr-3 font-medium">Status</th>
                          <th className="py-2 pr-3 font-medium">Items</th>
                          <th className="py-2 font-medium">Latency</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] text-zinc-200">
                        {activeRun.toolCalls.map((tc) => (
                          <tr key={tc.id}>
                            <td className="py-2 pr-3">{tc.agent}</td>
                            <td className="py-2 pr-3 font-mono text-[11px]">{tc.tool}</td>
                            <td className={`py-2 pr-3 ${tc.status === 'ok' ? 'text-emerald-400' : tc.status === 'error' ? 'text-rose-400' : 'text-zinc-400'}`}>
                              {tc.status}
                            </td>
                            <td className="py-2 pr-3">{tc.resultCount}</td>
                            <td className="py-2 font-mono">{tc.latencyMs}ms</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                </div>
              )}

              {tab === 'memory' && (
                <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
                  <h2 className="text-sm font-display font-semibold text-white">
                    Semantic memory ({workspace.memories.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Each takeaway stays linked to its run ID — deleting a run cascades and removes its memory.
                  </p>
                  {workspace.memories.length === 0 ? (
                    <p className="mt-4 text-xs text-zinc-500">No semantic memories stored yet.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-white/[0.06]">
                      {workspace.memories.map((mem) => (
                        <li key={mem.id} className="py-3 text-xs">
                          <div className="flex items-center justify-between text-zinc-500 tabular-nums">
                            <span>{mem.topic} · {mem.runId}</span>
                            <span>conf {Math.round(mem.confidence * 100)}%</span>
                          </div>
                          <p className="mt-1 text-sm text-zinc-100">{mem.takeaway}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
