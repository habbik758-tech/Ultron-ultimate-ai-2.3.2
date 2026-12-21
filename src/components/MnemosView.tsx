import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Activity,
  Download,
  Edit3,
  GitMerge,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShieldOff,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  AFFECTIVE_PRESETS,
  computeSurprisal,
  DEFAULT_MNEMOS_FLAGS,
  exportMnemosJson,
  isSuppressedByTombstone,
  recallMnemos,
  type AffectivePresetKey,
  type MnemosEngram,
  type MnemosFlags,
  type MnemosKind,
  type MnemosScope,
  type MnemosWorkspaceState,
} from '../lib/mnemosEngine';

export interface ReconsolidationEvaluation {
  verdict: 'new' | 'supersede' | 'merge' | 'conflict';
  targetId: string | null;
  kind: MnemosKind;
  surprisal: number;
  valence: number;
  arousal: number;
  reasoning: string;
  mergedContent: string;
  tags: string[];
  suggestedLinkIds: string[];
  originalContent: string;
}

interface MnemosViewProps {
  workspace: MnemosWorkspaceState;
  reconsolidating: boolean;
  sleeping: boolean;
  handoffLoading: boolean;
  embeddingId: string | null;
  queryEmbedding: number[] | null;
  error: string | null;
  accentColor: string;
  onSelectScope: (scope: MnemosScope) => void;
  onUpdateFlags: (patch: Partial<MnemosFlags>) => void;
  onUpdateAffect: (preset: AffectivePresetKey, valence?: number, arousal?: number) => void;
  onStoreEngram: (input: {
    scope: MnemosScope;
    kind: MnemosKind;
    content: string;
    source: string;
    tags: string[];
    surprisal?: number;
    valence?: number;
    arousal?: number;
    linkIds?: string[];
  }) => { ok: boolean; reason?: string };
  onEvaluateReconsolidation: (content: string, scope: MnemosScope) => Promise<ReconsolidationEvaluation | null>;
  onApplyReconsolidation: (ev: ReconsolidationEvaluation, scope: MnemosScope, source: string) => void;
  onCorrectEngram: (
    engramId: string,
    expectedVersion: number,
    newContent: string,
    reason: string
  ) => { ok: boolean; error?: string };
  onForgetEngram: (engramId: string, reason: string) => void;
  onRemoveTombstone: (tombstoneId: string) => void;
  onRecordRecallPlasticity: (hitIds: string[]) => void;
  onEmbedEngram: (engram: MnemosEngram) => void;
  onPrepareQueryEmbed: (query: string) => void;
  onRunSleep: (scope: MnemosScope) => void;
  onGenerateHandoff: (scope: MnemosScope) => void;
  onUpdateHandoffSummary: (scope: MnemosScope, summary: string) => void;
  onImportJson: (raw: string) => void;
  onSpeakText: (text: string) => void;
}

type SurfaceTab = 'recall' | 'capture' | 'handoff' | 'journal';

const SCOPES: Array<{ id: MnemosScope; label: string }> = [
  { id: 'project', label: 'Project' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'global', label: 'Global' },
];

const KINDS: MnemosKind[] = ['fact', 'decision', 'incident', 'architecture', 'preference', 'reflection'];

