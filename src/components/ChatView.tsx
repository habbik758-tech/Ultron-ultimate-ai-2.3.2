import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Mic,
  MicOff,
  Send,
  Terminal,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { ChatMessage, PendingAction, UltronSettings } from '../types';
import { SLASH_COMMANDS } from '../utils/instantCommands';
import { formatTimeAgo, getHostLabel, isSafeExternalUrl } from '../utils/ultronLogic';
import { ActionApprovalCard } from './ActionApprovalCard';
import { getAccentInk } from './M3UI';

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={i} className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-white">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={i} className="italic text-[#E4E4E7]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

interface ChatViewProps {
  messages: ChatMessage[];
  settings: UltronSettings;
  accentColor: string;
  isSending: boolean;
  isListening: boolean;
  interimText: string;
  onSendMessage: (text: string) => void;
  onRunSlashCommand: (cmd: string) => void;
  onToggleListening: () => void;
  onOpenVision: () => void;
  onSpeakText: (text: string) => void;
  onApproveAction: (action: PendingAction) => void;
  onRejectAction: (actionId: string) => void;
  onClearChat: () => void;
}

export function ChatView({
  messages,
  settings,
  accentColor,
  isSending,
  isListening,
  interimText,
  onSendMessage,
  onRunSlashCommand,
  onToggleListening,
  onOpenVision,
  onSpeakText,
  onApproveAction,
  onRejectAction,
  onClearChat,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const accentInk = getAccentInk(accentColor);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const showPalette = draft.startsWith('/');
  const filteredCommands = useMemo(() => {
    if (!showPalette) return [];
    const q = draft.toLowerCase().trim();
    if (q === '/') return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) => c.cmd.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
    );
  }, [draft, showPalette]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || isSending) return;
    setDraft('');
    if (clean.startsWith('/')) {
      onRunSlashCommand(clean);
      return;
    }
    onSendMessage(clean);
  };

  const handlePickCommand = (cmd: string) => {
    setDraft('');
    onRunSlashCommand(cmd);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="m3-screen mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col bg-[#09090B]">
      {/* Chat Header */}
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h1 className="text-lg font-display font-bold tracking-tight text-white">Chat</h1>
          <p className="text-xs text-[#A1A1AA] truncate">
            {messages.length} messages · {settings.language} · Type <span className="font-mono text-white">/</span> for commands
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            aria-label="Clear chat history"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#141419] px-3.5 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Scrollable Message Thread */}
      <div className="ultron-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center px-2 py-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-white/[0.08] bg-[#191920] p-3">
              <img
                src="/openultron/ultron-logo.png"
                alt=""
                className="h-full w-full object-contain"
              />
            </div>
            <h2 className="mt-4 text-lg font-display font-bold text-white">
              Start a conversation
            </h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[#A1A1AA]">
              Chat in English, Hinglish, or Hindi, or type <span className="font-mono text-white">/</span> for instant slash commands.
            </p>
            <div className="mt-6 grid w-full max-w-md grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                'Remind me to pay electricity bill Friday',
                'Remember my workspace is dark mode',
                '5 minute ka timer lagao',
                '/humanoid',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() =>
                    prompt.startsWith('/') ? onRunSlashCommand(prompt) : onSendMessage(prompt)
                  }
                  className="min-h-[48px] rounded-2xl border border-white/[0.06] bg-[#191920] px-4 py-3 text-left text-xs font-medium text-white/90 hover:bg-[#21212A] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[86%] px-4 py-3 sm:max-w-[76%] ${
                  msg.role === 'user'
                    ? 'rounded-3xl rounded-br-lg font-medium'
                    : msg.error
                    ? 'rounded-3xl rounded-bl-lg border border-rose-500/30 bg-rose-500/10 text-rose-200'
                    : 'rounded-3xl rounded-bl-lg border border-white/[0.06] bg-[#191920] text-white'
                }`}
                style={
                  msg.role === 'user'
                    ? { backgroundColor: accentColor, color: accentInk }
                    : undefined
                }
              >
                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                  {msg.role === 'assistant' && !msg.error ? renderInlineMarkdown(msg.text) : msg.text}
                </p>

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-white/[0.08] pt-2.5">
                    {msg.sources
                      .filter((s) => isSafeExternalUrl(s.url))
                      .map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#A78BFA] hover:underline underline-offset-2"
                        >
                          <span>{src.title ? src.title.slice(0, 32) : getHostLabel(src.url)}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                  </div>
                )}
              </div>

              {msg.pendingActions && msg.pendingActions.length > 0 && (
                <div className="mt-2.5 w-full max-w-[86%] space-y-2 sm:max-w-[76%]">
                  {msg.pendingActions.map((act) => (
                    <ActionApprovalCard
                      key={act.id}
                      action={act}
                      accentColor={accentColor}
                      onApprove={onApproveAction}
                      onReject={onRejectAction}
                    />
                  ))}
                </div>
              )}

              <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1 text-[11px] text-[#A1A1AA]">
                <span className="font-mono tabular-nums">{formatTimeAgo(msg.timestamp)}</span>
                {msg.role === 'assistant' && !msg.error && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {msg.instant
                        ? '0ms'
                        : typeof msg.latencyMs === 'number'
                        ? `${msg.latencyMs}ms`
                        : 'AI'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.id, msg.text)}
                      aria-label="Copy reply"
                      className="inline-flex min-h-[28px] items-center gap-1 text-[#A1A1AA] hover:text-white cursor-pointer"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onSpeakText(msg.text)}
                      aria-label="Read reply aloud"
                      className="inline-flex min-h-[28px] items-center gap-1 text-[#A1A1AA] hover:text-white cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>Speak</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}

        {isSending && (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-1.5 rounded-3xl rounded-bl-lg border border-white/[0.06] bg-[#191920] px-4 py-3 text-sm text-[#A1A1AA]">
              <span>Thinking</span>
              <span className="inline-flex gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '120ms' }} />
                <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '240ms' }} />
              </span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Fixed Bottom Composer */}
      <div className="relative shrink-0 border-t border-white/[0.06] bg-[#09090B]/95 px-3 py-3 backdrop-blur-xl sm:px-6">
        {showPalette && filteredCommands.length > 0 && (
          <div
            role="listbox"
            aria-label="Command palette"
            className="ultron-scroll absolute bottom-full left-3 right-3 z-20 mb-2 max-h-64 overflow-y-auto rounded-3xl border border-white/[0.08] bg-[#191920] p-2 shadow-2xl sm:left-6 sm:right-6"
          >
            {filteredCommands.map((item) => (
              <button
                key={item.cmd}
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => handlePickCommand(item.cmd)}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl px-3 text-left text-xs hover:bg-white/[0.07] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 font-mono font-medium text-white shrink-0">
                  <Terminal className="h-3.5 w-3.5" style={{ color: accentColor }} />
                  {item.cmd}
                </span>
                <span className="text-[#A1A1AA] truncate">{item.desc}</span>
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {isListening && (
            <p className="mb-2 px-1 text-xs font-medium" style={{ color: accentColor }}>
              Listening{interimText ? `: “${interimText}”` : '…'}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenVision}
              aria-label="Attach image with Vision"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#141419] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            >
              <Camera className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onToggleListening}
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors cursor-pointer ${
                isListening ? '' : 'border border-white/[0.08] bg-[#141419] text-[#A1A1AA] hover:text-white'
              }`}
              style={isListening ? { backgroundColor: accentColor, color: accentInk } : undefined}
            >
              {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <label htmlFor="chat-composer-input" className="sr-only">
              Message OpenUltron
            </label>
            <input
              id="chat-composer-input"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message Ultron or /…"
              className="min-h-[48px] flex-1 min-w-0 rounded-2xl border border-white/[0.08] bg-[#141419] px-4 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || isSending}
              aria-label="Send message"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl disabled:opacity-40 disabled:cursor-not-allowed transition-transform active:scale-[0.96] cursor-pointer"
              style={{ backgroundColor: accentColor, color: accentInk }}
            >
              <Send className="h-5 w-5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
