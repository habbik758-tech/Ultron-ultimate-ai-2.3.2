import { useMemo, useState, type FormEvent } from 'react';
import {
  Brain,
  CalendarClock,
  Download,
  FastForward,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  exportTownSnapshot,
  formatClockShort,
  formatSimTime,
  getActivePlanBlock,
  getLocationName,
  retrieveTownMemories,
  shouldReflect,
  SMALLVILLE_LOCATIONS,
  type TownAgent,
  type TownLocation,
  type TownMemoryKind,
  type TownWorldState,
} from '../lib/generativeAgents';

type InspectorTab = 'overview' | 'memory' | 'plan' | 'dialogue';

interface TownViewProps {
  world: TownWorldState;
  stepping: boolean;
  reflecting: boolean;
  planning: boolean;
  interviewing: boolean;
  autoRunning: boolean;
  error: string | null;
  accentColor: string;
  onStep: () => void;
  onToggleAutoRun: () => void;
  onReset: () => void;
  onInjectEvent: (locationId: string, text: string) => void;
  onTriggerReflect: (agentId: string) => void;
  onGeneratePlan: (agentId: string) => void;
  onAddObservation: (agentId: string, text: string, importance: number) => void;
  onInterviewAgent: (agentId: string, question: string) => void;
  onAddAgent: (agent: {
    name: string;
    role: string;
    traits: string;
    bio: string;
    homeLocationId: string;
    initialMemory: string;
  }) => void;
  onSpeakText: (text: string) => void;
}

const LOCATION_STYLE: Record<TownLocation['kind'], { fill: string; stroke: string }> = {
  cafe: { fill: '#1e1615', stroke: 'rgba(255,93,71,0.38)' },
  library: { fill: '#161622', stroke: 'rgba(167,139,250,0.34)' },
  studio: { fill: '#131b24', stroke: 'rgba(56,189,248,0.34)' },
  park: { fill: '#111d18', stroke: 'rgba(52,211,153,0.34)' },
  home: { fill: '#16161d', stroke: 'rgba(255,255,255,0.16)' },
  market: { fill: '#1c1914', stroke: 'rgba(251,191,36,0.34)' },
};

const CUSTOM_COLORS = ['#34d399', '#fbbf24', '#fb7185', '#60a5fa', '#c084fc'];