export function MnemosView({
  workspace,
  reconsolidating,
  sleeping,
  handoffLoading,
  embeddingId,
  queryEmbedding,
  error,
  accentColor,
  onSelectScope,
  onUpdateFlags,
  onUpdateAffect,
  onStoreEngram,
  onEvaluateReconsolidation,
  onApplyReconsolidation,
  onCorrectEngram,
  onForgetEngram,
  onRemoveTombstone,
  onRecordRecallPlasticity,
  onEmbedEngram,
  onPrepareQueryEmbed,
  onRunSleep,
  onGenerateHandoff,
  onUpdateHandoffSummary,
  onImportJson,
  onSpeakText,
}: MnemosViewProps) {
  const [surface, setSurface] = useState<SurfaceTab>('recall');
  const [query, setQuery] = useState('');
  const [includeGlobal, setIncludeGlobal] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Capture form state
  const [capContent, setCapContent] = useState('');
  const [capKind, setCapKind] = useState<MnemosKind>('fact');
  const [capSource, setCapSource] = useState('manual-note');
  const [capTags, setCapTags] = useState('');
  const [capMessage, setCapMessage] = useState<string | null>(null);
  const [pendingEval, setPendingEval] = useState<ReconsolidationEvaluation | null>(null);

  // Correction modal state
  const [editing, setEditing] = useState<MnemosEngram | null>(null);
  const [editText, setEditText] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Handoff editing
  const [editingHandoff, setEditingHandoff] = useState(false);
  const [handoffDraft, setHandoffDraft] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeScopeEngrams = useMemo(
    () =>
      workspace.engrams.filter(
        (e) =>
          !e.suppressed &&
          !e.supersededBy &&
          (e.scope === workspace.activeScope || (includeGlobal && e.scope === 'global'))
      ),
    [includeGlobal, workspace.activeScope, workspace.engrams]
  );

  const totalLinks = useMemo(
    () => activeScopeEngrams.reduce((acc, e) => acc + e.links.length, 0),
    [activeScopeEngrams]
  );

  const recallResult = useMemo(
    () =>
      recallMnemos(workspace, query, {
        scope: workspace.activeScope,
        includeGlobal: workspace.activeScope === 'global' ? false : includeGlobal,
        queryEmbedding,
        limit: 12,
      }),
    [includeGlobal, query, queryEmbedding, workspace]
  );

  const displayedHits = useMemo(() => {
    if (!selectedNodeId) return recallResult.hits;
    return recallResult.hits.filter(
      (h) => h.engram.id === selectedNodeId || h.viaSpreadFrom === selectedNodeId
    );
  }, [recallResult.hits, selectedNodeId]);

  const liveSurprisal = useMemo(() => {
    if (!capContent.trim()) return 0;
    return computeSurprisal(capContent, workspace.engrams, workspace.activeScope);
  }, [capContent, workspace.activeScope, workspace.engrams]);

  const suppressedPreview = useMemo(() => {
    if (!capContent.trim()) return null;
    return isSuppressedByTombstone(workspace.tombstones, capContent, workspace.activeScope);
  }, [capContent, workspace.activeScope, workspace.tombstones]);

  // SVG associative graph coordinates (circular layout)
  const graphLayout = useMemo(() => {
    const nodes = activeScopeEngrams.slice(0, 10);
    const cx = 140;
    const cy = 96;
    const r = nodes.length <= 2 ? 46 : 66;
    const positions = new Map<string, { x: number; y: number }>();
    nodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
      positions.set(n.id, {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      });
    });
    const edges: Array<{ x1: number; y1: number; x2: number; y2: number; weight: number; fromId: string; toId: string }> = [];
    const seen = new Set<string>();
    for (const n of nodes) {
      const from = positions.get(n.id);
      if (!from) continue;
      for (const l of n.links) {
        const to = positions.get(l.targetId);
        if (!to) continue;
        const key = [n.id, l.targetId].sort().join('::');
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y, weight: l.weight, fromId: n.id, toId: l.targetId });
      }
    }
    return { nodes, positions, edges };
  }, [activeScopeEngrams]);

  const enabledFlagsCount = useMemo(
    () =>
      [
        workspace.flags.surprisalGating,
        workspace.flags.affectiveRouting,
        workspace.flags.spreadingActivation,
        workspace.flags.reconsolidation,
        workspace.flags.recallGatedPlasticity,
      ].filter(Boolean).length,
    [workspace.flags]
  );

  const handleExport = () => {
    const json = exportMnemosJson(workspace);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mnemos-${workspace.activeScope}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCaptureSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCapMessage(null);
    const text = capContent.trim();
    if (text.length < 4) return;

    if (workspace.flags.reconsolidation) {
      const ev = await onEvaluateReconsolidation(text, workspace.activeScope);
      if (ev) {
        setPendingEval(ev);
        return;
      }
    }

    const tags = capTags
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 5);
    const res = onStoreEngram({
      scope: workspace.activeScope,
      kind: capKind,
      content: text,
      source: capSource.trim() || 'manual-note',
      tags,
    });
    if (res.ok) {
      setCapContent('');
      setCapTags('');
      setCapMessage('Stored in active scope.');
    } else {
      setCapMessage(res.reason || 'Skipped by memory gate.');
    }
  };

  const handleSaveCorrection = (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const res = onCorrectEngram(editing.id, editing.version, editText, editReason.trim() || 'Updated fact');
    if (!res.ok) {
      setEditError(res.error || 'Could not apply correction.');
      return;
    }
    setEditing(null);
    setEditError(null);
  };

  const currentHandoff = workspace.handoffs[workspace.activeScope];
  const scopeJournal = workspace.journal.filter((j) => j.scope === workspace.activeScope || j.scope === 'global');

  const toggleAllBiomimetic = (enabled: boolean) => {
    onUpdateFlags({
      surprisalGating: enabled,
      affectiveRouting: enabled,
      spreadingActivation: enabled,
      reconsolidation: enabled,
      recallGatedPlasticity: enabled,
    });
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 lg:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl font-display font-semibold text-white">Mnemos</h1>
          <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
            {activeScopeEngrams.length} active · {workspace.tombstones.length} tombstones · {totalLinks} links · {enabledFlagsCount}/5 biomimetic active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sleeping || activeScopeEngrams.length === 0}
            onClick={() => onRunSleep(workspace.activeScope)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            <Moon className="h-4 w-4" />
            <span>{sleeping ? 'Consolidating…' : 'Sleep upkeep'}</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>Import</span>
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImportFile} />
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Scope, Affect, Biomimetic Controls & Associative Graph */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Scope Isolation */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold text-white">Memory scope</h2>
              <span className="text-[11px] text-zinc-500">Isolated</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[#09090B] p-1">
              {SCOPES.map((s) => {
                const active = workspace.activeScope === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedNodeId(null);
                      onSelectScope(s.id);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            {workspace.activeScope !== 'global' && (
              <label className="mt-3 flex min-h-[44px] items-center justify-between gap-2 text-xs text-zinc-300 cursor-pointer">
                <span>Include global preferences</span>
                <input
                  type="checkbox"
                  checked={includeGlobal}
                  onChange={(e) => setIncludeGlobal(e.target.checked)}
                  className="h-4 w-4 accent-rose-500"
                />
              </label>
            )}
          </section>

          {/* Affective State Routing */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold text-white">Operational state</h2>
              <span className="text-[11px] text-zinc-400 tabular-nums">
                V {workspace.currentAffect.valence.toFixed(2)} · A {workspace.currentAffect.arousal.toFixed(2)}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {(Object.keys(AFFECTIVE_PRESETS) as AffectivePresetKey[]).map((key) => {
                const p = AFFECTIVE_PRESETS[key];
                const active = workspace.currentAffect.preset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onUpdateAffect(key)}
                    className={`min-h-[44px] rounded-xl border px-3 text-left text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-white/30 bg-white/[0.1] text-white'
                        : 'border-white/[0.07] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Biomimetic Opt-In Modules */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-display font-semibold text-white">Biomimetic modules</h2>
              <button
                type="button"
                onClick={() => toggleAllBiomimetic(enabledFlagsCount < 5)}
                className="min-h-[36px] text-xs font-medium text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
              >
                {enabledFlagsCount < 5 ? 'Enable all' : 'Baseline only'}
              </button>
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Off by default like Mnemos production; opt in to compare against explicit recall.
            </p>

            <div className="mt-3 divide-y divide-white/[0.06]">
              {[
                {
                  key: 'surprisalGating' as const,
                  label: 'Surprisal gating',
                  desc: 'Filter low-novelty captures',
                },
                {
                  key: 'affectiveRouting' as const,
                  label: 'Affective routing',
                  desc: 'Weight recall by state',
                },
                {
                  key: 'spreadingActivation' as const,
                  label: 'Spreading activation',
                  desc: 'Traverse linked engrams',
                },
                {
                  key: 'reconsolidation' as const,
                  label: 'Reconsolidation',
                  desc: 'AI merge/conflict check',
                },
                {
                  key: 'recallGatedPlasticity' as const,
                  label: 'Recall plasticity',
                  desc: 'Strengthen used traces',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex min-h-[48px] items-center justify-between gap-3 py-1.5 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-100">{item.label}</p>
                    <p className="text-[11px] text-zinc-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={workspace.flags[item.key]}
                    onChange={(e) => onUpdateFlags({ [item.key]: e.target.checked })}
                    className="h-4 w-4 shrink-0 accent-rose-500"
                  />
                </label>
              ))}
            </div>

            {workspace.flags.surprisalGating && (
              <div className="mt-2 border-t border-white/[0.06] pt-3">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Surprisal threshold</span>
                  <span className="tabular-nums font-mono">{workspace.flags.surprisalThreshold.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.85}
                  step={0.05}
                  value={workspace.flags.surprisalThreshold}
                  onChange={(e) => onUpdateFlags({ surprisalThreshold: Number(e.target.value) })}
                  className="mt-1.5 w-full accent-rose-500"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => onUpdateFlags({ ...DEFAULT_MNEMOS_FLAGS })}
              className="mt-2 min-h-[36px] text-[11px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              Reset flags to defaults
            </button>
          </section>

          {/* Interactive Associative Engram Graph */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold text-white">Associative map</h2>
              {selectedNodeId && (
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  Clear filter
                </button>
              )}
            </div>
            <svg viewBox="0 0 280 192" className="mt-2 h-48 w-full rounded-2xl bg-[#09090B]">
              {graphLayout.edges.map((edge, i) => {
                const active = selectedNodeId && (edge.fromId === selectedNodeId || edge.toId === selectedNodeId);
                return (
                  <line
                    key={i}
                    x1={edge.x1}
                    y1={edge.y1}
                    x2={edge.x2}
                    y2={edge.y2}
                    stroke={active ? accentColor : 'rgba(255,255,255,0.16)'}
                    strokeWidth={active ? 2.2 : Math.max(1, edge.weight * 1.8)}
                  />
                );
              })}
              {graphLayout.nodes.map((node) => {
                const pos = graphLayout.positions.get(node.id);
                if (!pos) return null;
                const isSelected = selectedNodeId === node.id;
                const shortLabel = node.tags[0] || node.kind;
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedNodeId((prev) => (prev === node.id ? null : node.id))}
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isSelected ? 12 : 8 + node.strength * 3}
                      fill={isSelected ? accentColor : node.kind === 'incident' ? '#f43f5e' : '#27272f'}
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth={isSelected ? 2 : 1}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 21}
                      textAnchor="middle"
                      fill="#a1a1aa"
                      fontSize="9"
                    >
                      {shortLabel.slice(0, 10)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </section>
        </aside>

        {/* Right Column: Continuity Surface Tabs */}
        <section className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-white/[0.08] bg-[#191920] p-1">
            {[
              { id: 'recall' as const, label: 'Recall' },
              { id: 'capture' as const, label: 'Capture' },
              { id: 'handoff' as const, label: 'Handoff' },
              { id: 'journal' as const, label: 'Journal' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSurface(tab.id)}
                className={`min-h-[44px] rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  surface === tab.id ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {surface === 'recall' && (
            <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Recall decisions, incidents, preferences…"
                    aria-label="Recall query"
                    className="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#09090B] pl-10 pr-3 text-sm text-white focus:border-white/35 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={!query.trim()}
                  onClick={() => {
                    onPrepareQueryEmbed(query);
                    if (workspace.flags.recallGatedPlasticity && displayedHits.length > 0) {
                      onRecordRecallPlasticity(displayedHits.slice(0, 3).map((h) => h.engram.id));
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-4 text-xs font-medium text-zinc-100 hover:bg-white/[0.1] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Activity className="h-4 w-4" />
                  <span>{queryEmbedding ? 'Vector active' : 'Embed query'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 tabular-nums">
                <span>
                  {displayedHits.length} result(s) · {recallResult.suppressedCount} suppressed by tombstones
                </span>
                {workspace.flags.spreadingActivation && (
                  <span>Spreading activation on · {recallResult.activatedIds.length} seed(s)</span>
                )}
              </div>

              <div className="divide-y divide-white/[0.06]">
                {displayedHits.length === 0 ? (
                  <p className="py-8 text-center text-sm text-zinc-500">
                    No matching engrams in this scope. Try clearing the search or switching scopes.
                  </p>
                ) : (
                  displayedHits.map((hit) => {
                    const e = hit.engram;
                    return (
                      <article key={e.id} className="py-4 first:pt-1 last:pb-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                          <span>
                            {e.kind} · {e.scope} · v{e.version} · {e.source}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                            {hit.score.toFixed(2)} (L {hit.lexical.toFixed(2)} · S {hit.semantic.toFixed(2)} · A {hit.affect.toFixed(2)} · Sp {hit.spread.toFixed(2)})
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-zinc-100">{e.content}</p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-zinc-500 tabular-nums">
                            Strength {e.strength.toFixed(2)} · Surprisal {e.surprisal.toFixed(2)} · Recalls {e.recallCount}
                            {e.embedding ? ' · Embedded' : ''}
                            {hit.viaSpreadFrom ? ' · Activated via link' : ''}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSpeakText(e.content)}
                              aria-label="Speak engram"
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={embeddingId === e.id}
                              onClick={() => onEmbedEngram(e)}
                              aria-label="Embed engram"
                              className="min-h-[40px] rounded-lg px-2.5 text-xs text-zinc-300 hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer"
                            >
                              {embeddingId === e.id ? 'Embedding…' : e.embedding ? 'Re-embed' : 'Embed'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(e);
                                setEditText(e.content);
                                setEditReason('');
                                setEditError(null);
                              }}
                              aria-label="Correct engram"
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onForgetEngram(e.id, 'Manually suppressed')}
                              aria-label="Forget and suppress engram"
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-rose-400 cursor-pointer"
                            >
                              <ShieldOff className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {surface === 'capture' && (
            <form onSubmit={(e) => void handleCaptureSubmit(e)} className="space-y-4 rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
              <div>
                <h2 className="text-sm font-display font-semibold text-white">Capture engram ({workspace.activeScope})</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Explicit scoped memory with source provenance, optional surprisal gating, and reconsolidation checks.
                </p>
              </div>

              <textarea
                rows={4}
                value={capContent}
                onChange={(e) => {
                  setCapContent(e.target.value);
                  setCapMessage(null);
                }}
                placeholder="Write a durable decision, incident fix, architecture rule, or user preference…"
                className="w-full rounded-2xl border border-white/12 bg-[#09090B] p-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
              />

              {capContent.trim() && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <span className={suppressedPreview ? 'text-rose-400' : 'text-zinc-400'}>
                    {suppressedPreview
                      ? `Blocked by tombstone: "${suppressedPreview.reason}"`
                      : `Estimated surprisal: ${liveSurprisal.toFixed(2)} ${
                          workspace.flags.surprisalGating
                            ? liveSurprisal >= workspace.flags.surprisalThreshold
                              ? '· Passes gate'
                              : `· Below threshold (${workspace.flags.surprisalThreshold.toFixed(2)})`
                            : '· Gate off'
                        }`}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  value={capKind}
                  onChange={(e) => setCapKind(e.target.value as MnemosKind)}
                  aria-label="Engram kind"
                  className="min-h-[44px] rounded-xl border border-white/12 bg-[#09090B] px-3 text-sm text-white focus:outline-none"
                >
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={capSource}
                  onChange={(e) => setCapSource(e.target.value)}
                  placeholder="Source (e.g. voice-fix)"
                  aria-label="Source provenance"
                  className="min-h-[44px] rounded-xl border border-white/12 bg-[#09090B] px-3 text-sm text-white focus:outline-none"
                />
                <input
                  type="text"
                  value={capTags}
                  onChange={(e) => setCapTags(e.target.value)}
                  placeholder="Tags (comma-separated)"
                  aria-label="Tags"
                  className="min-h-[44px] rounded-xl border border-white/12 bg-[#09090B] px-3 text-sm text-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={reconsolidating || capContent.trim().length < 4 || Boolean(suppressedPreview)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
                  style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {reconsolidating
                      ? 'Evaluating…'
                      : workspace.flags.reconsolidation
                      ? 'Evaluate & store'
                      : 'Store engram'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={reconsolidating || capContent.trim().length < 4}
                  onClick={async () => {
                    const ev = await onEvaluateReconsolidation(capContent.trim(), workspace.activeScope);
                    if (ev) setPendingEval(ev);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.09] disabled:opacity-45 cursor-pointer"
                >
                  <GitMerge className="h-4 w-4" />
                  <span>Preview reconsolidation</span>
                </button>
              </div>

              {capMessage && <p className="text-xs text-zinc-300">{capMessage}</p>}

              {pendingEval && (
                <div className="rounded-2xl border border-white/15 bg-[#09090B] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Reconsolidation verdict: {pendingEval.verdict}
                    </span>
                    <span className="text-[11px] text-zinc-400 tabular-nums">
                      surprisal {pendingEval.surprisal.toFixed(2)} · V {pendingEval.valence.toFixed(2)} · A {pendingEval.arousal.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{pendingEval.reasoning}</p>
                  <p className="rounded-xl border border-white/[0.08] bg-[#191920] p-3 text-xs text-zinc-100">
                    {pendingEval.mergedContent}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyReconsolidation(pendingEval, workspace.activeScope, capSource.trim() || 'reconsolidated');
                        setPendingEval(null);
                        setCapContent('');
                        setCapTags('');
                        setCapMessage(`Applied (${pendingEval.verdict}).`);
                      }}
                      className="min-h-[40px] rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                    >
                      Apply {pendingEval.verdict}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingEval(null)}
                      className="min-h-[40px] rounded-xl border border-white/12 px-4 text-xs text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          {surface === 'handoff' && (
            <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-display font-semibold text-white">
                    Session handoff ({workspace.activeScope})
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    Updated {new Date(currentHandoff.updatedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSpeakText(currentHandoff.summary)}
                    aria-label="Speak handoff"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.09] cursor-pointer"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={handoffLoading}
                    onClick={() => onGenerateHandoff(workspace.activeScope)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    <RefreshCw className={`h-4 w-4 ${handoffLoading ? 'animate-spin' : ''}`} />
                    <span>{handoffLoading ? 'Refreshing…' : 'Refresh handoff'}</span>
                  </button>
                </div>
              </div>

              {editingHandoff ? (
                <div className="space-y-2">
                  <textarea
                    rows={4}
                    value={handoffDraft}
                    onChange={(e) => setHandoffDraft(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-[#09090B] p-3 text-sm text-white focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateHandoffSummary(workspace.activeScope, handoffDraft.trim());
                        setEditingHandoff(false);
                      }}
                      className="min-h-[40px] rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                    >
                      Save summary
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingHandoff(false)}
                      className="min-h-[40px] rounded-xl border border-white/12 px-4 text-xs text-zinc-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.07] bg-[#09090B] p-4">
                  <p className="text-sm leading-relaxed text-zinc-100">{currentHandoff.summary}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setHandoffDraft(currentHandoff.summary);
                      setEditingHandoff(true);
                    }}
                    className="mt-2 text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Edit summary
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-300">Active priorities</h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-zinc-400">
                    {currentHandoff.activePriorities.length === 0 ? (
                      <li>None recorded yet.</li>
                    ) : (
                      currentHandoff.activePriorities.map((p, idx) => <li key={idx}>· {p}</li>)
                    )}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-zinc-300">Open questions</h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-zinc-400">
                    {currentHandoff.openQuestions.length === 0 ? (
                      <li>No open questions.</li>
                    ) : (
                      currentHandoff.openQuestions.map((q, idx) => <li key={idx}>· {q}</li>)
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {surface === 'journal' && (
            <div className="space-y-4">
              <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
                <h2 className="text-sm font-display font-semibold text-white">Episodic journal</h2>
                <ul className="mt-3 divide-y divide-white/[0.06]">
                  {scopeJournal.slice(0, 20).map((entry) => (
                    <li key={entry.id} className="py-2.5 text-xs">
                      <span className="text-zinc-500 tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {entry.action} · {entry.scope}
                      </span>
                      <p className="mt-0.5 text-zinc-200">{entry.summary}</p>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5">
                <h2 className="text-sm font-display font-semibold text-white">
                  Forget suppression tombstones ({workspace.tombstones.length})
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Matching memories stay suppressed across recalls and JSON replay imports.
                </p>
                {workspace.tombstones.length === 0 ? (
                  <p className="mt-4 text-xs text-zinc-500">No suppressed memories.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-white/[0.06]">
                    {workspace.tombstones.map((t) => (
                      <li key={t.id} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="min-w-0 text-xs">
                          <p className="text-zinc-200 truncate">{t.preview}</p>
                          <p className="text-zinc-500">
                            {t.scope} · {t.reason} · {t.fingerprint}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveTombstone(t.id)}
                          aria-label="Lift suppression tombstone"
                          className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </section>
      </div>

      {/* Expected-Version Correction Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center">
          <form
            onSubmit={handleSaveCorrection}
            className="max-h-[88dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-3xl border border-white/12 bg-[#191920] p-5 ultron-scroll"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold text-white">
                Correct engram (expected v{editing.version})
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close correction modal"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#09090B] p-3 text-sm text-white focus:outline-none"
            />
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="Reason for revision (supersedes prior version)"
              className="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#09090B] px-3 text-sm text-white focus:outline-none"
            />
            {editError && <p className="text-xs text-rose-400">{editError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[44px] rounded-xl border border-white/12 px-4 text-xs text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl px-5 text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
              >
                Save v{editing.version + 1}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
