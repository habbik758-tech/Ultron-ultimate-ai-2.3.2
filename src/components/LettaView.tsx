import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Brain,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  History,
  Lock,
  Moon,
  Plus,
  Search,
  Send,
  Trash2,
  Unlock,
  Upload,
  Volume2,
  Wrench,
} from 'lucide-react';
import {
  estimateContextUsage,
  exportAgentFile,
  normalizeBlockLabel,
  searchArchivalMemory,
  searchRecallMessages,
  type ArchivalPassage,
  type LettaAgent,
  type LettaToolDef,
  type LettaWorkspaceState,
  type McpServerConfig,
  type MemoryBlock,
} from '../lib/lettaEngine';

type InspectorTab = 'blocks' | 'archival' | 'recall' | 'tools';

interface LettaViewProps {
  workspace: LettaWorkspaceState;
  sending: boolean;
  sleeping: boolean;
  embeddingId: string | null;
  error: string | null;
  accentColor: string;
  onSelectAgent: (agentId: string) => void;
  onCreateAgent: (payload: {
    name: string;
    description: string;
    personaText: string;
    humanText?: string;
  }) => void;
  onDeleteAgent: (agentId: string) => void;
  onSendMessage: (agentId: string, text: string) => void;
  onRunSleepTime: (agentId: string) => void;
  onUpdateBlock: (agentId: string, blockId: string, patch: Partial<MemoryBlock>) => void;
  onAddBlock: (agentId: string, label: string, description: string, value: string, limitChars: number) => void;
  onDeleteBlock: (agentId: string, blockId: string) => void;
  onAddArchival: (agentId: string, text: string, tags: string[]) => void;
  onDeleteArchival: (agentId: string, passageId: string) => void;
  onEmbedArchival: (agentId: string, passage: ArchivalPassage) => void;
  onToggleTool: (agentId: string, toolId: string) => void;
  onAddCustomTool: (agentId: string, tool: Omit<LettaToolDef, 'id' | 'builtIn' | 'enabled'>) => void;
  onDeleteTool: (agentId: string, toolId: string) => void;
  onAddMcpServer: (agentId: string, server: Omit<McpServerConfig, 'id' | 'enabled'>) => void;
  onToggleMcpServer: (agentId: string, serverId: string) => void;
  onDeleteMcpServer: (agentId: string, serverId: string) => void;
  onImportAgentFile: (rawJson: string) => void;
  onToggleSleepAuto: (agentId: string) => void;
  onSpeakText: (text: string) => void;
}

const QUICK_PROMPTS = [
  'Remember that I live in Delhi and prefer short Hinglish replies.',
  'Search archival memory for Agent File (.af) format.',
  'Save a note in archival about my OpenUltron voice assistant project.',
  'What is currently stored in your Core Memory blocks?',
];

