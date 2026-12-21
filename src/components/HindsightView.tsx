import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Layers,
  Network,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  buildEntityGraph,
  exportHindsightBankJson,
  NETWORK_META,
  recallTemprRrf,
  type HindsightBank,
  type HindsightDisposition,
  type HindsightFact,
  type HindsightNetwork,
  type HindsightWorkspaceState,
} from '../lib/hindsightEngine';

type OpTab = 'retain' | 'recall' | 'reflect';

interface HindsightViewProps {
  workspace: HindsightWorkspaceState;
  retaining: boolean;
  reflecting: boolean;
  embeddingId: string | null;
  recalling: boolean;
  queryEmbedding: number[] | null;
  error: string | null;
  accentColor: string;
  onSelectBank: (bankId: string) => void;
  onCreateBank: (name: string, background: string) => void;
  onDeleteBank: (bankId: string) => void;
  onUpdateDisposition: (bankId: string, patch: Partial<HindsightDisposition>) => void;
  onRetain: (bankId: string, content: string, context: string) => void;
  onDeleteFact: (bankId: string, factId: string) => void;
  onEmbedFact: (bankId: string, fact: HindsightFact) => void;
  onPrepareQueryEmbed: (query: string) => void;
  onReflect: (bankId: string, query: string, networks: HindsightNetwork[]) => void;
  onImportBank: (rawJson: string) => void;
  onSpeakText: (text: string) => void;
}

const NETWORK_ORDER: HindsightNetwork[] = ['world', 'experience', 'observation', 'opinion'];

const RETAIN_SAMPLES = [
  'Yesterday I fixed a WebSocket bug by disabling HMR in Vite preview. I think keeping dev configs minimal prevents random disconnects.',
  'User said they prefer concise Hinglish answers on mobile and dislike robotic browser speech.',
];

const REFLECT_SAMPLES = [
  'What lessons did we learn from past quota errors?',
  'Which engineering beliefs do we hold strongly right now?',
];

