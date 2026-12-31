import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  type MemoryCategory,
  type MemoryItem,
  type MemorySourceType,
  type MorningBriefResult,
  type UserProfile,
} from '../types/synq';
import { generateMorningBrief, parseBrainDump } from '../lib/synqApi';
import { addParsedMemories, deleteMemory, toggleMemoryCompleted } from '../lib/synqDb';

export interface SyncPrefill {
  title: string;
  area?: string;
  vibe?: string;
  timeWindowHint?: string;
}

interface StreamViewProps {
  uid: string;
  profile: UserProfile;
  memories: MemoryItem[];
  activePlanTitles: string[];
  focusedMemoryId: string | null;
  onClearFocusedMemory: () => void;
  onStartSync: (prefill: SyncPrefill) => void;
  onLoadStarterPack: () => Promise<void>;
  seedingStarter: boolean;
}

const SAMPLE_DUMPS = [
  'Sam raved about Kiln in Soho for Thai skewers—must book next Friday.',
  'Remind me to renew my passport before April 20 and ask Maya about vegan brunch spots.',
  'Gift idea for Alex: pour-over ceramic dripper from Kinto, around £35.',
];

const CATEGORIES: Array<'ALL' | MemoryCategory> = [
  'ALL',
  'PLACE',
  'TASK',
  'IDEA',
  'PERSON_NOTE',
  'GIFT',
  'HANGOUT_TRIGGER',
];

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => BrowserSpeechRecognition;
  webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
};

function formatShortDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function StreamView({
  uid,
  profile,
  memories,
  activePlanTitles,
  focusedMemoryId,
  onClearFocusedMemory,
  onStartSync,
  onLoadStarterPack,
  seedingStarter,
}: StreamViewProps) {
  const [dumpText, setDumpText] = useState('');
  const [sourceType, setSourceType] = useState<MemorySourceType>('TEXT');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MemoryCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [brief, setBrief] = useState<MorningBriefResult | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!focusedMemoryId) return;
    setCategoryFilter('ALL');
    setSearchQuery('');
    const timer = window.setTimeout(() => {
      const el = itemRefs.current[focusedMemoryId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
    const clearTimer = window.setTimeout(() => onClearFocusedMemory(), 3800);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  }, [focusedMemoryId, onClearFocusedMemory]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          return;
        }
      }
    };
  }, []);

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memories.filter((m) => {
      if (categoryFilter !== 'ALL' && m.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        m.cleanSummary.toLowerCase().includes(q) ||
        m.rawText.toLowerCase().includes(q) ||
        (m.locationOrVenue || '').toLowerCase().includes(q) ||
        m.peopleMentioned.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [memories, categoryFilter, searchQuery]);

  const handleToggleVoice = (): void => {
    setVoiceNote(null);
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as SpeechWindow;
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setVoiceNote('Voice dictation is unavailable in this browser. Type your thought directly.');
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = 'en-GB';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (event) => {
        const chunks: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const phrase = event.results[i]?.[0]?.transcript;
          if (phrase) chunks.push(phrase);
        }
        const transcript = chunks.join(' ').trim();
        if (transcript) {
          setDumpText((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
          setSourceType('VOICE');
        }
      };
      rec.onerror = () => {
        setVoiceNote('Could not capture audio. Check microphone permission and try again.');
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setVoiceNote('Could not start voice dictation.');
      setListening(false);
    }
  };

  const handleSubmitDump = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const trimmed = dumpText.trim();
    if (!trimmed || saving) return;

    setSaving(true);
    setError(null);
    setSaveFeedback(null);
    try {
      const parsed = await parseBrainDump(trimmed, profile.homeArea || 'London');
      if (parsed.length === 0) {
        setError('Synq could not extract a clear memory. Try adding a little more context.');
        return;
      }
      await addParsedMemories(uid, trimmed, sourceType, parsed);
      setDumpText('');
      setSourceType('TEXT');
      setSaveFeedback(
        parsed.length === 1
          ? `Saved 1 ${CATEGORY_LABELS[parsed[0].category].toLowerCase()} note.`
          : `Saved ${parsed.length} structured memories.`
      );
      window.setTimeout(() => setSaveFeedback(null), 3200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save brain dump.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateBrief = async (): Promise<void> => {
    if (briefLoading) return;
    setBriefLoading(true);
    setBriefError(null);
    try {
      const res = await generateMorningBrief(
        profile.displayName,
        profile.homeArea,
        memories,
        activePlanTitles
      );
      setBrief(res);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Could not prepare morning brief.');
    } finally {
      setBriefLoading(false);
    }
  };

  const handleToggleDone = async (mem: MemoryItem): Promise<void> => {
    try {
      await toggleMemoryCompleted(uid, mem.id, !mem.completed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const handleDelete = async (memId: string): Promise<void> => {
    try {
      await deleteMemory(uid, memId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete memory.');
    }
  };

  const handleTriggerSyncFromMemory = (mem: MemoryItem): void => {
    const names =
      mem.triggerHangoutWith.length > 0 ? mem.triggerHangoutWith : mem.peopleMentioned;
    const title =
      names.length > 0
        ? `Catch up with ${names.slice(0, 2).join(' & ')}`
        : mem.locationOrVenue
          ? `Visit ${mem.locationOrVenue}`
          : mem.cleanSummary.slice(0, 60);
    onStartSync({
      title,
      area: mem.locationOrVenue || profile.homeArea || 'Central London',
      vibe: mem.cleanSummary.slice(0, 140),
    });
  };

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-[#6694FF] mb-1">Daily Brief</div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#F4F6FB]">
              {brief ? brief.headline : `Good to see you, ${profile.displayName.split(' ')[0]}`}
            </h2>
            <p className="text-sm text-[#9AA5BC] leading-relaxed mt-1.5">
              {brief
                ? brief.summary
                : memories.length > 0
                  ? 'Generate a quick brief to surface upcoming tasks, saved spots, and people worth messaging.'
                  : 'Add a few thoughts below or load starter memories to unlock your daily brief.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={briefLoading || memories.length === 0}
            className="min-h-[42px] px-4 rounded-xl bg-[#121826] hover:bg-[#192135] border border-[#28334E] disabled:opacity-50 text-sm font-medium text-[#F4F6FB] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {briefLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#6694FF]" />
                Preparing…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#6694FF]" />
                {brief ? 'Refresh brief' : 'Generate brief'}
              </>
            )}
          </button>
        </div>

        {briefError && <p className="mt-3 text-xs text-rose-400">{briefError}</p>}

        {brief && (brief.resurfacedMemoryId || brief.suggestedAction) && (
          <div className="mt-4 pt-4 border-t border-[#1C2438] flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="text-[#9AA5BC]">
              {brief.resurfacedReason && (
                <span>{brief.resurfacedReason}</span>
              )}
              {brief.suggestedAction && (
                <span className="text-[#F4F6FB]">
                  {brief.resurfacedReason ? ' · ' : ''}
                  {brief.suggestedAction}
                </span>
              )}
            </div>
            {brief.resurfacedMemoryId && memories.some((m) => m.id === brief.resurfacedMemoryId) && (
              <button
                type="button"
                onClick={() => {
                  const target = itemRefs.current[brief.resurfacedMemoryId as string];
                  target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="text-xs font-medium text-[#6694FF] hover:text-[#8FB1FF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Jump to memory →
              </button>
            )}
          </div>
        )}
      </section>

      <section>
        <form
          onSubmit={handleSubmitDump}
          className="rounded-2xl bg-[#0D111B] border border-[#1C2438] focus-within:border-[#1C58F2] transition-colors p-4 sm:p-5"
        >
          <label htmlFor="synq-dump-input" className="block text-xs font-medium text-[#9AA5BC] mb-2">
            Drop a thought, place, reminder, or hangout idea
          </label>
          <textarea
            id="synq-dump-input"
            value={dumpText}
            onChange={(e) => {
              setDumpText(e.target.value);
              if (sourceType === 'VOICE' && e.target.value.trim() === '') setSourceType('TEXT');
            }}
            rows={3}
            maxLength={2000}
            placeholder="e.g. Sam loved Dishoom King's Cross for Friday breakfast, also remind me to buy Mum's birthday card before Thursday…"
            className="w-full bg-transparent text-[#F4F6FB] placeholder:text-[#68738B] text-sm sm:text-base leading-relaxed resize-none focus:outline-none"
          />

          <div className="mt-4 pt-3 border-t border-[#1C2438] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleVoice}
                aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  listening
                    ? 'bg-rose-950/50 border-rose-500/60 text-rose-300'
                    : 'bg-[#121826] hover:bg-[#192135] border-[#28334E] text-[#F4F6FB]'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#6694FF]" />}
                {listening ? 'Stop' : 'Voice'}
              </button>
              <span className="text-xs text-[#68738B] font-mono-tabular hidden sm:inline">
                {dumpText.length}/2000
              </span>
            </div>

            <button
              type="submit"
              disabled={saving || dumpText.trim().length === 0}
              className="min-h-[44px] px-5 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Structuring…
                </>
              ) : (
                'Save to Stream'
              )}
            </button>
          </div>
        </form>

        {voiceNote && <p className="mt-2.5 text-xs text-amber-300">{voiceNote}</p>}
        {saveFeedback && <p className="mt-2.5 text-xs text-emerald-400">{saveFeedback}</p>}
        {error && <p className="mt-2.5 text-xs text-rose-400">{error}</p>}

        {memories.length < 2 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_DUMPS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setDumpText(sample)}
                className="text-left text-xs text-[#9AA5BC] hover:text-[#F4F6FB] bg-[#0D111B] hover:bg-[#121826] border border-[#1C2438] rounded-xl px-3 py-2 transition-colors cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 -mx-1 px-1">
            {CATEGORIES.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1C58F2] text-white'
                      : 'text-[#9AA5BC] hover:text-[#F4F6FB] hover:bg-[#121826]'
                  }`}
                >
                  {cat === 'ALL' ? 'All' : CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-[#68738B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter memories…"
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#0D111B] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
            />
          </div>
        </div>

        {memories.length === 0 ? (
          <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-8 sm:p-10 text-center">
            <h3 className="font-display text-lg font-semibold text-[#F4F6FB]">
              Your stream is empty
            </h3>
            <p className="text-sm text-[#9AA5BC] mt-1.5 max-w-md mx-auto">
              Capture your first note above or load five sample memories and starter contacts to
              explore Recall and Sync right away.
            </p>
            <button
              type="button"
              onClick={() => void onLoadStarterPack()}
              disabled={seedingStarter}
              className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {seedingStarter ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading starter memories…
                </>
              ) : (
                'Load starter memories'
              )}
            </button>
          </div>
        ) : filteredMemories.length === 0 ? (
          <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-8 text-center">
            <p className="text-sm text-[#9AA5BC]">No memories match this filter.</p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('ALL');
                setSearchQuery('');
              }}
              className="mt-3 text-xs font-medium text-[#6694FF] hover:text-[#8FB1FF] cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] divide-y divide-[#1C2438]">
            {filteredMemories.map((mem) => {
              const isHighlighted = focusedMemoryId === mem.id;
              const canStartSync =
                mem.category === 'HANGOUT_TRIGGER' ||
                mem.category === 'PLACE' ||
                mem.triggerHangoutWith.length > 0;
              return (
                <div
                  key={mem.id}
                  ref={(el) => {
                    itemRefs.current[mem.id] = el;
                  }}
                  className={`p-4 sm:p-5 transition-colors ${
                    isHighlighted ? 'bg-[#1C58F2]/12' : 'hover:bg-[#121826]/70'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {mem.category === 'TASK' ? (
                      <button
                        type="button"
                        onClick={() => void handleToggleDone(mem)}
                        aria-label={mem.completed ? 'Mark task incomplete' : 'Mark task done'}
                        className="mt-0.5 text-[#6694FF] hover:text-[#8FB1FF] shrink-0 min-w-[28px] min-h-[28px] flex items-center justify-center cursor-pointer"
                      >
                        {mem.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <Circle className="w-5 h-5 text-[#68738B]" />
                        )}
                      </button>
                    ) : null}

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm sm:text-base leading-snug ${
                          mem.completed ? 'line-through text-[#68738B]' : 'text-[#F4F6FB]'
                        }`}
                      >
                        {mem.cleanSummary}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#68738B]">
                        <span className="font-medium text-[#6694FF]">
                          {CATEGORY_LABELS[mem.category]}
                        </span>
                        {mem.peopleMentioned.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-[#9AA5BC]">
                              {mem.peopleMentioned.join(', ')}
                            </span>
                          </>
                        )}
                        {mem.locationOrVenue && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-[#9AA5BC]">
                              <MapPin className="w-3 h-3" />
                              {mem.locationOrVenue}
                            </span>
                          </>
                        )}
                        {mem.dueDateISO && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-mono-tabular text-[#9AA5BC]">
                              <Calendar className="w-3 h-3" />
                              {formatShortDate(mem.dueDateISO)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {canStartSync && (
                        <button
                          type="button"
                          onClick={() => handleTriggerSyncFromMemory(mem)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#1C58F2]/15 hover:bg-[#1C58F2]/25 text-[#8FB1FF] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Start Sync</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(mem.id)}
                        aria-label="Delete memory"
                        className="min-w-[38px] min-h-[38px] rounded-lg text-[#68738B] hover:text-rose-400 hover:bg-rose-950/30 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
