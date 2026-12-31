import { useState } from 'react';
import { ArrowUpRight, Loader2, Search } from 'lucide-react';
import { CATEGORY_LABELS, type MemoryItem, type RecallResult } from '../types/synq';
import { askRecall } from '../lib/synqApi';

interface RecallEntry {
  id: string;
  question: string;
  result: RecallResult;
}

interface RecallViewProps {
  memories: MemoryItem[];
  onFocusMemory: (memoryId: string) => void;
}

const STARTER_QUESTIONS = [
  'Which places did friends recommend in London?',
  'What gift ideas have I saved?',
  'What upcoming tasks or reminders do I have?',
  'Who should I catch up with soon?',
];

export function RecallView({ memories, onFocusMemory }: RecallViewProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<RecallEntry[]>([]);

  const submitQuestion = async (rawQuestion: string): Promise<void> => {
    const q = rawQuestion.trim();
    if (!q || loading) return;
    setQuestion(q);
    setLoading(true);
    setError(null);
    try {
      const result = await askRecall(q, memories);
      setHistory((prev) => [
        { id: `q_${Date.now()}`, question: q, result },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to answer right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    void submitQuestion(question);
  };

  const memoryMap = new Map(memories.map((m) => [m.id, m]));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-[#F4F6FB]">
          Ask your life
        </h2>
        <p className="text-sm text-[#9AA5BC] mt-1">
          Every answer is grounded strictly in your{' '}
          <span className="font-mono-tabular text-[#F4F6FB]">{memories.length}</span> saved
          memories, with direct links back to the source notes.
        </p>

        <form onSubmit={handleFormSubmit} className="mt-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#68738B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="What did Sam recommend in Soho?"
              maxLength={400}
              className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm sm:text-base text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || question.trim().length < 2 || memories.length === 0}
            className="min-h-[48px] px-6 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Searching…
              </>
            ) : (
              'Ask Synq'
            )}
          </button>
        </form>

        {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}

        {memories.length === 0 && (
          <p className="mt-3 text-xs text-amber-300">
            Save a few memories in Stream first so Recall has notes to search.
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {STARTER_QUESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => void submitQuestion(item)}
              disabled={loading || memories.length === 0}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#121826] hover:bg-[#192135] border border-[#28334E] disabled:opacity-50 text-xs sm:text-sm text-[#C9D2E3] transition-colors cursor-pointer"
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-6 space-y-3 animate-pulse">
          <div className="h-4 w-48 bg-[#1C2438] rounded" />
          <div className="h-4 w-full bg-[#121826] rounded" />
          <div className="h-4 w-3/4 bg-[#121826] rounded" />
        </div>
      )}

      {history.length > 0 && (
        <section className="space-y-4">
          {history.map((entry) => {
            const citations = entry.result.citedMemoryIds
              .map((id) => memoryMap.get(id))
              .filter((m): m is MemoryItem => Boolean(m));

            return (
              <article
                key={entry.id}
                className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6 space-y-4"
              >
                <div className="text-xs font-medium text-[#6694FF]">{entry.question}</div>
                <p className="text-sm sm:text-base text-[#F4F6FB] leading-relaxed whitespace-pre-wrap">
                  {entry.result.answer}
                </p>

                {citations.length > 0 && (
                  <div className="pt-4 border-t border-[#1C2438]">
                    <div className="text-xs text-[#68738B] mb-2">Source memories</div>
                    <div className="divide-y divide-[#1C2438] rounded-xl bg-[#07090F] border border-[#1C2438]">
                      {citations.map((mem) => (
                        <button
                          key={mem.id}
                          type="button"
                          onClick={() => onFocusMemory(mem.id)}
                          className="w-full text-left p-3.5 hover:bg-[#121826] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm text-[#F4F6FB] truncate">
                              {mem.cleanSummary}
                            </div>
                            <div className="text-xs text-[#68738B] mt-0.5">
                              {CATEGORY_LABELS[mem.category]}
                              {mem.locationOrVenue ? ` · ${mem.locationOrVenue}` : ''}
                            </div>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-[#6694FF] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {entry.result.followUpSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {entry.result.followUpSuggestions.map((followUp) => (
                      <button
                        key={followUp}
                        type="button"
                        onClick={() => void submitQuestion(followUp)}
                        disabled={loading}
                        className="text-xs text-[#9AA5BC] hover:text-[#F4F6FB] bg-[#121826] border border-[#28334E] rounded-lg px-3 py-2 transition-colors cursor-pointer"
                      >
                        {followUp}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