export function HindsightView({
  workspace,
  retaining,
  reflecting,
  embeddingId,
  recalling,
  queryEmbedding,
  error,
  accentColor,
  onSelectBank,
  onCreateBank,
  onDeleteBank,
  onUpdateDisposition,
  onRetain,
  onDeleteFact,
  onEmbedFact,
  onPrepareQueryEmbed,
  onReflect,
  onImportBank,
  onSpeakText,
}: HindsightViewProps) {
  const bank: HindsightBank =
    workspace.banks.find((b) => b.id === workspace.activeBankId) ?? workspace.banks[0];

  const [opTab, setOpTab] = useState<OpTab>('retain');
  const [networkFilter, setNetworkFilter] = useState<'all' | HindsightNetwork>('all');
  const [creatingBank, setCreatingBank] = useState(false);
  const [newBankName, setNewBankName] = useState('');
  const [newBankBg, setNewBankBg] = useState('');

  // Retain state
  const [retainText, setRetainText] = useState('');
  const [retainContext, setRetainContext] = useState('');

  // Recall state
  const [recallQuery, setRecallQuery] = useState('');
  const [tokenBudget, setTokenBudget] = useState(1200);

  // Reflect state
  const [reflectQuery, setReflectQuery] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const counts = useMemo(() => {
    const map: Record<HindsightNetwork, number> = {
      world: 0,
      experience: 0,
      observation: 0,
      opinion: 0,
    };
    for (const f of bank.facts) map[f.network] += 1;
    return map;
  }, [bank.facts]);

  const graph = useMemo(() => buildEntityGraph(bank.facts), [bank.facts]);

  const filteredFacts = useMemo(() => {
    if (networkFilter === 'all') return bank.facts;
    return bank.facts.filter((f) => f.network === networkFilter);
  }, [bank.facts, networkFilter]);

  const recallHits = useMemo(
    () =>
      recallTemprRrf(bank.facts, recallQuery, {
        topK: 10,
        maxTokens: tokenBudget,
        networks: networkFilter === 'all' ? undefined : [networkFilter],
        queryEmbedding: recallQuery.trim() ? queryEmbedding : null,
      }),
    [bank.facts, networkFilter, queryEmbedding, recallQuery, tokenBudget]
  );

  const graphPositions = useMemo(() => {
    const pos = new Map<string, { x: number; y: number }>();
    const total = graph.nodes.length;
    if (total === 0) return pos;
    const cx = 160;
    const cy = 110;
    const rx = total <= 4 ? 78 : 112;
    const ry = total <= 4 ? 58 : 74;
    graph.nodes.forEach((node, idx) => {
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      pos.set(node.id, {
        x: Math.round(cx + Math.cos(angle) * rx),
        y: Math.round(cy + Math.sin(angle) * ry),
      });
    });
    return pos;
  }, [graph.nodes]);

  const handleExport = () => {
    const content = exportHindsightBankJson(bank);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bank.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'hindsight_bank'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onImportBank(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateBankSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newBankName.trim()) return;
    onCreateBank(newBankName.trim(), newBankBg.trim());
    setNewBankName('');
    setNewBankBg('');
    setCreatingBank(false);
  };

  const handleRetainSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!retainText.trim() || retaining) return;
    onRetain(bank.id, retainText.trim(), retainContext.trim());
    setRetainText('');
    setRetainContext('');
  };

  const handleRecallSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!recallQuery.trim()) return;
    onPrepareQueryEmbed(recallQuery.trim());
  };

  const handleReflectSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!reflectQuery.trim() || reflecting) return;
    onReflect(
      bank.id,
      reflectQuery.trim(),
      networkFilter === 'all' ? NETWORK_ORDER : [networkFilter]
    );
    setReflectQuery('');
  };

  const embeddedCount = bank.facts.filter((f) => Boolean(f.embedding?.length)).length;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:py-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-xl font-display font-semibold text-white">Hindsight</h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Retain, Recall (TEMPR + RRF) & Reflect · {bank.facts.length} facts · {embeddedCount} embedded ·{' '}
            {graph.nodes.length} entities
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export bank</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setCreatingBank((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            <Plus className="h-4 w-4" />
            <span>{creatingBank ? 'Close' : 'New bank'}</span>
          </button>
        </div>
      </div>

      {/* Bank Switcher */}
      <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-1 ultron-scroll">
        {workspace.banks.map((b) => {
          const active = b.id === bank.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelectBank(b.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-white/25 bg-white/[0.1] text-white'
                  : 'border-white/[0.07] bg-[#191920] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" style={active ? { color: accentColor } : undefined} />
              <span>{b.name}</span>
            </button>
          );
        })}
        {workspace.banks.length > 1 && (
          <button
            type="button"
            onClick={() => onDeleteBank(bank.id)}
            aria-label={`Delete ${bank.name}`}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-white/[0.06] hover:text-rose-400 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {creatingBank && (
        <form
          onSubmit={handleCreateBankSubmit}
          className="mt-4 rounded-2xl border border-white/[0.08] bg-[#191920] p-4 space-y-3"
        >
          <h2 className="text-sm font-display font-semibold text-white">Create isolated memory bank</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={newBankName}
              onChange={(e) => setNewBankName(e.target.value)}
              placeholder="Bank name (e.g. Support Agent)"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
            <input
              type="text"
              value={newBankBg}
              onChange={(e) => setNewBankBg(e.target.value)}
              placeholder="Background / domain purpose"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!newBankName.trim()}
            className="min-h-[44px] rounded-xl px-5 text-sm font-medium text-white disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            Create bank
          </button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {/* 2-Column Workspace */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr] lg:items-start">
        {/* Left Sidebar: Disposition + Network Filters + Entity Graph */}
        <div className="space-y-4">
          {/* CARA Disposition Sliders */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4 space-y-3">
            <div>
              <h2 className="text-sm font-display font-semibold text-white">Disposition (CARA)</h2>
              <p className="text-[11px] text-zinc-500">Shapes how Reflect weighs facts, inferences & user tone.</p>
            </div>
            {(
              [
                { key: 'skepticism', label: 'Skepticism' },
                { key: 'literalism', label: 'Literalism' },
                { key: 'empathy', label: 'Empathy' },
              ] as Array<{ key: keyof HindsightDisposition; label: string }>
            ).map(({ key, label }) => (
              <label key={key} className="block">
                <div className="flex items-center justify-between text-xs text-zinc-300">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    {bank.disposition[key]}/5
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={bank.disposition[key]}
                  onChange={(e) =>
                    onUpdateDisposition(bank.id, { [key]: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-white cursor-pointer"
                  style={{ accentColor }}
                />
              </label>
            ))}
          </section>

          {/* 4 Memory Networks Filter */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <h2 className="text-sm font-display font-semibold text-white">Knowledge networks</h2>
            <div className="mt-3 space-y-1.5">
              <button
                type="button"
                onClick={() => setNetworkFilter('all')}
                className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-xs cursor-pointer ${
                  networkFilter === 'all' ? 'bg-white/[0.1] text-white' : 'text-zinc-400 hover:bg-white/[0.05]'
                }`}
              >
                <span>All networks</span>
                <span className="font-mono tabular-nums">{bank.facts.length}</span>
              </button>
              {NETWORK_ORDER.map((net) => {
                const active = networkFilter === net;
                return (
                  <button
                    key={net}
                    type="button"
                    onClick={() => setNetworkFilter(net)}
                    className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-left text-xs cursor-pointer ${
                      active ? 'bg-white/[0.1] text-white' : 'text-zinc-400 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="truncate">{NETWORK_META[net].label}</span>
                    <span className="font-mono tabular-nums">{counts[net]}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Entity Graph SVG */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Network className="h-4 w-4 text-zinc-400" />
                <h2 className="text-sm font-display font-semibold text-white">Entity graph</h2>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                {graph.nodes.length} nodes · {graph.edges.length} edges
              </span>
            </div>
            {graph.nodes.length === 0 ? (
              <p className="mt-4 text-center text-xs text-zinc-500">Retain facts to grow the graph.</p>
            ) : (
              <>
                <svg
                  viewBox="0 0 320 220"
                  className="mt-2 h-52 w-full rounded-2xl border border-white/[0.06] bg-[#09090B]"
                  role="img"
                  aria-label="Entity co-occurrence graph"
                >
                  {graph.edges.map((edge) => {
                    const a = graphPositions.get(edge.source);
                    const b = graphPositions.get(edge.target);
                    if (!a || !b) return null;
                    return (
                      <line
                        key={`${edge.source}-${edge.target}`}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="rgba(255,255,255,0.16)"
                        strokeWidth={Math.min(3, 0.8 + edge.weight * 0.6)}
                      />
                    );
                  })}
                  {graph.nodes.map((node) => {
                    const p = graphPositions.get(node.id);
                    if (!p) return null;
                    const r = Math.min(11, 5 + node.count * 1.6);
                    return (
                      <g
                        key={node.id}
                        className="cursor-pointer"
                        onClick={() => {
                          setRecallQuery(node.id);
                          setOpTab('recall');
                        }}
                      >
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={r}
                          fill={accentColor}
                          fillOpacity={0.85}
                        />
                        <text
                          x={p.x}
                          y={p.y + r + 11}
                          textAnchor="middle"
                          fontSize="9"
                          fill="#d4d4d8"
                        >
                          {node.id.slice(0, 14)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <p className="mt-2 text-[11px] text-zinc-500">Tap any entity node to run TEMPR Recall.</p>
              </>
            )}
          </section>
        </div>

        {/* Right Main Area: Retain / Recall / Reflect */}
        <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4 sm:p-5">
          <div
            role="tablist"
            aria-label="Hindsight operations"
            className="grid grid-cols-3 gap-1 rounded-xl bg-[#09090B] p-1"
          >
            {(
              [
                { id: 'retain', label: 'Retain', icon: Plus },
                { id: 'recall', label: 'Recall', icon: Search },
                { id: 'reflect', label: 'Reflect', icon: Sparkles },
              ] as Array<{ id: OpTab; label: string; icon: typeof Plus }>
            ).map(({ id, label, icon: Icon }) => {
              const active = opTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setOpTab(id)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                    active ? 'bg-white/[0.1] text-white' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" style={active ? { color: accentColor } : undefined} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* RETAIN */}
          {opTab === 'retain' && (
            <div className="mt-4 space-y-5">
              <form onSubmit={handleRetainSubmit} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#141419] p-4">
                <p className="text-xs font-medium text-zinc-200">
                  Ingest a note, conversation, or mistake — Hindsight extracts atomic facts, entities & networks.
                </p>
                <textarea
                  rows={3}
                  value={retainText}
                  onChange={(e) => setRetainText(e.target.value)}
                  placeholder="Paste text, user correction, or lesson learned…"
                  className="w-full rounded-xl border border-white/10 bg-[#191920] p-3 text-sm text-white focus:border-white/30 focus:outline-none"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={retainContext}
                    onChange={(e) => setRetainContext(e.target.value)}
                    placeholder="Context tag (optional, e.g. debug log)"
                    className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#191920] px-3.5 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={retaining || !retainText.trim()}
                    className="min-h-[44px] rounded-xl px-5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    {retaining ? 'Extracting…' : 'Retain facts'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RETAIN_SAMPLES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRetainText(s)}
                      className="min-h-[34px] rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[11px] text-zinc-400 hover:text-white cursor-pointer text-left"
                    >
                      Try sample
                    </button>
                  ))}
                </div>
              </form>

              <div className="space-y-2.5">
                {filteredFacts.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">No facts in this network yet.</p>
                ) : (
                  filteredFacts.map((fact) => (
                    <article
                      key={fact.id}
                      className="rounded-2xl border border-white/[0.07] bg-[#141419] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span>
                          {NETWORK_META[fact.network].short}
                          {fact.context ? ` · ${fact.context}` : ''}
                          {fact.network === 'opinion' ? ` · ${Math.round(fact.confidence * 100)}% conf` : ''}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={embeddingId === fact.id}
                            onClick={() => onEmbedFact(bank.id, fact)}
                            className="min-h-[32px] rounded-lg px-2 text-[11px] text-zinc-300 hover:bg-white/[0.07] cursor-pointer"
                          >
                            {embeddingId === fact.id
                              ? 'Indexing…'
                              : fact.embedding?.length
                              ? 'Embedded'
                              : 'Embed'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFact(bank.id, fact.id)}
                            aria-label="Delete fact"
                            className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.07] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-zinc-100">{fact.text}</p>
                      {fact.network === 'opinion' && (
                        <div className="mt-2 h-1 w-full max-w-[180px] overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.round(fact.confidence * 100)}%`, backgroundColor: accentColor }}
                          />
                        </div>
                      )}
                      {fact.entities.length > 0 && (
                        <p className="mt-2 text-[11px] text-zinc-500">
                          Entities: {fact.entities.join(', ')}
                        </p>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          )}

          {/* RECALL (TEMPR + RRF) */}
          {opTab === 'recall' && (
            <div className="mt-4 space-y-4">
              <form onSubmit={handleRecallSubmit} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#141419] p-4">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={recallQuery}
                    onChange={(e) => setRecallQuery(e.target.value)}
                    placeholder="Query (e.g. quota errors yesterday, voice trust)…"
                    className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#191920] px-3.5 text-sm text-white focus:border-white/30 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={recalling || !recallQuery.trim()}
                    className="min-h-[44px] rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    {recalling ? 'Embedding…' : 'Vector boost'}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3 text-xs text-zinc-400">
                  <span>Token budget: <strong className="font-mono tabular-nums text-zinc-200">{tokenBudget}</strong></span>
                  <input
                    type="range"
                    min={150}
                    max={2500}
                    step={50}
                    value={tokenBudget}
                    onChange={(e) => setTokenBudget(Number(e.target.value))}
                    className="w-40 cursor-pointer"
                    style={{ accentColor }}
                  />
                </div>
              </form>

              <div className="space-y-2.5">
                {recallHits.map(({ fact, channels, approxTokens }) => (
                  <article
                    key={fact.id}
                    className="rounded-2xl border border-white/[0.07] bg-[#141419] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-zinc-400">
                      <span>
                        {NETWORK_META[fact.network].short} · RRF {channels.rrfScore} · ~{approxTokens} tok
                      </span>
                      <span className="text-zinc-500">
                        S:{channels.semanticRank ? `#${channels.semanticRank}` : '—'} ·{' '}
                        B:{channels.bm25Rank ? `#${channels.bm25Rank}` : '—'} ·{' '}
                        G:{channels.graphRank ? `#${channels.graphRank}` : '—'} ·{' '}
                        T:{channels.temporalRank ? `#${channels.temporalRank}` : '—'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-100">{fact.text}</p>
                  </article>
                ))}
              </div>
            </div>
          )}

          {/* REFLECT (CARA) */}
          {opTab === 'reflect' && (
            <div className="mt-4 space-y-4">
              <form onSubmit={handleReflectSubmit} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#141419] p-4">
                <p className="text-xs text-zinc-400">
                  Synthesizes TEMPR-recalled facts using Disposition ({bank.disposition.skepticism}/5 skepticism ·{' '}
                  {bank.disposition.literalism}/5 literalism · {bank.disposition.empathy}/5 empathy).
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={reflectQuery}
                    onChange={(e) => setReflectQuery(e.target.value)}
                    placeholder="Ask a question to reflect across your memory bank…"
                    className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#191920] px-3.5 text-sm text-white focus:border-white/30 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={reflecting || !reflectQuery.trim()}
                    className="min-h-[44px] rounded-xl px-5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    {reflecting ? 'Reflecting…' : 'Reflect'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {REFLECT_SAMPLES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={reflecting}
                      onClick={() => onReflect(bank.id, q, NETWORK_ORDER)}
                      className="min-h-[34px] rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </form>

              <div className="space-y-3">
                {bank.reflections.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Run a reflection to synthesize insights and update opinions.
                  </p>
                ) : (
                  bank.reflections.map((ref) => (
                    <article
                      key={ref.id}
                      className="rounded-2xl border border-white/[0.08] bg-[#141419] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span className="truncate font-medium text-zinc-300">{ref.query}</span>
                        <span className="font-mono tabular-nums shrink-0">
                          {ref.citedIds.length} cited · {ref.opinionsUpdated} opinion(s)
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap">
                        {ref.answer}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>
                          Skepticism {ref.disposition.skepticism} · Literalism {ref.disposition.literalism} · Empathy {ref.disposition.empathy}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSpeakText(ref.answer)}
                          className="inline-flex min-h-[32px] items-center gap-1 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>Speak</span>
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