export function TownView({
  world,
  stepping,
  reflecting,
  planning,
  interviewing,
  autoRunning,
  error,
  accentColor,
  onStep,
  onToggleAutoRun,
  onReset,
  onInjectEvent,
  onTriggerReflect,
  onGeneratePlan,
  onAddObservation,
  onInterviewAgent,
  onAddAgent,
  onSpeakText,
}: TownViewProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<string>(world.agents[0]?.id ?? 'isabella');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overview');
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | TownMemoryKind>('all');
  const [eventText, setEventText] = useState('');
  const [eventLoc, setEventLoc] = useState('hobbs_cafe');
  const [obsText, setObsText] = useState('');
  const [obsImp, setObsImp] = useState(6);
  const [question, setQuestion] = useState('');
  const [addingAgent, setAddingAgent] = useState(false);

  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newTraits, setNewTraits] = useState('curious, warm, inventive');
  const [newBio, setNewBio] = useState('');
  const [newHome, setNewHome] = useState('studio');
  const [newMemory, setNewMemory] = useState('');

  const selectedAgent: TownAgent = useMemo(
    () => world.agents.find((a) => a.id === selectedAgentId) ?? world.agents[0],
    [world.agents, selectedAgentId]
  );

  const scoredMemories = useMemo(() => {
    if (!selectedAgent) return [];
    const base =
      kindFilter === 'all'
        ? selectedAgent.memories
        : selectedAgent.memories.filter((m) => m.kind === kindFilter);
    return retrieveTownMemories(base, query.trim(), world.simTimeMin, { topK: 40 });
  }, [selectedAgent, kindFilter, query, world.simTimeMin]);

  const activeBlock = selectedAgent ? getActivePlanBlock(selectedAgent, world.simTimeMin) : null;

  const agentDialogue = useMemo(() => {
    if (!selectedAgent) return [];
    return world.dialogue
      .filter((d) => d.speakerId === selectedAgent.id || d.listenerId === selectedAgent.id)
      .slice(-20)
      .reverse();
  }, [world.dialogue, selectedAgent]);

  // Compute map coordinates for each agent with slight offset when multiple agents share a location
  const agentPositions = useMemo(() => {
    const counts = new Map<string, number>();
    return world.agents.map((agent) => {
      const loc =
        SMALLVILLE_LOCATIONS.find((l) => l.id === agent.currentLocationId) ?? SMALLVILLE_LOCATIONS[0];
      const idx = counts.get(loc.id) ?? 0;
      counts.set(loc.id, idx + 1);
      const offsetX = idx === 0 ? 0 : idx % 2 === 1 ? -6.5 : 6.5;
      const offsetY = idx < 2 ? 0 : 6;
      return {
        agent,
        x: Math.max(loc.x + 5, Math.min(loc.x + loc.w - 5, loc.x + loc.w / 2 + offsetX)),
        y: Math.max(loc.y + 8, Math.min(loc.y + loc.h - 5, loc.y + loc.h / 2 + 2 + offsetY)),
      };
    });
  }, [world.agents]);

  const handleEventSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!eventText.trim()) return;
    onInjectEvent(eventLoc, eventText.trim());
    setEventText('');
  };

  const handleObsSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!obsText.trim() || !selectedAgent) return;
    onAddObservation(selectedAgent.id, obsText.trim(), obsImp);
    setObsText('');
  };

  const handleInterviewSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !selectedAgent) return;
    onInterviewAgent(selectedAgent.id, question.trim());
    setQuestion('');
  };

  const handleCreateAgent = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRole.trim()) return;
    onAddAgent({
      name: newName.trim(),
      role: newRole.trim(),
      traits: newTraits.trim() || 'curious, thoughtful',
      bio: newBio.trim() || `${newName.trim()} is a resident of Smallville.`,
      homeLocationId: newHome,
      initialMemory: newMemory.trim() || `Recently moved into ${getLocationName(newHome)} and eager to meet neighbors.`,
    });
    setNewName('');
    setNewRole('');
    setNewBio('');
    setNewMemory('');
    setAddingAgent(false);
  };

  const handleExport = () => {
    const blob = new Blob([exportTownSnapshot(world)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smallville-day${Math.floor(world.simTimeMin / 1440) + 1}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!selectedAgent) return null;

  const reflectReady = shouldReflect(selectedAgent);
  const reflectPct = Math.min(
    100,
    Math.round((selectedAgent.pendingImportance / Math.max(1, selectedAgent.reflectionThreshold)) * 100)
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 lg:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl font-display font-semibold text-white">Smallville town</h1>
          <p className="mt-0.5 text-xs text-zinc-400 font-mono">
            {formatSimTime(world.simTimeMin)} · Tick {world.tickCount} · {world.agents.length} agents ·{' '}
            {world.agents.reduce((s, a) => s + a.memories.length, 0)} memories
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={stepping}
            onClick={onStep}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            <FastForward className="h-3.5 w-3.5" />
            <span>{stepping ? 'Stepping…' : 'Step +30m'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoRun}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            {autoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{autoRunning ? 'Pause' : 'Auto-run'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAddingAgent((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.09] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add resident</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            aria-label="Export town snapshot JSON"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-white cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Reset Smallville town"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-rose-300 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Add Resident Form */}
      {addingAgent && (
        <form
          onSubmit={handleCreateAgent}
          className="mt-5 rounded-3xl border border-white/[0.08] bg-[#191920] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-white">Add generative resident</h2>
            <button
              type="button"
              onClick={() => setAddingAgent(false)}
              aria-label="Close form"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name (e.g. Arjun Mehta)"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
            <input
              type="text"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="Role (e.g. Architect)"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
            <select
              value={newHome}
              onChange={(e) => setNewHome(e.target.value)}
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3 text-sm text-white focus:border-white/35 focus:outline-none"
            >
              {SMALLVILLE_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  Start at {loc.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={newTraits}
              onChange={(e) => setNewTraits(e.target.value)}
              placeholder="Traits (comma separated)"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
            <input
              type="text"
              value={newBio}
              onChange={(e) => setNewBio(e.target.value)}
              placeholder="Short bio"
              className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={newMemory}
            onChange={(e) => setNewMemory(e.target.value)}
            placeholder="Initial seed memory (e.g. Excited to sketch the new park pavilion.)"
            className="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white focus:border-white/35 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim() || !newRole.trim()}
            className="min-h-[44px] rounded-xl px-5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
          >
            Add to Smallville
          </button>
        </form>
      )}

      {/* Main 2-Column Workspace */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left: Interactive Smallville Map + Event Injector */}
        <section className="lg:col-span-6 space-y-4">
          <div className="rounded-3xl border border-white/[0.08] bg-[#191920] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-3">
              <div>
                <h2 className="text-sm font-display font-semibold text-white">Town map</h2>
                <p className="text-xs text-zinc-400">
                  Select a resident to inspect memories, reflections, and daily plan
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500">7 locations</span>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#09090B] aspect-[16/11]">
              <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label="Smallville town map">
                {/* Walkways / Roads */}
                <path
                  d="M0 40 L100 40 M0 68 L100 68 M36 0 L36 100 M66 0 L66 100"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1.4"
                  strokeDasharray="2 2"
                  fill="none"
                />
                {/* Pond inside Oak Hill Park */}
                <ellipse cx="55" cy="57" rx="5.5" ry="3.2" fill="rgba(56,189,248,0.16)" stroke="rgba(56,189,248,0.3)" strokeWidth="0.35" />

                {/* Locations */}
                {SMALLVILLE_LOCATIONS.map((loc) => {
                  const st = LOCATION_STYLE[loc.kind];
                  return (
                    <g key={loc.id}>
                      <rect
                        x={loc.x}
                        y={loc.y}
                        width={loc.w}
                        height={loc.h}
                        rx="2.6"
                        fill={st.fill}
                        stroke={st.stroke}
                        strokeWidth="0.45"
                      />
                      <text
                        x={loc.x + loc.w / 2}
                        y={loc.y + 5.2}
                        textAnchor="middle"
                        fill="rgba(244,244,246,0.82)"
                        fontSize="2.8"
                        fontWeight="600"
                      >
                        {loc.shortLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Residents */}
                {agentPositions.map(({ agent, x, y }, idx) => {
                  const active = agent.id === selectedAgent.id;
                  const initials = agent.name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  const color = agent.color || CUSTOM_COLORS[idx % CUSTOM_COLORS.length];
                  return (
                    <g
                      key={agent.id}
                      transform={`translate(${x} ${y})`}
                      className="cursor-pointer transition-transform duration-500"
                      onClick={() => setSelectedAgentId(agent.id)}
                    >
                      {active && (
                        <circle
                          r="6.2"
                          fill="none"
                          stroke={color}
                          strokeWidth="0.65"
                          opacity="0.85"
                        />
                      )}
                      <circle r="4.6" fill="#0A0A0D" stroke={color} strokeWidth="0.95" />
                      <text
                        y="1.2"
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="2.9"
                        fontWeight="700"
                      >
                        {initials}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Resident selector row */}
            <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {world.agents.map((agent) => {
                const active = agent.id === selectedAgent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => setSelectedAgentId(agent.id)}
                    className={`flex min-h-[54px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-white/30 bg-white/[0.08]'
                        : 'border-white/[0.07] bg-[#141419] hover:bg-white/[0.05]'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: `${agent.color}33`, border: `1px solid ${agent.color}` }}
                    >
                      {agent.name
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{agent.name}</p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {getLocationName(agent.currentLocationId)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inject Event / Observation into World */}
          <form
            onSubmit={handleEventSubmit}
            className="rounded-3xl border border-white/[0.08] bg-[#191920] p-5 space-y-3"
          >
            <div>
              <h2 className="text-sm font-display font-semibold text-white">Broadcast world event</h2>
              <p className="text-xs text-zinc-400">
                Drop an event into Smallville to see residents observe, remember, and react
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={eventLoc}
                onChange={(e) => setEventLoc(e.target.value)}
                aria-label="Event location"
                className="min-h-[44px] rounded-xl border border-white/12 bg-[#141419] px-3 text-xs text-white focus:border-white/35 focus:outline-none sm:w-44"
              >
                {SMALLVILLE_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={eventText}
                onChange={(e) => setEventText(e.target.value)}
                placeholder="e.g. Isabella invites everyone to a 5 PM party at Hobbs Cafe"
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/12 bg-[#141419] px-3.5 text-xs text-white placeholder:text-zinc-500 focus:border-white/35 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!eventText.trim()}
                className="min-h-[44px] rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
              >
                Broadcast
              </button>
            </div>
            {world.events.length > 0 && (
              <p className="text-[11px] text-zinc-500">
                Latest: {world.events[0].text} · {getLocationName(world.events[0].locationId)}
              </p>
            )}
          </form>
        </section>

        {/* Right: Cognitive Inspector (Memory Stream, Reflection, Planning, Interview) */}
        <section className="lg:col-span-6 rounded-3xl border border-white/[0.08] bg-[#191920] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
            <div className="min-w-0">
              <h2 className="text-base font-display font-semibold text-white truncate">
                {selectedAgent.name}
              </h2>
              <p className="text-xs text-zinc-400">
                {selectedAgent.role} · Age {selectedAgent.age} · {getLocationName(selectedAgent.currentLocationId)}
              </p>
            </div>
            <button
              type="button"
              disabled={reflecting || selectedAgent.memories.length < 2}
              onClick={() => onTriggerReflect(selectedAgent.id)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.1] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: reflectReady ? accentColor : undefined }} />
              <span>{reflecting ? 'Reflecting…' : 'Reflect'}</span>
            </button>
          </div>

          {/* Segmented Inspector Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#141419] p-1">
            {([
              { id: 'overview', label: 'Interview', icon: MessageSquare },
              { id: 'memory', label: 'Memories', icon: Brain },
              { id: 'plan', label: 'Plan', icon: CalendarClock },
              { id: 'dialogue', label: 'Log', icon: Sparkles },
            ] as Array<{ id: InspectorTab; label: string; icon: typeof Brain }>).map(({ id, label }) => {
              const active = inspectorTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInspectorTab(id)}
                  className={`min-h-[38px] rounded-lg px-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Overview & Direct Interview */}
          {inspectorTab === 'overview' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-sm text-zinc-200 leading-relaxed">{selectedAgent.bio}</p>
                <p className="text-xs text-zinc-400">Traits: {selectedAgent.traits}</p>
              </div>

              <div className="border-t border-white/[0.07] pt-3 space-y-1.5">
                <p className="text-xs text-zinc-400">Current action</p>
                <p className="text-sm text-white">{selectedAgent.currentAction}</p>
              </div>

              <div className="border-t border-white/[0.07] pt-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Reflection threshold</span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {selectedAgent.pendingImportance}/{selectedAgent.reflectionThreshold} ({reflectPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{ width: `${reflectPct}%`, backgroundColor: accentColor }}
                  />
                </div>
                {reflectReady && (
                  <p className="text-xs text-amber-300">
                    Threshold reached — click Reflect to synthesize higher-level insights.
                  </p>
                )}
              </div>

              <form onSubmit={handleInterviewSubmit} className="border-t border-white/[0.07] pt-4 space-y-2.5">
                <label htmlFor="town-interview" className="block text-xs font-medium text-zinc-200">
                  Interview {selectedAgent.name}
                </label>
                <p className="text-xs text-zinc-500">
                  Retrieves top memories by recency + importance + relevance before replying.
                </p>
                <div className="flex gap-2">
                  <input
                    id="town-interview"
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={`Ask ${selectedAgent.name.split(' ')[0]} what they are planning…`}
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/12 bg-[#141419] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/35 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!question.trim() || interviewing}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{interviewing ? 'Thinking…' : 'Ask'}</span>
                  </button>
                </div>
              </form>

              {agentDialogue.length > 0 && (
                <div className="border-t border-white/[0.07] pt-3 space-y-2.5 max-h-60 overflow-y-auto ultron-scroll pr-1">
                  {agentDialogue.slice(0, 6).map((entry) => (
                    <div key={entry.id} className="space-y-1 border-b border-white/[0.05] pb-2.5 last:border-none">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span>
                          {entry.speakerName} → {entry.listenerName} · {formatSimTime(entry.timeMin)}
                        </span>
                        {entry.speakerId === selectedAgent.id && (
                          <button
                            type="button"
                            onClick={() => onSpeakText(entry.text)}
                            aria-label="Speak line"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-200">{entry.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Memory Stream with Live 3-Factor Scoring */}
          {inspectorTab === 'memory' && (
            <div className="space-y-3.5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Test retrieval query (e.g. coffee party)…"
                    className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#141419] pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-white/35 focus:outline-none"
                  />
                </div>
                <select
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as 'all' | TownMemoryKind)}
                  aria-label="Filter memory kind"
                  className="min-h-[42px] rounded-xl border border-white/12 bg-[#141419] px-3 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="all">All kinds</option>
                  <option value="observation">Observations</option>
                  <option value="reflection">Reflections</option>
                  <option value="plan">Plans</option>
                  <option value="dialogue">Dialogue</option>
                </select>
              </div>

              <form onSubmit={handleObsSubmit} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={obsText}
                  onChange={(e) => setObsText(e.target.value)}
                  placeholder="Add observation to memory stream…"
                  className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/12 bg-[#141419] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-white/35 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <select
                    value={obsImp}
                    onChange={(e) => setObsImp(Number(e.target.value))}
                    aria-label="Importance score"
                    className="min-h-[42px] rounded-xl border border-white/12 bg-[#141419] px-2.5 text-xs font-mono text-white"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        Imp {n}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!obsText.trim()}
                    className="min-h-[42px] rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                  >
                    Add
                  </button>
                </div>
              </form>

              <ul className="divide-y divide-white/[0.06] max-h-[380px] overflow-y-auto ultron-scroll pr-1">
                {scoredMemories.map(({ memory, recency, importance, relevance, total }) => (
                  <li key={memory.id} className="py-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                      <span>
                        {memory.kind} · {formatSimTime(memory.createdAtMin)} · {getLocationName(memory.locationId)}
                      </span>
                      <span className="font-mono text-zinc-400 tabular-nums">
                        Score {total.toFixed(2)} (R {recency.toFixed(2)} · I {importance.toFixed(2)}
                        {query.trim() ? ` · Rel ${relevance.toFixed(2)}` : ''})
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-200">{memory.description}</p>
                    {memory.evidenceIds && memory.evidenceIds.length > 0 && (
                      <p className="text-[11px] font-mono text-zinc-500">
                        Cited: {memory.evidenceIds.join(', ')}
                      </p>
                    )}
                  </li>
                ))}
                {scoredMemories.length === 0 && (
                  <li className="py-6 text-center text-xs text-zinc-500">No memories match this filter.</li>
                )}
              </ul>
            </div>
          )}

          {/* Daily Hierarchical Plan */}
          {inspectorTab === 'plan' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-zinc-400">
                  Day schedule across Smallville locations
                </p>
                <button
                  type="button"
                  disabled={planning}
                  onClick={() => onGeneratePlan(selectedAgent.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: accentColor, color: 'var(--acc-ink, #09090B)' }}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span>{planning ? 'Planning…' : 'Replan day'}</span>
                </button>
              </div>
              <ul className="divide-y divide-white/[0.06]">
                {selectedAgent.plan.map((block) => {
                  const isActive = activeBlock?.id === block.id;
                  return (
                    <li key={block.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-zinc-400 tabular-nums">
                          {formatClockShort(block.startMin)} – {formatClockShort(block.startMin + block.durationMin)}
                        </span>
                        <span className={`text-[11px] font-medium ${isActive ? 'text-emerald-400' : 'text-zinc-500'}`}>
                          {isActive ? 'Active now · ' : ''}
                          {getLocationName(block.locationId)}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-100">{block.activity}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Town-Wide Dialogue Transcript */}
          {inspectorTab === 'dialogue' && (
            <ul className="divide-y divide-white/[0.06] max-h-[420px] overflow-y-auto ultron-scroll pr-1">
              {[...world.dialogue].reverse().map((entry) => (
                <li key={entry.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span>
                      {entry.speakerName} → {entry.listenerName} · {getLocationName(entry.locationId)} ·{' '}
                      {formatSimTime(entry.timeMin)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSpeakText(entry.text)}
                      aria-label="Read aloud"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-200">{entry.text}</p>
                </li>
              ))}
              {world.dialogue.length === 0 && (
                <li className="py-6 text-center text-xs text-zinc-500">
                  No conversations recorded yet. Step the town or interview a resident.
                </li>
              )}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
