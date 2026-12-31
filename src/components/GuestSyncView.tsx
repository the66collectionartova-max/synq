import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin } from 'lucide-react';
import type { SyncPlan } from '../types/synq';
import { submitGuestParticipant, subscribeSyncPlanById } from '../lib/synqDb';
import { SynqLogo } from './SynqLogo';
import { ConsensusCard } from './ConsensusCard';

interface GuestSyncViewProps {
  planId: string;
  onOpenApp: () => void;
}

const TIME_SLOTS = [
  'Thu 19:00+',
  'Fri 18:30+',
  'Fri 19:30+',
  'Sat 12:30 Lunch',
  'Sat 19:00+',
  'Sun Afternoon',
];

const DIET_CHOICES = [
  'Vegetarian',
  'Vegan',
  'Halal',
  'Gluten-Free',
  'Dairy-Free',
  'Nut Allergy',
];

export function GuestSyncView({ planId, onOpenApp }: GuestSyncViewProps) {
  const [plan, setPlan] = useState<SyncPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [freeWindows, setFreeWindows] = useState<string[]>(['Fri 19:30+']);
  const [diet, setDiet] = useState<string[]>([]);
  const [preferredStation, setPreferredStation] = useState('');
  const [budgetMaxGBP, setBudgetMaxGBP] = useState(35);
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeSyncPlanById(
      planId,
      (found) => {
        setPlan(found);
        if (found) {
          setBudgetMaxGBP(found.budgetMaxGBP || 35);
        }
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [planId]);

  const toggleItem = (list: string[], value: string, max: number): string[] => {
    if (list.includes(value)) return list.filter((x) => x !== value);
    if (list.length >= max) return list;
    return [...list, value];
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!plan || !name.trim() || freeWindows.length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitGuestParticipant(plan.id, {
        name: name.trim(),
        isGuestWeb: true,
        freeWindows,
        diet,
        preferredStation: preferredStation.trim() || plan.area,
        budgetMaxGBP: Number(budgetMaxGBP) || plan.budgetMaxGBP,
        note: note.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not send your response. This plan may have already locked.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07090F] text-[#F4F6FB] flex flex-col">
      <header className="border-b border-[#1C2438] px-5 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-4">
          <SynqLogo variant="mark" size="sm" showWordmark />
          <button
            type="button"
            onClick={onOpenApp}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#121826] hover:bg-[#192135] border border-[#28334E] text-xs font-medium text-[#F4F6FB] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Synq
          </button>
        </div>
      </header>

      <main className="flex-1 px-5 py-8 sm:py-12">
        <div className="max-w-2xl mx-auto">
          {loading ? (
            <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-10 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#6694FF] mx-auto mb-3" />
              <p className="text-sm text-[#9AA5BC]">Loading plan…</p>
            </div>
          ) : loadError || !plan ? (
            <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-8 text-center space-y-3">
              <h1 className="font-display text-xl font-semibold text-[#F4F6FB]">
                Plan not found
              </h1>
              <p className="text-sm text-[#9AA5BC]">
                This invite link may have been deleted or expired.
              </p>
              <button
                type="button"
                onClick={onOpenApp}
                className="min-h-[44px] px-5 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] text-white text-sm font-medium cursor-pointer"
              >
                Go to Synq
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6">
                <div className="text-xs text-[#6694FF] font-medium mb-1">
                  Invited by {plan.hostName} · No account needed
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F4F6FB]">
                  {plan.title}
                </h1>
                <div className="mt-2 text-xs sm:text-sm text-[#9AA5BC] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#6694FF]" />
                    {plan.area}
                  </span>
                  <span>·</span>
                  <span className="font-mono-tabular">≤ £{plan.budgetMaxGBP}/person</span>
                  {plan.timeWindowHint && (
                    <>
                      <span>·</span>
                      <span>{plan.timeWindowHint}</span>
                    </>
                  )}
                </div>
                {plan.vibe && (
                  <p className="text-sm text-[#C9D2E3] mt-3">{plan.vibe}</p>
                )}
              </div>

              {plan.status === 'LOCKED' && plan.consensus ? (
                <div className="space-y-4">
                  <ConsensusCard plan={plan} />
                  <p className="text-xs text-center text-[#68738B]">
                    Coordinated with Synq. Save the `.ics` invite to add it to your calendar.
                  </p>
                </div>
              ) : submitted ? (
                <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-8 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                  <h2 className="font-display text-xl font-semibold text-[#F4F6FB]">
                    You’re in, {name}
                  </h2>
                  <p className="text-sm text-[#9AA5BC] max-w-md mx-auto">
                    Your preferences are saved. Keep this page open or revisit the link — the final
                    agreed plan will appear right here as soon as {plan.hostName} locks it.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6 space-y-5"
                >
                  <label className="block">
                    <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
                      Your name
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Maya"
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm sm:text-base text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
                    />
                  </label>

                  <div>
                    <span className="text-xs font-medium text-[#9AA5BC] block mb-2">
                      When are you free?
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {TIME_SLOTS.map((slot) => {
                        const active = freeWindows.includes(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setFreeWindows((prev) => toggleItem(prev, slot, 8))}
                            className={`min-h-[42px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1C58F2] border-[#1C58F2] text-white'
                                : 'bg-[#07090F] border-[#1C2438] text-[#C9D2E3] hover:border-[#28334E]'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-[#9AA5BC] block mb-2">
                      Dietary requirements (optional)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {DIET_CHOICES.map((d) => {
                        const active = diet.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setDiet((prev) => toggleItem(prev, d, 8))}
                            className={`min-h-[40px] px-3 rounded-xl border text-xs sm:text-sm transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1C58F2]/20 border-[#1C58F2] text-[#F4F6FB]'
                                : 'bg-[#07090F] border-[#1C2438] text-[#9AA5BC] hover:text-[#F4F6FB]'
                            }`}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
                        Starting station / area
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={preferredStation}
                        onChange={(e) => setPreferredStation(e.target.value)}
                        placeholder="Victoria"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
                        Max budget (£)
                      </span>
                      <input
                        type="number"
                        min={5}
                        max={500}
                        value={budgetMaxGBP}
                        onChange={(e) => setBudgetMaxGBP(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm font-mono-tabular text-[#F4F6FB] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
                      Quick note (optional)
                    </span>
                    <input
                      type="text"
                      maxLength={240}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Might be 10 mins late from work"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
                    />
                  </label>

                  {submitError && <p className="text-xs text-rose-400">{submitError}</p>}

                  <button
                    type="submit"
                    disabled={submitting || !name.trim() || freeWindows.length === 0}
                    className="w-full min-h-[48px] rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-50 text-white text-sm sm:text-base font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Sending…
                      </>
                    ) : (
                      'Send my availability'
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
