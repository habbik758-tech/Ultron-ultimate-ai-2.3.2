import type {
  AgentItem,
  ChatMessage,
  LogEntry,
  MemoryItem,
  Reminder,
  UploadedDoc,
} from '../types';
import { formatTimeAgo } from '../utils/ultronLogic';
import { M3Card } from './M3UI';

interface DashboardViewProps {
  messages: ChatMessage[];
  reminders: Reminder[];
  memories: MemoryItem[];
  agents: AgentItem[];
  docs: UploadedDoc[];
  logs: LogEntry[];
  accentColor: string;
}

export function DashboardView({
  messages,
  reminders,
  memories,
  agents,
  docs,
  logs,
  accentColor,
}: DashboardViewProps) {
  const aiLogs = logs.filter((l) => l.category === 'ai' && typeof l.latencyMs === 'number');
  const instantCount = logs.filter((l) => l.category === 'instant').length;
  const avgLatency =
    aiLogs.length > 0
      ? Math.round(aiLogs.reduce((sum, l) => sum + (l.latencyMs ?? 0), 0) / aiLogs.length)
      : 0;
  const maxLatency = Math.max(1000, ...aiLogs.map((l) => l.latencyMs ?? 0));
  const completedReminders = reminders.filter((r) => r.done).length;
  const remPct = reminders.length > 0 ? Math.round((completedReminders / reminders.length) * 100) : 0;

  const stats = [
    { label: 'Conversations', value: String(messages.length), note: 'Local thread' },
    { label: 'Instant commands', value: String(instantCount), note: '0ms local path' },
    { label: 'Avg AI latency', value: avgLatency ? `${avgLatency}ms` : '—', note: `${aiLogs.length} calls` },
    { label: 'Memory & docs', value: String(memories.length + docs.length), note: `${memories.length} notes · ${docs.length} docs` },
  ];

  return (
    <div className="m3-screen mx-auto w-full max-w-5xl px-4 py-4 sm:px-6 lg:py-8 space-y-5">
      <div>
        <h1 className="text-2xl font-display font-bold tracking-tight text-white">Dashboard</h1>
        <p className="mt-0.5 text-xs text-[#A1A1AA]">
          Local metrics from your device · Zero cloud telemetry
        </p>
      </div>

      {/* 4-Column Stat Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <M3Card key={s.label} className="p-4 sm:p-5">
            <p className="text-xs text-[#A1A1AA]">{s.label}</p>
            <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{s.value}</p>
            <p className="mt-1 text-xs text-[#71717A]">{s.note}</p>
          </M3Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Latency Bar Chart */}
        <M3Card className="p-5">
          <h2 className="text-sm font-display font-semibold text-white">Recent reply latency</h2>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">Measured end-to-end across latest AI calls</p>
          {aiLogs.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#71717A]">
              Send a message to Ultron to record real latency bars.
            </p>
          ) : (
            <div className="mt-5 flex h-36 items-end gap-2">
              {aiLogs.slice(-12).map((entry) => {
                const pct = Math.max(10, Math.round(((entry.latencyMs ?? 0) / maxLatency) * 100));
                return (
                  <div key={entry.id} className="flex flex-1 flex-col items-center gap-1.5">
                    <div className="flex h-28 w-full items-end rounded-xl bg-[#141419] p-1">
                      <div
                        className="w-full rounded-lg transition-all"
                        style={{ height: `${pct}%`, backgroundColor: accentColor }}
                        title={`${entry.latencyMs}ms`}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-[#A1A1AA] tabular-nums">
                      {Math.round((entry.latencyMs ?? 0) / 100) / 10}s
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </M3Card>

        {/* Reminders & Agents Breakdown */}
        <M3Card className="p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between text-sm">
              <h2 className="font-display font-semibold text-white">Reminder completion</h2>
              <span className="font-mono font-semibold text-white tabular-nums">{remPct}%</span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#141419]">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${remPct}%`, backgroundColor: accentColor }}
              />
            </div>
            <p className="mt-2 text-xs text-[#A1A1AA]">
              {completedReminders} completed of {reminders.length} total
            </p>
          </div>

          <div className="border-t border-white/[0.06] pt-4">
            <h3 className="text-sm font-display font-semibold text-white">Agents</h3>
            <ul className="mt-3 space-y-2.5 text-xs">
              {agents.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <span className="text-white truncate">{a.name}</span>
                  <span className="font-mono text-[#A1A1AA] whitespace-nowrap tabular-nums">
                    {a.enabled ? 'Active' : 'Paused'} · {a.runCount} runs
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </M3Card>
      </div>

      {/* Trace Events Table */}
      <M3Card className="p-5">
        <h2 className="text-sm font-display font-semibold text-white">Recent activity</h2>
        {logs.length === 0 ? (
          <p className="py-6 text-sm text-[#71717A]">No events logged yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto ultron-scroll">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-[#A1A1AA]">
                  <th className="py-2 pr-3 font-medium">Time</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Event</th>
                  <th className="py-2 font-medium text-right">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {logs.slice(-8).reverse().map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#A1A1AA] whitespace-nowrap tabular-nums">
                      {formatTimeAgo(l.timestamp)}
                    </td>
                    <td className="py-2.5 pr-3 text-[#E4E4E7] capitalize whitespace-nowrap">{l.category}</td>
                    <td className="py-2.5 pr-3 text-white">{l.message}</td>
                    <td className="py-2.5 font-mono text-[#A1A1AA] text-right whitespace-nowrap tabular-nums">
                      {l.latencyMs ? `${l.latencyMs}ms` : '0ms'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </M3Card>
    </div>
  );
}
