import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileSearch,
  FileText,
  GitCompare,
  HelpCircle,
  ImagePlus,
  Link2,
  ListChecks,
  Loader2,
  MessageSquare,
  PawPrint,
  Plus,
  RotateCcw,
  ScanEye,
  Send,
  Sparkles,
  SwitchCamera,
  Trash2,
  Trees,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { ACCENTS, type UltronSettings } from '../types';
import { getAccentInk } from './M3UI';
import {
  buildVisionSpeakText,
  clearVisionSession,
  detectDocumentIntent,
  detectOcrIntent,
  safeLoadVisionSession,
  safeSaveVisionSession,
  type VisionAnalysis,
  type VisionEntityCategory,
  type VisionLanguage,
  type VisionMode,
  type VisionOverallConfidence,
  type VisionTurn,
} from '../lib/vision';

interface VisionViewProps {
  settings: UltronSettings;
  onSpeakText: (text: string) => void;
}

interface ImageAttachment {
  id: string;
  label: string;
  dataUrl: string;
  base64: string;
  mimeType: string;
}

type PresetMode = Exclude<VisionMode, 'followup'>;

const MAX_IMAGES = 4;
const LANGUAGES: VisionLanguage[] = ['English', 'Hinglish', 'Hindi'];

const MODE_PRESETS: Array<{
  id: PresetMode;
  label: string;
  prompts: Record<VisionLanguage, string>;
}> = [
  {
    id: 'scene',
    label: 'Scene',
    prompts: {
      English:
        'Give a deep scene analysis: setting/lighting/depth, objects, people, animals, buildings, surroundings, activities, object relationships, evidence-based reasoning, and separate confirmed observations from uncertain guesses.',
      Hinglish:
        'Is image ka deep scene analysis karo: setting/lighting/depth, objects, log, animals, buildings, surroundings, activities, relationships, evidence-based reasoning, aur confirmed vs uncertain baatein alag batao.',
      Hindi:
        'इस चित्र का गहन दृश्य विश्लेषण करें: वातावरण/प्रकाश/गहराई, वस्तुएँ, लोग, जानवर, इमारतें, गतिविधियाँ, आपसी संबंध, प्रमाण-आधारित तर्क, और पक्की बातें व अनिश्चित अनुमान अलग बताएं।',
    },
  },
  {
    id: 'compare',
    label: 'Compare',
    prompts: {
      English:
        'Compare all attached images side-by-side: similarities, exact differences with evidence, what changed, and flag anything uncertain.',
      Hinglish:
        'Sabhi attached images ko side-by-side compare karo: similarities, exact differences evidence ke saath, kya badla hai, aur jo unclear ho woh clearly batao.',
      Hindi:
        'सभी संलग्न चित्रों की तुलना करें: समानताएँ, प्रमाण सहित अंतर, क्या बदला है, और जो स्पष्ट न हो उसे अलग से बताएं।',
    },
  },
  {
    id: 'document',
    label: 'Read / Doc',
    prompts: {
      English:
        'Read all visible text line-by-line (mark unreadable parts as [unclear]), detect document type/title, extract key-value fields with confidence, and summarize.',
      Hinglish:
        'Saara visible text exact line-by-line padho (saaf na dikhe to [unclear]), document type/title pehchano, key fields confidence ke saath nikalo aur short summary do.',
      Hindi:
        'सभी स्पष्ट पाठ पंक्ति-दर-पंक्ति पढ़ें (अस्पष्ट को [unclear] लिखें), दस्तावेज़ का प्रकार/शीर्षक पहचानें, मुख्य फ़ील्ड विश्वास स्तर सहित निकालें और सारांश दें।',
    },
  },
  {
    id: 'explain',
    label: 'Explain',
    prompts: {
      English:
        'Explain step by step what is happening in this image, screen, page, or diagram using concrete visual evidence.',
      Hinglish:
        'Step-by-step samjhao ki is image, screen, page ya diagram mein kya ho raha hai — sirf visible evidence ke basis par.',
      Hindi:
        'ठोस दृश्य प्रमाणों के आधार पर चरण-दर-चरण समझाएं कि इस चित्र, स्क्रीन, पेज या आरेख में क्या हो रहा है।',
    },
  },
  {
    id: 'food',
    label: 'Food check',
    prompts: {
      English:
        'Identify the visible food or drink, serving context, confirmed items, uncertain ingredients, and a rough nutritional estimate.',
      Hinglish:
        'Isme kaunsa food ya drink hai, serving context, confirmed items aur uncertain ingredients alag batao, aur approximate nutrition estimate do.',
      Hindi:
        'दिखाई देने वाला भोजन या पेय पहचानें, पक्की व अनिश्चित सामग्री अलग बताएं, और अनुमानित पोषण जानकारी दें।',
    },
  },
];

