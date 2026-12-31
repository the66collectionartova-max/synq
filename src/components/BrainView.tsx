import { useEffect, useState } from 'react';
import { Check, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import type { BudgetTier, UserProfile } from '../types/synq';
import { updateUserProfile } from '../lib/synqDb';

interface BrainViewProps {
  uid: string;
  profile: UserProfile;
  memoryCount: number;
  planCount: number;
  onLoadStarterPack: () => Promise<void>;
  seedingStarter: boolean;
  onSignOut: () => Promise<void>;
}

const DIET_OPTIONS = [
  'Vegetarian',
  'Vegan',
  'Halal',
  'Gluten-Free',
  'Dairy-Free',
  'Nut Allergy',
  'No Shellfish',
];

const BUDGET_TIERS: BudgetTier[] = ['£', '££', '£££'];

export function BrainView({
  uid,
  profile,
  memoryCount,
  planCount,
  onLoadStarterPack,
  seedingStarter,
  onSignOut,
}: BrainViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [homeArea, setHomeArea] = useState(profile.homeArea);
  const [budgetTier, setBudgetTier] = useState<BudgetTier>(profile.budgetTier);
  const [diet, setDiet] = useState<string[]>(profile.diet);
  const [preferredTimesText, setPreferredTimesText] = useState(profile.preferredTimes.join(', '));
  const [maxTravelMins, setMaxTravelMins] = useState(profile.maxTravelMins);

  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setHomeArea(profile.homeArea);
    setBudgetTier(profile.budgetTier);
    setDiet(profile.diet);
    setPreferredTimesText(profile.preferredTimes.join(', '));
    setMaxTravelMins(profile.maxTravelMins);
  }, [profile]);

  const toggleDiet = (item: string): void => {
    setDiet((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item].slice(0, 8)
    );
  };

  const handleSaveProfile = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedOk(false);
    try {
      const preferredTimes = preferredTimesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);

      await updateUserProfile(uid, {
        displayName,
        handle,
        homeArea,
        budgetTier,
        diet,
        preferredTimes,
        maxTravelMins,
      });
      setSavedOk(true);
      window.setTimeout(() => setSavedOk(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile defaults.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <form
        onSubmit={handleSaveProfile}
        className="lg:col-span-7 rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F4F6FB]">
            Agent Profile & Defaults
          </h2>
          <p className="text-sm text-[#9AA5BC] mt-0.5">
            These defaults prefill every Sync plan you host so you never repeat your area, budget,
            or dietary rules.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">Display name</span>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">Handle</span>
            <input
              type="text"
              maxLength={40}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm font-mono-tabular text-[#F4F6FB] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">Home area</span>
            <input
              type="text"
              maxLength={80}
              value={homeArea}
              onChange={(e) => setHomeArea(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
              Max travel (mins)
            </span>
            <input
              type="number"
              min={5}
              max={120}
              value={maxTravelMins}
              onChange={(e) => setMaxTravelMins(Number(e.target.value))}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm font-mono-tabular text-[#F4F6FB] focus:outline-none"
            />
          </label>
        </div>

        <div>
          <span className="text-xs font-medium text-[#9AA5BC] block mb-2">Comfort budget tier</span>
          <div className="inline-flex rounded-xl bg-[#07090F] border border-[#1C2438] p-1 gap-1">
            {BUDGET_TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setBudgetTier(tier)}
                className={`min-h-[38px] px-5 rounded-lg text-sm font-mono-tabular font-medium transition-colors cursor-pointer ${
                  budgetTier === tier
                    ? 'bg-[#1C58F2] text-white'
                    : 'text-[#9AA5BC] hover:text-[#F4F6FB]'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="text-xs font-medium text-[#9AA5BC] block mb-2">Dietary preferences</span>
          <div className="flex flex-wrap gap-2">
            {DIET_OPTIONS.map((opt) => {
              const selected = diet.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleDiet(opt)}
                  className={`min-h-[38px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1C58F2]/20 border-[#1C58F2] text-[#F4F6FB]'
                      : 'bg-[#07090F] border-[#1C2438] text-[#9AA5BC] hover:text-[#F4F6FB]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
            Preferred times (comma-separated)
          </span>
          <input
            type="text"
            value={preferredTimesText}
            onChange={(e) => setPreferredTimesText(e.target.value)}
            placeholder="Weeknights after 18:30, Saturday afternoon"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="text-xs">
            {savedOk && (
              <span className="text-emerald-400 inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
            {error && <span className="text-rose-400">{error}</span>}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Save defaults
          </button>
        </div>
      </form>

      <div className="lg:col-span-5 space-y-6">
        <section className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#F4F6FB]">Your workspace</h3>
          <div className="text-sm text-[#9AA5BC] flex items-center gap-2">
            <span className="font-mono-tabular text-[#F4F6FB]">{memoryCount}</span> memories
            <span>·</span>
            <span className="font-mono-tabular text-[#F4F6FB]">{planCount}</span> sync plans
          </div>
          <button
            type="button"
            onClick={() => void onLoadStarterPack()}
            disabled={seedingStarter || profile.starterSeeded}
            className="w-full min-h-[42px] rounded-xl bg-[#121826] hover:bg-[#192135] border border-[#28334E] disabled:opacity-50 text-sm font-medium text-[#F4F6FB] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {seedingStarter ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading starter memories…
              </>
            ) : profile.starterSeeded ? (
              'Starter memories loaded'
            ) : (
              'Load starter memories'
            )}
          </button>
        </section>

        <section className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#F4F6FB]">Plans overview</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1C2438] text-[#68738B]">
                  <th className="py-2 pr-3 font-medium">Included</th>
                  <th className="py-2 px-2 font-medium">Free</th>
                  <th className="py-2 pl-2 font-medium text-[#6694FF]">Pro · £9.99/mo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C2438] text-[#C9D2E3]">
                <tr>
                  <td className="py-2.5 pr-3">Brain dumps</td>
                  <td className="py-2.5 px-2 font-mono-tabular">30/mo</td>
                  <td className="py-2.5 pl-2">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3">Grounded recall</td>
                  <td className="py-2.5 px-2">Last 90 days</td>
                  <td className="py-2.5 pl-2">Full archive</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3">Sync negotiations</td>
                  <td className="py-2.5 px-2 font-mono-tabular">3/mo</td>
                  <td className="py-2.5 pl-2">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3">Calendar .ics export</td>
                  <td className="py-2.5 px-2">Included</td>
                  <td className="py-2.5 pl-2">Included</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[#68738B]">
            Billing is not enabled in this workspace; all features remain available to test.
          </p>
        </section>

        <section className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#6694FF] shrink-0 mt-0.5" />
            <p className="text-xs text-[#9AA5BC] leading-relaxed">
              Your private memories and contacts are scoped strictly to your Google account. Friends
              using a Sync link only submit availability while that plan is open and never see your
              notes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full min-h-[42px] rounded-xl bg-[#121826] hover:bg-rose-950/40 border border-[#28334E] hover:border-rose-800/50 text-sm font-medium text-[#F4F6FB] hover:text-rose-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </section>
      </div>
    </div>
  );
}
