import { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileText,
  Globe,
  Loader2,
  Monitor,
  Save,
  Smartphone,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { Language, StudioMode } from '../types';
import { getAccentInk, M3Card } from './M3UI';

interface StudioViewProps {
  initialMode: StudioMode;
  starterPrompt?: string;
  accentColor: string;
  language: Language;
  onSpeakText: (text: string) => void;
  onSaveDoc: (name: string, size: number, text: string) => void;
}

type WriteFormat = 'Note' | 'Email' | 'Code' | 'Caption' | 'Blog Post' | 'Script';
type WriteTone = 'Friendly' | 'Professional' | 'Creative' | 'Concise';

const WRITE_FORMATS: WriteFormat[] = ['Note', 'Email', 'Code', 'Caption', 'Blog Post', 'Script'];
const WRITE_TONES: WriteTone[] = ['Friendly', 'Professional', 'Creative', 'Concise'];

const WEBSITE_STARTERS = [
  'ek cafe ki website banao',
  'modern photographer portfolio',
  'fitness gym landing page',
  'personal study tracker app page',
];

export function StudioView({
  initialMode,
  starterPrompt = '',
  accentColor,
  language,
  onSpeakText,
  onSaveDoc,
}: StudioViewProps) {
  const accentInk = getAccentInk(accentColor);
  const [mode, setMode] = useState<StudioMode>(initialMode);

  // Write state
  const [writeFormat, setWriteFormat] = useState<WriteFormat>('Note');
  const [writeTone, setWriteTone] = useState<WriteTone>('Friendly');
  const [writePrompt, setWritePrompt] = useState(
    initialMode === 'write' ? starterPrompt : ''
  );
  const [writeOutput, setWriteOutput] = useState('');
  const [writeLoading, setWriteLoading] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Website Builder state
  const [webPrompt, setWebPrompt] = useState(
    initialMode === 'website' ? starterPrompt : ''
  );
  const [webHtml, setWebHtml] = useState<string>(() => {
    try {
      return localStorage.getItem('ultron_last_website_html') || '';
    } catch {
      return '';
    }
  });
  const [webView, setWebView] = useState<'preview' | 'code'>('preview');
  const [webViewport, setWebViewport] = useState<'mobile' | 'desktop'>('mobile');
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    if (starterPrompt) {
      if (initialMode === 'write') {
        setWritePrompt(starterPrompt);
      } else if (initialMode === 'website') {
        setWebPrompt(starterPrompt);
      }
    }
  }, [initialMode, starterPrompt]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleGenerateWrite = async () => {
    const clean = writePrompt.trim();
    if (!clean || writeLoading) return;
    setWriteLoading(true);
    setWriteError(null);
    try {
      const res = await fetch('/api/ultron/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          format: writeFormat,
          tone: writeTone,
          language,
        }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok || !data.content) {
        setWriteError(data.error || 'Could not generate content.');
        return;
      }
      setWriteOutput(data.content);
    } catch {
      setWriteError('Network error while writing.');
    } finally {
      setWriteLoading(false);
    }
  };

  const handleDownloadWrite = () => {
    if (!writeOutput) return;
    const blob = new Blob([writeOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `openultron-${writeFormat.toLowerCase().replace(/\s+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateWebsite = async (overridePrompt?: string) => {
    const clean = (overridePrompt ?? webPrompt).trim();
    if (!clean || webLoading) return;
    if (overridePrompt) setWebPrompt(overridePrompt);
    setWebLoading(true);
    setWebError(null);
    try {
      const res = await fetch('/api/ultron/website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: clean, language }),
      });
      const data = (await res.json()) as { html?: string; error?: string };
      if (!res.ok || !data.html) {
        setWebError(data.error || 'Could not build website.');
        return;
      }
      setWebHtml(data.html);
      setWebView('preview');
      try {
        localStorage.setItem('ultron_last_website_html', data.html);
      } catch {
        // ignore quota errors
      }
    } catch {
      setWebError('Network error while building website.');
    } finally {
      setWebLoading(false);
    }
  };

  const handleDownloadHtml = () => {
    if (!webHtml) return;
    const blob = new Blob([webHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'openultron-website.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="m3-screen mx-auto w-full max-w-5xl px-4 py-4 sm:px-6 lg:py-8 space-y-5">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          Create Studio
        </h1>
        <p className="mt-0.5 text-xs text-[#A1A1AA]">
          Notes, code writer &amp; live responsive website builder
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="flex max-w-full gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.06] bg-[#141419] p-1 ultron-scroll sm:inline-flex">
        {[
          { id: 'write' as StudioMode, label: 'Write & Code', icon: FileText },
          { id: 'website' as StudioMode, label: 'Website Builder', icon: Globe },
        ].map(({ id, label, icon: Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors cursor-pointer ${
                active ? '' : 'text-[#A1A1AA] hover:text-white'
              }`}
              style={active ? { backgroundColor: accentColor, color: accentInk } : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* WRITE & CODE MODE */}
      {mode === 'write' && (
        <div className="space-y-4">
          <M3Card className="p-4 sm:p-5 space-y-4">
            <div>
              <p className="text-xs font-medium text-[#A1A1AA]">Format</p>
              <div className="mt-2 flex flex-nowrap gap-2 overflow-x-auto pb-1 ultron-scroll sm:flex-wrap sm:overflow-visible">
                {WRITE_FORMATS.map((fmt) => {
                  const active = writeFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setWriteFormat(fmt)}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? ''
                          : 'border border-white/[0.07] bg-[#141419] text-[#E4E4E7] hover:bg-white/[0.06]'
                      }`}
                      style={active ? { backgroundColor: accentColor, color: accentInk } : undefined}
                    >
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#A1A1AA]">Tone</p>
              <div className="mt-2 flex flex-nowrap gap-2 overflow-x-auto pb-1 ultron-scroll sm:flex-wrap sm:overflow-visible">
                {WRITE_TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setWriteTone(t)}
                    className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-xl border px-3 text-xs font-medium cursor-pointer ${
                      writeTone === t
                        ? 'border-sky-400/60 bg-sky-500/20 text-white'
                        : 'border-white/[0.06] bg-[#141419] text-[#A1A1AA]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={4}
              value={writePrompt}
              onChange={(e) => setWritePrompt(e.target.value)}
              placeholder={`What should I write? (${language}) e.g. "React countdown timer component" or "Birthday wish for my best friend"`}
              className="w-full rounded-2xl border border-white/[0.08] bg-[#141419] p-4 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
            />

            <button
              type="button"
              disabled={!writePrompt.trim() || writeLoading}
              onClick={() => void handleGenerateWrite()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: accentColor, color: accentInk }}
            >
              {writeLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{writeLoading ? 'Writing…' : `Generate ${writeFormat}`}</span>
            </button>

            {writeError && (
              <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {writeError}
              </p>
            )}
          </M3Card>

          {writeOutput && (
            <M3Card className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#A1A1AA]">
                  {writeFormat} · {writeTone}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyText('write', writeOutput)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141419] px-3 text-xs font-medium text-white cursor-pointer"
                  >
                    {copiedKey === 'write' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'write' ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpeakText(writeOutput.slice(0, 600))}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141419] px-3 text-xs font-medium text-white cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Speak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveDoc(
                        `${writeFormat}-${new Date().toISOString().slice(0, 10)}.md`,
                        writeOutput.length,
                        writeOutput
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141419] px-3 text-xs font-medium text-white cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save to Docs</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadWrite}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141419] px-3 text-xs font-medium text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export</span>
                  </button>
                </div>
              </div>
              <pre className="ultron-scroll max-h-[60dvh] overflow-auto rounded-2xl border border-white/[0.06] bg-[#09090B] p-4 font-mono text-xs leading-relaxed text-zinc-100 whitespace-pre-wrap">
                {writeOutput}
              </pre>
            </M3Card>
          )}
        </div>
      )}

      {/* WEBSITE BUILDER MODE */}
      {mode === 'website' && (
        <div className="space-y-4">
          <M3Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 ultron-scroll sm:flex-wrap sm:overflow-visible">
              {WEBSITE_STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={webLoading}
                  onClick={() => void handleGenerateWebsite(s)}
                  className="shrink-0 whitespace-nowrap rounded-xl border border-white/[0.07] bg-[#141419] px-3 py-2 text-xs text-[#E4E4E7] hover:bg-white/[0.07] cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={webPrompt}
              onChange={(e) => setWebPrompt(e.target.value)}
              placeholder='Describe your website… e.g. "ek rooftop cafe ki website banao menu aur booking button ke saath"'
              className="w-full rounded-2xl border border-white/[0.08] bg-[#141419] p-4 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
            />
            <button
              type="button"
              disabled={!webPrompt.trim() || webLoading}
              onClick={() => void handleGenerateWebsite()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: accentColor, color: accentInk }}
            >
              {webLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
              <span>{webLoading ? 'Building website…' : 'Build website'}</span>
            </button>
            {webError && (
              <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {webError}
              </p>
            )}
          </M3Card>

          {webHtml && (
            <M3Card className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex gap-1 rounded-xl border border-white/[0.06] bg-[#141419] p-1">
                  <button
                    type="button"
                    onClick={() => setWebView('preview')}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                      webView === 'preview' ? 'bg-white/12 text-white' : 'text-[#A1A1AA]'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebView('code')}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                      webView === 'code' ? 'bg-white/12 text-white' : 'text-[#A1A1AA]'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Code</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {webView === 'preview' && (
                    <div className="hidden sm:inline-flex gap-1 rounded-xl border border-white/[0.06] bg-[#141419] p-1">
                      <button
                        type="button"
                        aria-label="Mobile preview"
                        onClick={() => setWebViewport('mobile')}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer ${
                          webViewport === 'mobile' ? 'bg-white/12 text-white' : 'text-[#A1A1AA]'
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Desktop preview"
                        onClick={() => setWebViewport('desktop')}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer ${
                          webViewport === 'desktop' ? 'bg-white/12 text-white' : 'text-[#A1A1AA]'
                        }`}
                      >
                        <Monitor className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void copyText('web', webHtml)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141419] px-3 text-xs font-medium text-white cursor-pointer"
                  >
                    {copiedKey === 'web' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'web' ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadHtml}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: accentColor, color: accentInk }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download HTML</span>
                  </button>
                </div>
              </div>

              {webView === 'preview' ? (
                <div className="flex justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-[#09090B] p-2">
                  <iframe
                    title="Generated website preview"
                    srcDoc={webHtml}
                    sandbox="allow-scripts"
                    className={`h-[62dvh] rounded-xl bg-white transition-all ${
                      webViewport === 'mobile' ? 'w-full max-w-[400px]' : 'w-full'
                    }`}
                  />
                </div>
              ) : (
                <pre className="ultron-scroll max-h-[62dvh] overflow-auto rounded-2xl border border-white/[0.06] bg-[#09090B] p-4 font-mono text-[11px] leading-relaxed text-zinc-200 whitespace-pre">
                  {webHtml}
                </pre>
              )}
            </M3Card>
          )}
        </div>
      )}
    </div>
  );
}