const CATEGORY_META: Record<
  VisionEntityCategory,
  { label: string; icon: typeof Box; tone: string }
> = {
  object: { label: 'Object', icon: Box, tone: 'text-sky-300 border-sky-400/25 bg-sky-500/10' },
  person: { label: 'Person', icon: User, tone: 'text-violet-300 border-violet-400/25 bg-violet-500/10' },
  animal: { label: 'Animal', icon: PawPrint, tone: 'text-amber-300 border-amber-400/25 bg-amber-500/10' },
  building: { label: 'Building', icon: Building2, tone: 'text-cyan-300 border-cyan-400/25 bg-cyan-500/10' },
  surroundings: { label: 'Surroundings', icon: Trees, tone: 'text-emerald-300 border-emerald-400/25 bg-emerald-500/10' },
  activity: { label: 'Activity', icon: Activity, tone: 'text-rose-300 border-rose-400/25 bg-rose-500/10' },
};

const CONFIDENCE_STYLES: Record<VisionOverallConfidence, string> = {
  high: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300',
  medium: 'border-amber-500/30 bg-amber-500/12 text-amber-200',
  low: 'border-rose-500/30 bg-rose-500/12 text-rose-200',
};

const QUICK_FOLLOWUPS: Record<VisionLanguage, string[]> = {
  English: ['Read any visible text', 'Explain the activities in detail', 'What is unclear here?'],
  Hinglish: ['Isme koi text likha hai?', 'Activities aur detail mein batao', 'Kya cheez unclear hai?'],
  Hindi: ['इसमें कोई लिखा हुआ पाठ है?', 'गतिविधियाँ विस्तार से बताएं', 'क्या स्पष्ट नहीं है?'],
};

