import { useState, type FormEvent } from 'react';
import {
  Bot,
  Brain,
  Layers,
  Network,
  Pause,
  Pencil,
  Play,
  Plus,
  SearchCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { AgentItem } from '../types';
import { getAccentInk, M3Card, M3SectionLabel } from './M3UI';

interface AgentsViewProps {
  agents: AgentItem[];
  runningAgentId: string | null;
  accentColor: string;
  onAddAgent: (name: string, description: string, schedule: string, prompt: string) => void;
  onEditAgent?: (id: string, patch: { name: string; description: string; schedule: string; prompt: string }) => void;
  onToggleAgent: (id: string) => void;
  onRunAgent: (agent: AgentItem) => void;
  onDeleteAgent: (id: string) => void;
  onOpenTown?: () => void;
  onOpenLetta?: () => void;
  onOpenHindsight?: () => void;
  onOpenMnemos?: () => void;
  onOpenSynq?: () => void;
}

export function AgentsView({
  agents,
  runningAgentId,
  accentColor,
  onAddAgent,
  onEditAgent,
  onToggleAgent,
  onRunAgent,
  onDeleteAgent,
  onOpenTown,
  onOpenLetta,
  onOpenHindsight,
  onOpenMnemos,
  onOpenSynq,
}: AgentsViewProps) {
  const accentInk = getAccentInk(accentColor);
  const secondaryColor = '#A78BFA';

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [schedule, setSchedule] = useState('Daily · 9:00 AM');
  const [prompt, setPrompt] = useState('');

  const resetForm = () => {
    setName('');
    setDesc('');
    setSchedule('Daily · 9:00 AM');
    setPrompt('');
    setEditingId(null);
    setFormOpen(false);
  };

  const openCreate = () => {
    if (formOpen && editingId === null) {
      resetForm();
      return;
    }
    setEditingId(null);
    setName('');
    setDesc('');
    setSchedule('Daily · 9:00 AM');
    setPrompt('');
    setFormOpen(true);
  };

  const openEdit = (agent: AgentItem) => {
    setEditingId(agent.id);
    setName(agent.name);
    setDesc(agent.description);
    setSchedule(agent.schedule);
    setPrompt(agent.prompt);
    setFormOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !prompt.trim()) return;
    const cleanPatch = {
      name: name.trim(),
      description: desc.trim() || 'Custom autonomous workflow.',
      schedule: schedule.trim() || 'On demand',
      prompt: prompt.trim(),
    };
    if (editingId && onEditAgent) {
      onEditAgent(editingId, cleanPatch);
    } else {
      onAddAgent(cleanPatch.name, cleanPatch.description, cleanPatch.schedule, cleanPatch.prompt);
    }
    resetForm();
  };

  const activeCount = agents.filter((a) => a.enabled).length;
  const totalRuns = agents.reduce((sum, a) => sum + a.runCount, 0);

  const engines = [
    onOpenSynq && { id: 'synq', label: 'SYNQ', icon: SearchCheck, tint: accentColor, onClick: onOpenSynq },
    onOpenMnemos && { id: 'mnemos', label: 'Mnemos', icon: Network, tint: secondaryColor, onClick: onOpenMnemos },
    onOpenHindsight && { id: 'hindsight', label: 'Hindsight', icon: Layers, tint: secondaryColor, onClick: onOpenHindsight },
    onOpenLetta && { id: 'letta', label: 'Letta OS', icon: Brain, tint: secondaryColor, onClick: onOpenLetta },
    onOpenTown && { id: 'town', label: 'Smallville', icon: Users, tint: accentColor, onClick: onOpenTown },
  ].filter(Boolean) as Array<{
    id: string;
    label: string;
    icon: typeof SearchCheck;
    tint: string;
    onClick: () => void;
  }>;

  return (
    <div className="m3-screen mx-auto w-full max-w-5xl px-4 py-4 sm:px-6 lg:py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-display font-bold tracking-tight text-white">Agents</h1>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            {activeCount} active · {agents.length} total workflows
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl px-4 text-sm font-semibold transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: accentColor, color: accentInk }}
        >
          {formOpen && !editingId ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{formOpen && !editingId ? 'Close' : 'New agent'}</span>
        </button>
      </div>

      {/* Summary Stat Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-white/[0.06] bg-[#191920] p-4">
          <p className="font-mono text-xl font-bold text-white tabular-nums">{activeCount}</p>
          <p className="mt-0.5 text-[11px] text-[#A1A1AA]">Active</p>
        </div>
        <div className="rounded-2xl border border-white/[0.06] bg-[#191920] p-4">
          <p className="font-mono text-xl font-bold text-white tabular-nums">{agents.length}</p>
          <p className="mt-0.5 text-[11px] text-[#A1A1AA]">Total</p>
        </div>
        <div className="rounded-2xl border border-white/[0.06] bg-[#191920] p-4">
          <p className="font-mono text-xl font-bold text-white tabular-nums">{totalRuns}</p>
          <p className="mt-0.5 text-[11px] text-[#A1A1AA]">Total runs</p>
        </div>
      </div>

      {/* Create / Edit Form */}
      {formOpen && (
        <form onSubmit={handleSubmit}>
          <M3Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-semibold text-white">
                {editingId ? 'Edit agent' : 'Create agent workflow'}
              </h2>
              <button
                type="button"
                onClick={resetForm}
                aria-label="Close form"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Agent name (e.g. Evening Recap)"
                aria-label="Agent name"
                className="min-h-[48px] rounded-2xl border border-white/[0.08] bg-[#141419] px-4 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
              />
              <input
                type="text"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="Schedule label"
                aria-label="Agent schedule"
                className="min-h-[48px] rounded-2xl border border-white/[0.08] bg-[#141419] px-4 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Short description"
              aria-label="Agent description"
              className="min-h-[48px] w-full rounded-2xl border border-white/[0.08] bg-[#141419] px-4 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
            />
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Instruction executed when this agent runs…"
              aria-label="Agent prompt"
              className="w-full rounded-2xl border border-white/[0.08] bg-[#141419] p-4 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
            />
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={!name.trim() || !prompt.trim()}
                className="min-h-[48px] flex-1 sm:flex-none rounded-2xl px-6 text-sm font-semibold disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: accentColor, color: accentInk }}
              >
                {editingId ? 'Save changes' : 'Save agent'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[48px] rounded-2xl border border-white/[0.08] bg-[#141419] px-5 text-sm font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </M3Card>
        </form>
      )}

      {/* Agent Cards */}
      <section className="space-y-3">
        <M3SectionLabel>Your agents</M3SectionLabel>
        {agents.length === 0 ? (
          <M3Card className="p-8 text-center">
            <p className="text-sm text-[#A1A1AA]">No agents yet. Create one to automate recurring prompts.</p>
          </M3Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {agents.map((agent) => {
              const isRunning = runningAgentId === agent.id;
              return (
                <article
                  key={agent.id}
                  className="flex flex-col rounded-3xl border border-white/[0.06] bg-[#191920] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                        style={{
                          backgroundColor: agent.enabled ? `${accentColor}1F` : 'rgba(255,255,255,0.05)',
                          color: agent.enabled ? accentColor : '#A1A1AA',
                        }}
                      >
                        <Bot className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base font-display font-semibold text-white truncate">
                          {agent.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#A1A1AA] truncate">
                          {agent.schedule} · {agent.runCount} runs
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        isRunning
                          ? 'text-[#FFB938]'
                          : agent.enabled
                          ? 'text-emerald-400'
                          : 'text-[#A1A1AA]'
                      }`}
                    >
                      {isRunning ? 'Running' : agent.enabled ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-[#E4E4E7]">
                    {agent.description}
                  </p>
                  <p className="mt-1.5 text-xs text-[#A1A1AA] line-clamp-2">
                    {agent.prompt}
                  </p>

                  {agent.lastOutput && (
                    <div className="mt-3 rounded-2xl border border-white/[0.06] bg-[#141419] p-3.5">
                      <p className="text-[11px] font-mono text-[#A1A1AA]">
                        Last output
                        {agent.lastRunAt
                          ? ` · ${new Date(agent.lastRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                          : ''}
                      </p>
                      <p className="mt-1.5 max-h-56 overflow-y-auto pr-1 text-xs leading-relaxed text-white/90 whitespace-pre-wrap ultron-scroll">
                        {agent.lastOutput}
                      </p>
                    </div>
                  )}

                  {/* Equal-height Run / Pause / Edit / Delete Controls */}
                  <div className="mt-auto pt-4 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => onRunAgent(agent)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-semibold disabled:opacity-50 transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: accentColor, color: accentInk }}
                    >
                      <Play className="h-3.5 w-3.5 shrink-0" />
                      <span>{isRunning ? 'Running…' : 'Run'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleAgent(agent.id)}
                      aria-label={agent.enabled ? `Pause ${agent.name}` : `Resume ${agent.name}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#141419] px-3.5 text-xs font-medium text-white hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {agent.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>{agent.enabled ? 'Pause' : 'Resume'}</span>
                    </button>
                    {onEditAgent && (
                      <button
                        type="button"
                        onClick={() => openEdit(agent)}
                        aria-label={`Edit ${agent.name}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#141419] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteAgent(agent.id)}
                      aria-label={`Delete ${agent.name}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#141419] text-[#A1A1AA] hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Specialized Memory & Research Engines */}
      {engines.length > 0 && (
        <section className="space-y-3">
          <M3SectionLabel>Memory & research engines</M3SectionLabel>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {engines.map(({ id, label, icon: Icon, tint, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                className="flex min-h-[56px] items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-[#141419] px-3.5 py-3 text-left hover:bg-[#191920] transition-colors cursor-pointer"
              >
                <Icon className="h-4 w-4 shrink-0" style={{ color: tint }} />
                <span className="text-xs font-semibold text-white truncate">{label}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