export function LettaView({
  workspace,
  sending,
  sleeping,
  embeddingId,
  error,
  accentColor,
  onSelectAgent,
  onCreateAgent,
  onDeleteAgent,
  onSendMessage,
  onRunSleepTime,
  onUpdateBlock,
  onAddBlock,
  onDeleteBlock,
  onAddArchival,
  onDeleteArchival,
  onEmbedArchival,
  onToggleTool,
  onAddCustomTool,
  onDeleteTool,
  onAddMcpServer,
  onToggleMcpServer,
  onDeleteMcpServer,
  onImportAgentFile,
  onToggleSleepAuto,
  onSpeakText,
}: LettaViewProps) {
  const activeAgent: LettaAgent =
    workspace.agents.find((a) => a.id === workspace.activeAgentId) ?? workspace.agents[0];

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('blocks');
  const [chatInput, setChatInput] = useState('');
  const [expandedThoughtIds, setExpandedThoughtIds] = useState<Record<string, boolean>>({});
  const [creatingAgent, setCreatingAgent] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentPersona, setNewAgentPersona] = useState('');

  // Block form
  const [addingBlock, setAddingBlock] = useState(false);
  const [blockLabel, setBlockLabel] = useState('');
  const [blockDesc, setBlockDesc] = useState('');
  const [blockVal, setBlockVal] = useState('');
  const [blockLimit, setBlockLimit] = useState('1000');

  // Archival state
  const [archQuery, setArchQuery] = useState('');
  const [newArchText, setNewArchText] = useState('');
  const [newArchTags, setNewArchTags] = useState('');

  // Recall search state
  const [recallQuery, setRecallQuery] = useState('');

  // Custom tool / MCP state
  const [toolName, setToolName] = useState('');
  const [toolDesc, setToolDesc] = useState('');
  const [toolHint, setToolHint] = useState('{ input }');
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'stdio' | 'sse' | 'http'>('sse');
  const [mcpEndpoint, setMcpEndpoint] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const usage = useMemo(() => estimateContextUsage(activeAgent), [activeAgent]);

  const archivalResults = useMemo(
    () =>
      searchArchivalMemory(activeAgent.archivalMemory, archQuery, {
        topK: 20,
      }),
    [activeAgent.archivalMemory, archQuery]
  );

  const recallResults = useMemo(
    () => searchRecallMessages(activeAgent.recallMessages, recallQuery, 24),
    [activeAgent.recallMessages, recallQuery]
  );

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || sending) return;
    onSendMessage(activeAgent.id, trimmed);
    setChatInput('');
  };

  const handleExportAf = () => {
    const content = exportAgentFile(activeAgent);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = normalizeBlockLabel(activeAgent.name) || 'letta_agent';
    a.href = url;
    a.download = `${safeName}.af`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportAgentFile(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateAgentSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim()) return;
    onCreateAgent({
      name: newAgentName.trim(),
      description: newAgentDesc.trim(),
      personaText: newAgentPersona.trim(),
    });
    setNewAgentName('');
    setNewAgentDesc('');
    setNewAgentPersona('');
    setCreatingAgent(false);
  };

  const handleAddBlockSubmit = (e: FormEvent) => {
    e.preventDefault();
    const label = normalizeBlockLabel(blockLabel);
    if (!label) return;
    onAddBlock(
      activeAgent.id,
      label,
      blockDesc.trim() || 'Custom core memory block.',
      blockVal.trim(),
      Math.max(200, Math.min(4000, Number(blockLimit) || 1000))
    );
    setBlockLabel('');
    setBlockDesc('');
    setBlockVal('');
    setAddingBlock(false);
  };

  const handleAddArchivalSubmit = (e: FormEvent) => {
    e.preventDefault();
    const txt = newArchText.trim();
    if (!txt) return;
    const tags = newArchTags
      .split(',')
      .map((t) => normalizeBlockLabel(t))
      .filter(Boolean)
      .slice(0, 6);
    onAddArchival(activeAgent.id, txt, tags);
    setNewArchText('');
    setNewArchTags('');
  };

  const handleAddToolSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeBlockLabel(toolName);
    if (!clean || !toolDesc.trim()) return;
    onAddCustomTool(activeAgent.id, {
      name: clean,
      description: toolDesc.trim(),
      parametersHint: toolHint.trim() || '{ input }',
    });
    setToolName('');
    setToolDesc('');
    setToolHint('{ input }');
  };

  const handleAddMcpSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim() || !mcpEndpoint.trim()) return;
    onAddMcpServer(activeAgent.id, {
      name: mcpName.trim(),
      transport: mcpTransport,
      endpoint: mcpEndpoint.trim(),
    });
    setMcpName('');
    setMcpEndpoint('');
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:py-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".af,.json,application/json"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header & Actions */}
      <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-xl font-display font-semibold text-white">Letta OS</h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Stateful MemGPT agents · {activeAgent.coreMemory.length} core blocks ·{' '}
            {activeAgent.archivalMemory.length} archival · {activeAgent.recallMessages.length} recall
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sleeping || activeAgent.recallMessages.length === 0}
            onClick={() => onRunSleepTime(activeAgent.id)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Moon className="h-3.5 w-3.5" style={{ color: accentColor }} />
            <span>{sleeping ? 'Consolidating…' : 'Sleep-time sync'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportAf}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export .af</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import .af</span>
          </button>
          <button
            type="button"
            onClick={() => setCreatingAgent((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            <Plus className="h-4 w-4" />
            <span>{creatingAgent ? 'Close' : 'New agent'}</span>
          </button>
        </div>
      </div>

      {/* Agent Switcher Strip & Context RAM Meter */}
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 ultron-scroll">
          {workspace.agents.map((agent) => {
            const active = agent.id === activeAgent.id;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => onSelectAgent(agent.id)}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-white/25 bg-white/[0.1] text-white'
                    : 'border-white/[0.07] bg-[#191920] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Brain className="h-3.5 w-3.5" style={active ? { color: accentColor } : undefined} />
                <span>{agent.name}</span>
              </button>
            );
          })}
          {workspace.agents.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteAgent(activeAgent.id)}
              aria-label={`Delete ${activeAgent.name}`}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-white/[0.06] hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#191920] px-3.5 py-2.5 lg:min-w-[300px]">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Context window</span>
              <span className="font-mono tabular-nums text-zinc-200">
                {usage.approxTokens} tok · {usage.usedPct}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${usage.usedPct}%`,
                  backgroundColor: usage.usedPct > 85 ? '#f43f5e' : accentColor,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Create New Stateful Agent Form */}
      {creatingAgent && (
        <form
          onSubmit={handleCreateAgentSubmit}
          className="mt-4 rounded-2xl border border-white/[0.08] bg-[#191920] p-4 space-y-3"
        >
          <h2 className="text-sm font-display font-semibold text-white">Create stateful agent</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={newAgentName}
              onChange={(e) => setNewAgentName(e.target.value)}
              placeholder="Agent name (e.g. Coding Mentor)"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
            <input
              type="text"
              value={newAgentDesc}
              onChange={(e) => setNewAgentDesc(e.target.value)}
              placeholder="Short description"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
          </div>
          <textarea
            rows={2}
            value={newAgentPersona}
            onChange={(e) => setNewAgentPersona(e.target.value)}
            placeholder="Initial persona block (identity, tone, memory rules)…"
            className="w-full rounded-xl border border-white/12 bg-[#141419] p-3 text-sm text-white focus:border-white/35 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newAgentName.trim()}
            className="min-h-[44px] rounded-xl px-5 text-sm font-medium text-white disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            Create agent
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

      {/* Main 2-Column Workspace */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr] lg:items-start">
        {/* Left Panel: Tiered Memory & Tools Inspector */}
        <section className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4">
          <div
            className="grid grid-cols-4 gap-1 rounded-xl bg-[#09090B] p-1"
            role="tablist"
            aria-label="Memory inspector"
          >
            {(
              [
                { id: 'blocks', label: 'Blocks', icon: Brain },
                { id: 'archival', label: 'Archival', icon: Database },
                { id: 'recall', label: 'Recall', icon: History },
                { id: 'tools', label: 'Tools', icon: Wrench },
              ] as Array<{ id: InspectorTab; label: string; icon: typeof Brain }>
            ).map(({ id, label, icon: Icon }) => {
              const active = inspectorTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setInspectorTab(id)}
                  className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-white/[0.1] text-white' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" style={active ? { color: accentColor } : undefined} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* CORE MEMORY BLOCKS */}
          {inspectorTab === 'blocks' && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-300">Core memory (in context)</p>
                <button
                  type="button"
                  onClick={() => setAddingBlock((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{addingBlock ? 'Cancel' : 'Add block'}</span>
                </button>
              </div>

              {addingBlock && (
                <form onSubmit={handleAddBlockSubmit} className="space-y-2 rounded-xl border border-white/[0.08] bg-[#141419] p-3">
                  <div className="grid grid-cols-[1fr_92px] gap-2">
                    <input
                      type="text"
                      value={blockLabel}
                      onChange={(e) => setBlockLabel(e.target.value)}
                      placeholder="label (e.g. project)"
                      className="min-h-[40px] rounded-lg border border-white/10 bg-[#191920] px-2.5 text-xs text-white focus:outline-none"
                    />
                    <input
                      type="number"
                      min={200}
                      max={4000}
                      value={blockLimit}
                      onChange={(e) => setBlockLimit(e.target.value)}
                      aria-label="Character limit"
                      className="min-h-[40px] rounded-lg border border-white/10 bg-[#191920] px-2 text-xs text-white font-mono tabular-nums focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={blockDesc}
                    onChange={(e) => setBlockDesc(e.target.value)}
                    placeholder="What belongs in this block?"
                    className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#191920] px-2.5 text-xs text-white focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={blockVal}
                    onChange={(e) => setBlockVal(e.target.value)}
                    placeholder="Initial content…"
                    className="w-full rounded-lg border border-white/10 bg-[#191920] p-2.5 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!normalizeBlockLabel(blockLabel)}
                    className="min-h-[40px] w-full rounded-lg text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    Save block
                  </button>
                </form>
              )}

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5 ultron-scroll">
                {activeAgent.coreMemory.map((block) => (
                  <div
                    key={block.id}
                    className="rounded-xl border border-white/[0.08] bg-[#141419] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold font-mono text-white truncate">
                          {block.label}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                          {block.value.length}/{block.limitChars} chars · {block.readOnly ? 'Read-only' : 'Editable'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBlock(activeAgent.id, block.id, { readOnly: !block.readOnly })
                          }
                          aria-label={block.readOnly ? `Unlock ${block.label}` : `Lock ${block.label}`}
                          title={block.readOnly ? 'Unlock block' : 'Lock read-only'}
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                        >
                          {block.readOnly ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                        {activeAgent.coreMemory.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteBlock(activeAgent.id, block.id)}
                            aria-label={`Delete ${block.label}`}
                            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.07] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">{block.description}</p>
                    <textarea
                      rows={3}
                      value={block.value}
                      readOnly={block.readOnly}
                      maxLength={block.limitChars}
                      onChange={(e) =>
                        onUpdateBlock(activeAgent.id, block.id, {
                          value: e.target.value,
                          updatedAt: Date.now(),
                        })
                      }
                      aria-label={`${block.label} memory content`}
                      className={`mt-2 w-full rounded-lg border border-white/[0.07] bg-[#191920] p-2.5 text-xs leading-relaxed focus:outline-none ${
                        block.readOnly ? 'text-zinc-400 cursor-not-allowed' : 'text-zinc-100 focus:border-white/30'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ARCHIVAL MEMORY */}
          {inspectorTab === 'archival' && (
            <div className="mt-4 space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={archQuery}
                  onChange={(e) => setArchQuery(e.target.value)}
                  placeholder="Search archival passages…"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#141419] pl-9 pr-3 text-xs text-white focus:border-white/30 focus:outline-none"
                />
              </div>

              <form onSubmit={handleAddArchivalSubmit} className="space-y-2 rounded-xl border border-white/[0.08] bg-[#141419] p-3">
                <textarea
                  rows={2}
                  value={newArchText}
                  onChange={(e) => setNewArchText(e.target.value)}
                  placeholder="Insert long-term knowledge passage…"
                  className="w-full rounded-lg border border-white/10 bg-[#191920] p-2.5 text-xs text-white focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newArchTags}
                    onChange={(e) => setNewArchTags(e.target.value)}
                    placeholder="tags (comma separated)"
                    className="min-h-[40px] flex-1 rounded-lg border border-white/10 bg-[#191920] px-2.5 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newArchText.trim()}
                    className="min-h-[40px] rounded-lg px-3.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    Insert
                  </button>
                </div>
              </form>

              <div className="space-y-2 max-h-[430px] overflow-y-auto pr-0.5 ultron-scroll">
                {archivalResults.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">No archival passages found.</p>
                ) : (
                  archivalResults.map(({ passage, score, mode }) => (
                    <article
                      key={passage.id}
                      className="rounded-xl border border-white/[0.07] bg-[#141419] p-3"
                    >
                      <p className="text-xs leading-relaxed text-zinc-200">{passage.text}</p>
                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span className="truncate">
                          {passage.source ?? 'user'}
                          {passage.tags.length > 0 ? ` · ${passage.tags.join(', ')}` : ''}
                          {archQuery.trim() ? ` · ${mode} ${score}` : ''}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={embeddingId === passage.id}
                            onClick={() => onEmbedArchival(activeAgent.id, passage)}
                            className="min-h-[32px] rounded-lg px-2 text-[11px] text-zinc-300 hover:bg-white/[0.07] cursor-pointer"
                          >
                            {embeddingId === passage.id
                              ? 'Indexing…'
                              : passage.embedding?.length
                              ? 'Embedded'
                              : 'Embed'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteArchival(activeAgent.id, passage.id)}
                            aria-label="Delete passage"
                            className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.07] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          )}

          {/* RECALL MEMORY */}
          {inspectorTab === 'recall' && (
            <div className="mt-4 space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={recallQuery}
                  onChange={(e) => setRecallQuery(e.target.value)}
                  placeholder="Search conversation history…"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#141419] pl-9 pr-3 text-xs text-white focus:border-white/30 focus:outline-none"
                />
              </div>

              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-0.5 ultron-scroll">
                {recallResults.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">No matching recall entries.</p>
                ) : (
                  recallResults.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-white/[0.07] bg-[#141419] p-3"
                    >
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span className="capitalize font-medium text-zinc-300">{msg.role}</span>
                        <span className="font-mono tabular-nums">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-200 line-clamp-4">
                        {msg.text}
                      </p>
                      {msg.toolTraces && msg.toolTraces.length > 0 && (
                        <p className="mt-1 text-[11px] text-zinc-500">
                          {msg.toolTraces.map((t) => t.name).join(' · ')}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TOOLS, SLEEP-TIME & MCP */}
          {inspectorTab === 'tools' && (
            <div className="mt-4 space-y-4 max-h-[560px] overflow-y-auto pr-0.5 ultron-scroll">
              <div className="rounded-xl border border-white/[0.08] bg-[#141419] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-white">Auto sleep-time sync</p>
                    <p className="text-[11px] text-zinc-500">
                      Every {activeAgent.sleepTime.autoEveryTurns} turns · {activeAgent.sleepTime.runsCount} runs
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSleepAuto(activeAgent.id)}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-medium cursor-pointer ${
                      activeAgent.sleepTime.enabled
                        ? 'text-white'
                        : 'border border-white/12 bg-white/[0.04] text-zinc-400'
                    }`}
                    style={activeAgent.sleepTime.enabled ? { backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' } : undefined}
                  >
                    {activeAgent.sleepTime.enabled ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-zinc-300">Agent tools</p>
                <div className="space-y-1.5">
                  {activeAgent.tools.map((tool) => (
                    <div
                      key={tool.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#141419] p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-white truncate">{tool.name}</p>
                        <p className="text-[11px] text-zinc-500">{tool.description}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleTool(activeAgent.id, tool.id)}
                          className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-medium cursor-pointer ${
                            tool.enabled
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-white/[0.05] text-zinc-500'
                          }`}
                        >
                          {tool.enabled ? 'On' : 'Off'}
                        </button>
                        {!tool.builtIn && (
                          <button
                            type="button"
                            onClick={() => onDeleteTool(activeAgent.id, tool.id)}
                            aria-label={`Remove ${tool.name}`}
                            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-zinc-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddToolSubmit} className="mt-2.5 space-y-2 rounded-xl border border-white/[0.07] bg-[#141419] p-2.5">
                  <p className="text-[11px] font-medium text-zinc-400">Register custom tool schema</p>
                  <input
                    type="text"
                    value={toolName}
                    onChange={(e) => setToolName(e.target.value)}
                    placeholder="tool_name (e.g. fetch_weather)"
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-[#191920] px-2.5 text-xs text-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={toolDesc}
                    onChange={(e) => setToolDesc(e.target.value)}
                    placeholder="Description for the agent"
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-[#191920] px-2.5 text-xs text-white focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={toolHint}
                      onChange={(e) => setToolHint(e.target.value)}
                      placeholder="{ city }"
                      className="min-h-[38px] flex-1 rounded-lg border border-white/10 bg-[#191920] px-2.5 font-mono text-xs text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!toolName.trim() || !toolDesc.trim()}
                      className="min-h-[38px] rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                    >
                      Add
                    </button>
                  </div>
                </form>
              </div>

              <div>
                <p className="mb-1 text-xs font-medium text-zinc-300">MCP servers (.af config)</p>
                <p className="mb-2 text-[11px] text-zinc-500">
                  Saved in local state and exported inside .af files. Live stdio/SSE MCP transport runs on desktop Letta servers.
                </p>
                <div className="space-y-1.5">
                  {activeAgent.mcpServers.map((srv) => (
                    <div
                      key={srv.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#141419] p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {srv.name} · <span className="font-mono text-zinc-400">{srv.transport}</span>
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500 truncate">{srv.endpoint}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleMcpServer(activeAgent.id, srv.id)}
                          className={`min-h-[32px] rounded-lg px-2 text-[11px] cursor-pointer ${
                            srv.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.05] text-zinc-500'
                          }`}
                        >
                          {srv.enabled ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMcpServer(activeAgent.id, srv.id)}
                          aria-label={`Remove ${srv.name}`}
                          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-zinc-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddMcpSubmit} className="mt-2 space-y-2 rounded-xl border border-white/[0.07] bg-[#141419] p-2.5">
                  <div className="grid grid-cols-[1fr_92px] gap-2">
                    <input
                      type="text"
                      value={mcpName}
                      onChange={(e) => setMcpName(e.target.value)}
                      placeholder="Server name"
                      className="min-h-[38px] rounded-lg border border-white/10 bg-[#191920] px-2.5 text-xs text-white focus:outline-none"
                    />
                    <select
                      value={mcpTransport}
                      onChange={(e) => setMcpTransport(e.target.value as 'stdio' | 'sse' | 'http')}
                      aria-label="MCP transport"
                      className="min-h-[38px] rounded-lg border border-white/10 bg-[#191920] px-2 text-xs text-white focus:outline-none"
                    >
                      <option value="sse">sse</option>
                      <option value="http">http</option>
                      <option value="stdio">stdio</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={mcpEndpoint}
                      onChange={(e) => setMcpEndpoint(e.target.value)}
                      placeholder="https://… or command"
                      className="min-h-[38px] flex-1 rounded-lg border border-white/10 bg-[#191920] px-2.5 text-xs text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!mcpName.trim() || !mcpEndpoint.trim()}
                      className="min-h-[38px] rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                    >
                      Save
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>

        {/* Right Panel: Live Stateful Agent Loop & Heartbeats */}
        <section className="flex min-h-[540px] flex-col rounded-3xl border border-white/[0.08] bg-[#191920] overflow-hidden">
          <div className="border-b border-white/[0.07] px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-display font-semibold text-white truncate">
                  {activeAgent.name}
                </h2>
                <p className="text-xs text-zinc-400 truncate">{activeAgent.description}</p>
              </div>
              <p className="text-[11px] text-zinc-500 font-mono tabular-nums whitespace-nowrap">
                Sleep in {Math.max(0, activeAgent.sleepTime.autoEveryTurns - activeAgent.turnsSinceSleep)} turn(s)
              </p>
            </div>
            {activeAgent.sleepTime.lastSummary && (
              <p className="mt-2 rounded-lg border border-white/[0.06] bg-[#141419] px-3 py-1.5 text-[11px] text-zinc-400">
                Last sleep-time sync: {activeAgent.sleepTime.lastSummary}
              </p>
            )}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 max-h-[540px] ultron-scroll">
            {activeAgent.recallMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const showThought = Boolean(expandedThoughtIds[msg.id]);
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  {!isUser && msg.innerMonologue && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedThoughtIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                      }
                      className="mb-1.5 inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      {showThought ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      <span>Inner monologue</span>
                    </button>
                  )}

                  {!isUser && msg.innerMonologue && showThought && (
                    <div className="mb-2 max-w-[92%] rounded-xl border border-white/[0.07] bg-[#09090B] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-400 whitespace-pre-wrap">
                      {msg.innerMonologue}
                    </div>
                  )}

                  {!isUser && msg.toolTraces && msg.toolTraces.length > 0 && (
                    <div className="mb-2 w-full max-w-[92%] space-y-1.5">
                      {msg.toolTraces.map((trace) => (
                        <div
                          key={trace.id}
                          className="rounded-xl border border-white/[0.07] bg-[#141419] px-3 py-2 text-[11px]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-medium text-zinc-200">
                              Step {trace.stepIndex} · {trace.name}
                              {trace.heartbeat ? ' · heartbeat' : ''}
                            </span>
                            <span className={trace.ok ? 'text-emerald-400' : 'text-rose-400'}>
                              {trace.ok ? 'OK' : 'Error'}
                            </span>
                          </div>
                          <p className="mt-1 text-zinc-400 break-words">{trace.result}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'text-white'
                        : 'border border-white/[0.08] bg-[#16161F] text-zinc-100'
                    }`}
                    style={isUser ? { backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' } : undefined}
                  >
                    {msg.text}
                  </div>

                  {!isUser && (
                    <div className="mt-1 flex items-center gap-3 px-1 text-[11px] text-zinc-500">
                      <span>
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {msg.modelUsed ? ` · ${msg.modelUsed}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSpeakText(msg.text)}
                        className="inline-flex min-h-[32px] items-center gap-1 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Speak</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div className="text-xs text-zinc-400">
                Running agent loop & memory tools…
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.07] bg-[#0D0D13] p-3.5 space-y-2.5">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 ultron-scroll">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => onSendMessage(activeAgent.id, q)}
                  className="min-h-[36px] shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-[11px] text-zinc-300 hover:bg-white/[0.08] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  {q}
                </button>
              ))}
            </div>

            <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Message ${activeAgent.name}…`}
                disabled={sending}
                className="min-h-[46px] flex-1 rounded-xl border border-white/12 bg-[#14141C] px-4 text-sm text-white focus:border-white/35 focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={sending || !chatInput.trim()}
                aria-label="Send message"
                className="flex min-h-[46px] min-w-[46px] items-center justify-center rounded-xl text-white disabled:opacity-40 cursor-pointer shrink-0"
                style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