function readFileAsOptimizedImage(file: File): Promise<{
  dataUrl: string;
  base64: string;
  mimeType: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Selected image appears empty.'));
        return;
      }

      if (file.size <= 1_600_000) {
        resolve({
          dataUrl: rawDataUrl,
          base64: rawDataUrl.split(',')[1] ?? '',
          mimeType: file.type,
        });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({
          dataUrl: rawDataUrl,
          base64: rawDataUrl.split(',')[1] ?? '',
          mimeType: file.type,
        });
      };
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: rawDataUrl,
            base64: rawDataUrl.split(',')[1] ?? '',
            mimeType: file.type,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outMime = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
        const optimizedUrl = canvas.toDataURL(outMime, 0.86);
        resolve({
          dataUrl: optimizedUrl,
          base64: optimizedUrl.split(',')[1] ?? '',
          mimeType: outMime,
        });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function AnalysisCard({
  analysis,
  onSpeakText,
  onAskSuggestion,
  disabled,
}: {
  analysis: VisionAnalysis;
  onSpeakText: (text: string) => void;
  onAskSuggestion: (question: string) => void;
  disabled: boolean;
}) {
  const [copiedOcr, setCopiedOcr] = useState(false);

  const handleCopyOcr = async () => {
    if (!analysis.ocrText) return;
    try {
      await navigator.clipboard.writeText(analysis.ocrText);
      setCopiedOcr(true);
      window.setTimeout(() => setCopiedOcr(false), 1600);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="space-y-3">
      {/* Main reply, scene context & confidence */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#191920] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--acc, #FFB938)' }}>
                <Sparkles className="h-3 w-3" />
                Ultron Vision
              </span>
              {analysis.mode && (
                <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono uppercase text-[10px] text-zinc-300">
                  {analysis.mode}
                </span>
              )}
              {analysis.overallConfidence && (
                <span
                  className={`rounded-md border px-1.5 py-0.5 font-mono uppercase text-[10px] ${CONFIDENCE_STYLES[analysis.overallConfidence]}`}
                >
                  {analysis.overallConfidence} conf
                </span>
              )}
              {typeof analysis.imageCount === 'number' && analysis.imageCount > 1 && (
                <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  {analysis.imageCount} imgs
                </span>
              )}
              {typeof analysis.latencyMs === 'number' && (
                <span className="font-mono text-[10px] text-zinc-500">
                  {(analysis.latencyMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap">
              {analysis.reply || analysis.summary}
            </p>
            {analysis.summary && analysis.summary !== analysis.reply && (
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 whitespace-pre-wrap">
                {analysis.summary}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSpeakText(buildVisionSpeakText(analysis))}
            aria-label="Read analysis aloud"
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        {(analysis.sceneContext || analysis.happening) && (
          <div className="mt-3 space-y-2">
            {analysis.sceneContext && (
              <div className="rounded-xl border border-white/[0.07] bg-black/25 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  Deep scene context
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-200">{analysis.sceneContext}</p>
              </div>
            )}
            {analysis.happening && (
              <div className="rounded-xl border border-white/[0.07] bg-black/25 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  What is happening (with evidence)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-200">{analysis.happening}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-image Comparison */}
      {analysis.comparison && (
        <div className="rounded-2xl border border-violet-400/25 bg-[#14111D] p-4 space-y-3">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-violet-300">
            <GitCompare className="h-3.5 w-3.5" />
            Multi-image comparison
          </p>
          {analysis.comparison.overview && (
            <p className="text-xs leading-relaxed text-zinc-100">{analysis.comparison.overview}</p>
          )}
          {analysis.comparison.differences.length > 0 && (
            <div className="space-y-2">
              {analysis.comparison.differences.map((diff, idx) => (
                <div key={idx} className="rounded-xl border border-white/[0.08] bg-black/30 p-3 text-xs">
                  <p className="font-semibold text-violet-200">{diff.aspect}</p>
                  <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    <div className="rounded-lg bg-white/[0.04] p-2">
                      <span className="text-[10px] uppercase text-zinc-400">Image 1</span>
                      <p className="mt-0.5 text-zinc-200">{diff.imageA || '—'}</p>
                    </div>
                    <div className="rounded-lg bg-white/[0.04] p-2">
                      <span className="text-[10px] uppercase text-zinc-400">Image 2</span>
                      <p className="mt-0.5 text-zinc-200">{diff.imageB || '—'}</p>
                    </div>
                  </div>
                  {diff.evidence && (
                    <p className="mt-1.5 text-[11px] text-zinc-400">Evidence: {diff.evidence}</p>
                  )}
                </div>
              ))}
            </div>
          )}
          {analysis.comparison.similarities.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase text-emerald-300">Similarities</p>
              <ul className="mt-1 list-disc list-inside space-y-0.5 text-xs text-zinc-300">
                {analysis.comparison.similarities.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {analysis.comparison.changes.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase text-amber-300">Notable changes</p>
              <ul className="mt-1 list-disc list-inside space-y-0.5 text-xs text-zinc-300">
                {analysis.comparison.changes.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Clarification needed */}
      {analysis.clarifyingQuestion && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5">
          <div className="flex items-start gap-2.5">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                Clarification needed
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-100">
                {analysis.clarifyingQuestion}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Document understanding */}
      {analysis.documentInfo && (
        <div className="rounded-2xl border border-cyan-400/25 bg-[#0F151B] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-cyan-300">
              <FileSearch className="h-3.5 w-3.5" />
              Document understanding
            </p>
            {analysis.documentInfo.docType && (
              <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-medium text-cyan-200">
                {analysis.documentInfo.docType}
              </span>
            )}
          </div>
          {analysis.documentInfo.title && (
            <p className="text-xs font-semibold text-white">{analysis.documentInfo.title}</p>
          )}
          {analysis.documentInfo.summary && (
            <p className="text-xs leading-relaxed text-zinc-300">{analysis.documentInfo.summary}</p>
          )}
          {analysis.documentInfo.keyFields.length > 0 && (
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-black/30">
              {analysis.documentInfo.keyFields.map((f, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3 px-3 py-2 text-xs">
                  <span className="text-zinc-400 shrink-0">{f.key}</span>
                  <span className="text-right font-medium text-zinc-100">
                    {f.value}
                    {f.confidence === 'uncertain' && (
                      <span className="ml-1.5 rounded bg-amber-500/20 px-1 text-[9px] uppercase text-amber-200">
                        uncertain
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* OCR block */}
      {analysis.ocrText && (
        <div className="rounded-2xl border border-sky-400/25 bg-[#0F131B] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-300">
              <FileText className="h-3.5 w-3.5" />
              Visible text (OCR)
            </p>
            <button
              type="button"
              onClick={handleCopyOcr}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.09] cursor-pointer"
            >
              {copiedOcr ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              <span>{copiedOcr ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="mt-2 max-h-56 overflow-auto rounded-xl bg-black/40 p-3 font-mono text-xs leading-relaxed text-zinc-100 whitespace-pre-wrap break-words ultron-scroll">
            {analysis.ocrText}
          </pre>
        </div>
      )}

      {/* Activities & Actions */}
      {analysis.activities && analysis.activities.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#191920] p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            <Activity className="h-3.5 w-3.5" style={{ color: 'var(--acc, #FFB938)' }} />
            Activities & actions
          </p>
          <ul className="mt-2.5 space-y-2">
            {analysis.activities.map((act, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-white/[0.06] bg-black/25 p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-zinc-100">{act.actor}</span>
                  <span className="text-zinc-400">→</span>
                  <span className="font-medium text-rose-200">{act.action}</span>
                  {act.confidence === 'uncertain' && (
                    <span className="rounded bg-amber-500/20 px-1 text-[9px] font-semibold uppercase text-amber-200">
                      uncertain
                    </span>
                  )}
                </div>
                {act.evidence && (
                  <p className="mt-1 text-[11px] text-zinc-400">Evidence: {act.evidence}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Entities */}
      {analysis.entities.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#191920] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            Detected entities
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {analysis.entities.map((ent, idx) => {
              const meta = CATEGORY_META[ent.category] ?? CATEGORY_META.object;
              const Icon = meta.icon;
              return (
                <div
                  key={`${ent.label}_${idx}`}
                  className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 text-xs ${meta.tone}`}
                >
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-zinc-100">{ent.label}</span>
                      <span className="text-[10px] opacity-80">{meta.label}</span>
                      {ent.confidence === 'uncertain' && (
                        <span className="rounded bg-amber-500/20 px-1 text-[9px] font-semibold uppercase text-amber-200">
                          uncertain
                        </span>
                      )}
                    </div>
                    {ent.details && (
                      <p className="mt-0.5 text-[11px] text-zinc-300/90">{ent.details}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Relationships */}
      {analysis.relationships.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#191920] p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            <Link2 className="h-3.5 w-3.5 text-rose-400" />
            Object relationships
          </p>
          <ul className="mt-2.5 space-y-2">
            {analysis.relationships.map((rel, idx) => (
              <li
                key={`${rel.subject}_${rel.object}_${idx}`}
                className="rounded-xl border border-white/[0.06] bg-black/25 p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-zinc-100">
                  <span className="font-semibold">{rel.subject}</span>
                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-medium text-rose-300">
                    {rel.relation}
                  </span>
                  <span className="font-semibold">{rel.object}</span>
                </div>
                {rel.evidence && (
                  <p className="mt-1 text-[11px] text-zinc-400">Evidence: {rel.evidence}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Evidence-based reasoning */}
      {analysis.reasoningSteps && analysis.reasoningSteps.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#191920] p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            <ListChecks className="h-3.5 w-3.5 text-emerald-400" />
            Evidence-based reasoning
          </p>
          <ol className="mt-2.5 space-y-2 list-decimal list-inside">
            {analysis.reasoningSteps.map((rs, idx) => (
              <li key={idx} className="text-xs text-zinc-200">
                <span className="font-medium">{rs.step}</span>
                {rs.evidence && (
                  <p className="mt-0.5 pl-4 text-[11px] text-zinc-400">Cue: {rs.evidence}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Confirmed vs Uncertain */}
      {(analysis.confirmedObservations.length > 0 || analysis.uncertainGuesses.length > 0) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {analysis.confirmedObservations.length > 0 && (
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirmed
              </p>
              <ul className="mt-2 space-y-2">
                {analysis.confirmedObservations.map((obs, idx) => (
                  <li key={idx} className="text-xs">
                    <p className="font-medium text-zinc-100">{obs.claim}</p>
                    {obs.evidence && (
                      <p className="mt-0.5 text-[11px] text-emerald-200/75">{obs.evidence}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.uncertainGuesses.length > 0 && (
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-3.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Uncertain / unclear
              </p>
              <ul className="mt-2 space-y-2">
                {analysis.uncertainGuesses.map((item, idx) => (
                  <li key={idx} className="text-xs">
                    <p className="font-medium text-amber-100">{item.guess}</p>
                    {item.reason && (
                      <p className="mt-0.5 text-[11px] text-amber-200/75">{item.reason}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Suggested follow-ups */}
      {analysis.suggestedQuestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {analysis.suggestedQuestions.map((q, idx) => (
            <button
              key={`${q}_${idx}`}
              type="button"
              disabled={disabled}
              onClick={() => onAskSuggestion(q)}
              className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-zinc-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function VisionView({ settings, onSpeakText }: VisionViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const initialSession = useRef(safeLoadVisionSession()).current;

  const [visionLang, setVisionLang] = useState<VisionLanguage>(
    initialSession?.language ?? settings.language
  );
  const [selectedMode, setSelectedMode] = useState<PresetMode>(
    initialSession?.selectedMode ?? 'scene'
  );
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [dragging, setDragging] = useState(false);

  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [restoredLabels, setRestoredLabels] = useState<string[]>(
    initialSession && initialSession.turns.length > 0 ? initialSession.imageLabels : []
  );

  const [prompt, setPrompt] = useState(
    MODE_PRESETS.find((p) => p.id === (initialSession?.selectedMode ?? 'scene'))?.prompts[
      initialSession?.language ?? settings.language
    ] ?? MODE_PRESETS[0].prompts.Hinglish
  );
  const [followUp, setFollowUp] = useState('');
  const [turns, setTurns] = useState<VisionTurn[]>(initialSession?.turns ?? []);
  const [lastAnalysis, setLastAnalysis] = useState<VisionAnalysis | null>(
    initialSession?.lastAnalysis ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (turns.length === 0 && !lastAnalysis) return;
    safeSaveVisionSession({
      language: visionLang,
      selectedMode,
      imageLabels: images.length > 0 ? images.map((i) => i.label) : restoredLabels,
      turns,
      lastAnalysis,
    });
  }, [visionLang, selectedMode, images, restoredLabels, turns, lastAnalysis]);

  useEffect(() => {
    if (turns.length > 0) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turns.length, loading]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const clearConversation = () => {
    setTurns([]);
    setLastAnalysis(null);
    setFollowUp('');
    setRestoredLabels([]);
    setError(null);
    clearVisionSession();
  };

  const resetAll = () => {
    stopCamera();
    setImages([]);
    clearConversation();
  };

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setError(null);
    stopCamera();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera access is unavailable here. Use Upload Photo to analyze images.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setError('Could not open camera. Check permission or upload photos instead.');
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const attachment: ImageAttachment = {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `Capture ${images.length + 1} (${canvas.width}×${canvas.height})`,
      dataUrl,
      base64: dataUrl.split(',')[1] ?? '',
      mimeType: 'image/jpeg',
    };
    setImages((prev) => {
      const next = [...prev, attachment].slice(0, MAX_IMAGES);
      if (next.length >= 2) {
        setSelectedMode('compare');
        setPrompt(MODE_PRESETS.find((p) => p.id === 'compare')!.prompts[visionLang]);
      }
      return next;
    });
    setRestoredLabels([]);
    stopCamera();
  };

  const ingestFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setError(null);
    const remainingSlots = MAX_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setError(`Maximum ${MAX_IMAGES} images can be attached at once.`);
      return;
    }
    const valid = arr
      .filter((f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type))
      .slice(0, remainingSlots);
    if (valid.length === 0) {
      setError('Please pick JPEG, PNG, or WebP images.');
      return;
    }

    try {
      const loaded: ImageAttachment[] = [];
      for (const file of valid) {
        const optimized = await readFileAsOptimizedImage(file);
        loaded.push({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: file.name || `Image ${images.length + loaded.length + 1}`,
          dataUrl: optimized.dataUrl,
          base64: optimized.base64,
          mimeType: optimized.mimeType,
        });
      }
      stopCamera();
      setImages((prev) => {
        const next = [...prev, ...loaded].slice(0, MAX_IMAGES);
        if (next.length >= 2) {
          setSelectedMode('compare');
          setPrompt(MODE_PRESETS.find((p) => p.id === 'compare')!.prompts[visionLang]);
        }
        return next;
      });
      setRestoredLabels([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image(s).');
    }
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length < 2 && selectedMode === 'compare') {
        setSelectedMode('scene');
        setPrompt(MODE_PRESETS.find((p) => p.id === 'scene')!.prompts[visionLang]);
      }
      return next;
    });
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      void ingestFiles(files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length > 0) {
      void ingestFiles(e.dataTransfer.files);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      void ingestFiles(files);
    }
  };

  const handleSwitchCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const handleSelectMode = (modeId: PresetMode) => {
    setSelectedMode(modeId);
    const preset = MODE_PRESETS.find((p) => p.id === modeId);
    if (preset) {
      setPrompt(preset.prompts[visionLang]);
    }
  };

  const handleSelectLanguage = (lang: VisionLanguage) => {
    setVisionLang(lang);
    const preset = MODE_PRESETS.find((p) => p.id === selectedMode);
    if (preset && turns.length === 0) {
      setPrompt(preset.prompts[lang]);
    }
  };

  const runVisionRequest = async (question: string, mode: VisionMode, isFollowUp: boolean) => {
    if (loading) return;
    if (images.length === 0) {
      setError('Upload or capture at least one image first.');
      return;
    }
    if (mode === 'compare' && images.length < 2) {
      setError('Add a second image to use Compare mode.');
      return;
    }
    const trimmed = question.trim();
    if (!trimmed) return;

    const ocrRequested = detectOcrIntent(trimmed, mode) || detectDocumentIntent(trimmed, mode);
    const priorHistory = isFollowUp
      ? turns
          .filter((t) => !t.error)
          .slice(-10)
          .map((t) => ({ role: t.role, text: t.text }))
      : [];

    const userTurn: VisionTurn = {
      id: `v_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      language: visionLang,
      mode,
      timestamp: Date.now(),
      imageLabels: images.map((i) => i.label),
    };

    setTurns((prev) => (isFollowUp ? [...prev, userTurn] : [userTurn]));
    setLoading(true);
    setError(null);
    if (isFollowUp) setFollowUp('');

    try {
      const res = await fetch('/api/ultron/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: images.map((img, idx) => ({
            imageBase64: img.base64,
            mimeType: img.mimeType,
            label: img.label || `Image ${idx + 1}`,
          })),
          prompt: trimmed,
          language: visionLang,
          mode,
          ocrRequested,
          history: priorHistory,
          previousAnalysis: isFollowUp ? lastAnalysis : null,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        analysis?: VisionAnalysis;
        modelUsed?: string;
        latencyMs?: number;
        imageCount?: number;
        error?: string;
      };

      if (!res.ok) {
        const msg =
          data.error ||
          (res.status === 413
            ? 'Images are too large. Please try smaller or fewer photos.'
            : `Vision analysis failed (HTTP ${res.status}).`);
        setError(msg);
        setTurns((prev) => [
          ...prev,
          {
            id: `v_e_${Date.now()}`,
            role: 'assistant',
            text: msg,
            language: visionLang,
            timestamp: Date.now(),
            error: true,
          },
        ]);
        return;
      }

      const analysis: VisionAnalysis = data.analysis ?? {
        summary: data.reply || 'No response received.',
        entities: [],
        relationships: [],
        happening: '',
        confirmedObservations: [],
        uncertainGuesses: [],
        ocrText: '',
        clarifyingQuestion: '',
        suggestedQuestions: [],
        reply: data.reply || 'No response received.',
        mode,
        modelUsed: data.modelUsed,
        latencyMs: data.latencyMs,
        imageCount: data.imageCount ?? images.length,
      };

      setLastAnalysis(analysis);
      setTurns((prev) => [
        ...prev,
        {
          id: `v_a_${Date.now()}`,
          role: 'assistant',
          text: analysis.reply || analysis.summary,
          language: visionLang,
          mode,
          analysis,
          timestamp: Date.now(),
        },
      ]);

      if (settings.autoSpeak) {
        onSpeakText(buildVisionSpeakText(analysis));
      }
    } catch {
      const msg = 'Network error while analyzing image(s). Check your connection and retry.';
      setError(msg);
      setTurns((prev) => [
        ...prev,
        {
          id: `v_e_${Date.now()}`,
          role: 'assistant',
          text: msg,
          language: visionLang,
          timestamp: Date.now(),
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleFollowUpKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (followUp.trim() && images.length > 0 && !loading) {
        void runVisionRequest(followUp, 'followup', true);
      }
    }
  };

  const activePreview = images[images.length - 1] ?? null;

  const accentColor = ACCENTS[settings.accent]?.c ?? '#FFB938';
  const accentInk = getAccentInk(accentColor);

  return (
    <div
      className="m3-screen mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 lg:py-8"
      onPaste={handlePaste}
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-white/[0.06]">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-white">Vision</h1>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Scene analysis · Compare up to 4 images · OCR & documents
          </p>
        </div>

        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.06] bg-[#141419] p-1 ultron-scroll">
          {LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => handleSelectLanguage(lang)}
              className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
                visionLang === lang ? '' : 'text-[#A1A1AA] hover:text-white'
              }`}
              style={
                visionLang === lang
                  ? { backgroundColor: accentColor, color: accentInk }
                  : undefined
              }
            >
              {lang}
            </button>
          ))}
        </div>

        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileUpload}
          className="hidden"
          aria-label="Upload one or more images for analysis"
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Camera Capture + Multi-Image Tray + Mode Controls */}
        <section className="space-y-4 lg:col-span-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-3xl border transition-colors bg-[#191920] ${
              dragging ? 'border-rose-500 bg-rose-500/10' : 'border-white/10'
            }`}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />

            {activePreview && !cameraActive && (
              <img
                src={activePreview.dataUrl}
                alt={activePreview.label}
                className="h-full w-full object-contain bg-black/55"
              />
            )}

            {activePreview && !cameraActive && (
              <div className="absolute left-3 bottom-3 max-w-[calc(100%-24px)] truncate rounded-lg bg-black/70 px-2.5 py-1 text-[11px] text-zinc-200 backdrop-blur-md">
                {images.length > 1
                  ? `${images.length} images attached · ${activePreview.label}`
                  : activePreview.label}
              </div>
            )}

            {!cameraActive && !activePreview && (
              <div className="flex flex-col items-center px-6 text-center">
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-3xl"
                  style={{ backgroundColor: `${accentColor}1F`, color: accentColor }}
                >
                  <ScanEye className="h-8 w-8" />
                </div>
                <p className="mt-4 text-sm font-semibold text-white">
                  Upload 1–4 images, drop, paste, or capture
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#A1A1AA]">
                  Scene analysis, side-by-side comparison, OCR/documents, and follow-up Q&A.
                </p>
                <div className="mt-5 grid w-full max-w-xs grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void startCamera(facingMode)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-semibold transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: accentInk }}
                  >
                    <Camera className="h-4 w-4 shrink-0" />
                    <span>Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#191920] px-4 text-xs font-semibold text-white hover:bg-[#22222B] cursor-pointer whitespace-nowrap"
                  >
                    <ImagePlus className="h-4 w-4 shrink-0" />
                    <span>Upload</span>
                  </button>
                </div>
              </div>
            )}

            {cameraActive && (
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  aria-label="Switch camera"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md hover:bg-black/85 cursor-pointer"
                >
                  <SwitchCamera className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={captureFrame}
                  className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full px-6 text-xs font-semibold shadow-lg cursor-pointer"
                  style={{ backgroundColor: accentColor, color: accentInk }}
                >
                  <Camera className="h-4 w-4" />
                  <span>Capture</span>
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  aria-label="Close camera"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md hover:bg-black/85 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Multi-image tray */}
          {images.length > 0 && (
            <div className="space-y-2">
              <div className="grid grid-cols-4 gap-2">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-white/12 bg-black/50"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.label}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] text-white">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      aria-label={`Remove ${img.label}`}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-600 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {images.length < MAX_IMAGES && (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/20 bg-white/[0.02] text-[10px] text-zinc-400 hover:border-rose-500/50 hover:text-zinc-200 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Clear all</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Add image ({images.length}/{MAX_IMAGES})</span>
                </button>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Capture</span>
                </button>
              </div>
            </div>
          )}

          {/* Mode selector & prompt */}
          <div className="rounded-3xl border border-white/[0.06] bg-[#191920] p-4 sm:p-5">
            <h2 className="text-sm font-display font-semibold text-white">Inspection mode</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {MODE_PRESETS.map((preset) => {
                const active = selectedMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectMode(preset.id)}
                    className={`min-h-[44px] rounded-2xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? ''
                        : 'border border-white/[0.06] bg-[#141419] text-[#E4E4E7] hover:bg-white/[0.06]'
                    }`}
                    style={
                      active
                        ? { backgroundColor: accentColor, color: accentInk }
                        : undefined
                    }
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {selectedMode === 'compare' && images.length < 2 && (
              <p className="mt-3 rounded-2xl border border-[#FFB938]/25 bg-[#FFB938]/10 px-3.5 py-2.5 text-xs text-[#FFE2A8]">
                Add at least 2 images to run a side-by-side comparison.
              </p>
            )}

            <label htmlFor="vision-prompt" className="mt-4 block text-xs text-[#A1A1AA]">
              Question for {images.length > 1 ? `these ${images.length} images` : 'this image'}
            </label>
            <textarea
              id="vision-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-white/[0.08] bg-[#141419] p-3.5 text-sm text-white placeholder:text-[#71717A] focus:border-white/25 focus:outline-none"
            />

            <button
              type="button"
              disabled={images.length === 0 || loading || (selectedMode === 'compare' && images.length < 2)}
              onClick={() => void runVisionRequest(prompt, selectedMode, false)}
              className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-transform active:scale-[0.98] cursor-pointer"
              style={{ backgroundColor: accentColor, color: accentInk }}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanEye className="h-4 w-4" />}
              <span>
                {loading
                  ? 'Analyzing…'
                  : selectedMode === 'compare'
                  ? `Compare ${images.length} images`
                  : images.length > 1
                  ? `Analyze ${images.length} images`
                  : 'Analyze image'}
              </span>
            </button>

            {error && (
              <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {error}
              </p>
            )}
          </div>
        </section>

        {/* Right column: Persistent Visual Conversation Thread */}
        <section className="flex flex-col rounded-3xl border border-white/[0.08] bg-[#191920] lg:col-span-7 min-h-[520px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-display font-semibold text-white">Visual Conversation</h2>
              <p className="text-[11px] text-zinc-400">
                {images.length > 0
                  ? `${images.length} active image${images.length > 1 ? 's' : ''} retained for pixel-grounded follow-ups`
                  : restoredLabels.length > 0
                  ? 'Previous conversation restored · re-attach image(s) to continue'
                  : 'Upload or capture images to begin'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {turns.length > 0 && (
                <>
                  <span className="rounded-lg bg-white/[0.06] px-2 py-1 font-mono text-[10px] text-zinc-300">
                    {Math.ceil(turns.length / 2)} {Math.ceil(turns.length / 2) === 1 ? 'turn' : 'turns'}
                  </span>
                  <button
                    type="button"
                    onClick={clearConversation}
                    aria-label="Clear saved conversation"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {images.length === 0 && restoredLabels.length > 0 && turns.length > 0 && (
            <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-100">
              <span>
                Saved context from: <strong className="font-medium">{restoredLabels.join(', ')}</strong>. Re-upload image(s) to ask new pixel-based questions.
              </span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rounded-lg bg-amber-500/20 px-2.5 py-1 font-medium text-amber-100 hover:bg-amber-500/30 cursor-pointer"
              >
                Re-attach
              </button>
            </div>
          )}

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 ultron-scroll max-h-[65dvh]">
            {turns.length === 0 && !loading && (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center px-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-zinc-400">
                  <MessageSquare className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-medium text-zinc-200">
                  Conversational Visual Intelligence
                </p>
                <p className="mt-1 max-w-sm text-xs text-zinc-500">
                  Analyze scenes in depth, recognize activities, compare up to 4 images side-by-side, and read structured documents/OCR — all in English, Hinglish, or Hindi.
                </p>
              </div>
            )}

            {turns.map((turn) => (
              <div key={turn.id} className={turn.role === 'user' ? 'flex justify-end' : 'block'}>
                {turn.role === 'user' ? (
                  <div
                    className="max-w-[88%] rounded-3xl rounded-br-lg px-4 py-2.5 text-sm font-medium"
                    style={{ backgroundColor: accentColor, color: accentInk }}
                  >
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                  </div>
                ) : turn.error ? (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                    {turn.text}
                  </div>
                ) : turn.analysis ? (
                  <AnalysisCard
                    analysis={turn.analysis}
                    onSpeakText={onSpeakText}
                    onAskSuggestion={(q) => void runVisionRequest(q, 'followup', true)}
                    disabled={loading || images.length === 0}
                  />
                ) : (
                  <div className="rounded-2xl border border-white/[0.06] bg-[#191920] p-4 text-sm text-white whitespace-pre-wrap">
                    {turn.text}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-[#191920] px-4 py-3 text-xs text-[#E4E4E7]">
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: accentColor }} />
                <span>
                  {images.length > 1
                    ? `Comparing ${images.length} images with visible evidence…`
                    : 'Inspecting scene, activities, relationships & evidence…'}
                </span>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {/* Follow-up input */}
          <div className="border-t border-white/[0.08] p-4">
            {images.length > 0 && turns.length > 0 && (
              <div className="mb-2.5 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 ultron-scroll sm:flex-wrap sm:overflow-visible sm:pb-0">
                {QUICK_FOLLOWUPS[visionLang].map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      void runVisionRequest(
                        q,
                        q.toLowerCase().includes('text') || q.includes('पाठ') ? 'document' : 'followup',
                        true
                      )
                    }
                    className="shrink-0 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/30 hover:bg-white/[0.08] hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <textarea
                rows={1}
                value={followUp}
                disabled={images.length === 0 || loading}
                onChange={(e) => setFollowUp(e.target.value)}
                onKeyDown={handleFollowUpKeyDown}
                placeholder={
                  images.length > 0
                    ? visionLang === 'Hindi'
                      ? 'इसी इमेज के बारे में अगला सवाल पूछें…'
                      : visionLang === 'Hinglish'
                      ? 'Isi image(s) ke baare mein follow-up sawaal poochho…'
                      : 'Ask a follow-up question about these image(s)…'
                    : 'Upload or capture image(s) first…'
                }
                className="min-h-[44px] max-h-28 flex-1 resize-none rounded-xl border border-white/12 bg-[#141419] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none disabled:opacity-45"
              />
              <button
                type="button"
                disabled={images.length === 0 || !followUp.trim() || loading}
                onClick={() => void runVisionRequest(followUp, 'followup', true)}
                aria-label="Send follow-up question"
                className="flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl disabled:opacity-40 disabled:cursor-not-allowed transition-transform active:scale-[0.96] cursor-pointer"
                style={{ backgroundColor: accentColor, color: accentInk }}
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
