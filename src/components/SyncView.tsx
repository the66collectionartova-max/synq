import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  CircleContact,
  MemoryItem,
  SyncParticipant,
  SyncPlan,
  UserProfile,
} from '../types/synq';
import {
  addContact,
  createSyncPlan,
  deleteContact,
  deleteSyncPlan,
  lockSyncPlanWithConsensus,
  subscribePlanParticipants,
} from '../lib/synqDb';
import { negotiatePlanConsensus } from '../lib/synqApi';
import { ConsensusCard } from './ConsensusCard';
import type { SyncPrefill } from './StreamView';

interface SyncViewProps {
  uid: string;
  profile: UserProfile;
  memories: MemoryItem[];
  contacts: CircleContact[];
  plans: SyncPlan[];
  prefill: SyncPrefill | null;
  onClearPrefill: () => void;
}

interface SyncPlanCardProps {
  plan: SyncPlan;
  savedPlaces: string[];
  onError: (message: string) => void;
}

function SyncPlanCard({ plan, savedPlaces, onError }: SyncPlanCardProps) {
  const [participants, setParticipants] = useState<SyncParticipant[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [negotiating, setNegotiating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = subscribePlanParticipants(
      plan.id,
      (list) => setParticipants(list),
      (err) => onError(err.message)
    );
    return () => unsub();
  }, [plan.id, onError]);

  const shareUrl = `${window.location.origin}/?plan=${encodeURIComponent(plan.id)}`;

  const handleCopyLink = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      onError('Could not copy link. Select the URL manually.');
    }
  };

  const handleCopyInvite = async (): Promise<void> => {
    const text = `Join "${plan.title}" (${plan.area}, up to £${plan.budgetMaxGBP}). Drop your free times here — no signup needed: ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      onError('Could not copy invite message.');
    }
  };

  const handleNegotiate = async (): Promise<void> => {
    if (negotiating || participants.length === 0) return;
    setNegotiating(true);
    try {
      const consensus = await negotiatePlanConsensus(plan, participants, savedPlaces);
      await lockSyncPlanWithConsensus(plan.id, consensus);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to negotiate plan consensus.');
    } finally {
      setNegotiating(false);
    }
  };

  const handleDeletePlan = async (): Promise<void> => {
    setDeleting(true);
    try {
      await deleteSyncPlan(plan.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete sync plan.');
      setDeleting(false);
    }
  };

  const isLocked = plan.status === 'LOCKED';

  return (
    <article className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mb-1">
            <span className={isLocked ? 'font-medium text-emerald-400' : 'font-medium text-[#6694FF]'}>
              {isLocked ? 'Locked' : 'Collecting responses'}
            </span>
            <span className="text-[#68738B]">·</span>
            <span className="text-[#9AA5BC]">{plan.area}</span>
            <span className="text-[#68738B]">·</span>
            <span className="font-mono-tabular text-[#9AA5BC]">≤ £{plan.budgetMaxGBP}</span>
          </div>
          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#F4F6FB]">
            {plan.title}
          </h3>
          {(plan.vibe || plan.timeWindowHint) && (
            <p className="text-xs sm:text-sm text-[#9AA5BC] mt-1">
              {[plan.timeWindowHint, plan.vibe].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete sync plan"
              className="min-w-[40px] min-h-[40px] rounded-xl text-[#68738B] hover:text-rose-400 hover:bg-rose-950/30 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleDeletePlan()}
                disabled={deleting}
                className="min-h-[38px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
              >
                {deleting ? 'Deleting…' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[38px] px-3 rounded-lg bg-[#121826] border border-[#28334E] text-[#9AA5BC] text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {!isLocked && (
        <div className="rounded-xl bg-[#07090F] border border-[#1C2438] p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Link2 className="w-4 h-4 text-[#6694FF] shrink-0" />
            <span className="text-xs font-mono-tabular text-[#9AA5BC] truncate">
              {shareUrl}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="min-h-[38px] px-3 rounded-lg bg-[#121826] hover:bg-[#192135] border border-[#28334E] text-xs font-medium text-[#F4F6FB] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copied' : 'Copy link'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="min-h-[38px] px-3 rounded-lg bg-[#121826] hover:bg-[#192135] border border-[#28334E] text-xs font-medium text-[#F4F6FB] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Users className="w-3.5 h-3.5 text-[#6694FF]" />}
              {copiedInvite ? 'Copied' : 'Invite text'}
            </button>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-medium text-[#9AA5BC]">
            Responses (<span className="font-mono-tabular text-[#F4F6FB]">{participants.length}</span>)
          </span>
          {!isLocked && (
            <button
              type="button"
              onClick={() => void handleNegotiate()}
              disabled={negotiating || participants.length === 0}
              className="min-h-[40px] px-4 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-50 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {negotiating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Finding best match…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Run negotiation
                </>
              )}
            </button>
          )}
        </div>

        <div className="divide-y divide-[#1C2438] rounded-xl bg-[#07090F] border border-[#1C2438]">
          {participants.length === 0 ? (
            <p className="p-3.5 text-xs text-[#68738B]">
              Waiting for responses. Share the zero-login link above with friends.
            </p>
          ) : (
            participants.map((p) => (
              <div key={p.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F6FB]">
                    {p.name}
                    <span className="text-xs font-normal text-[#68738B] ml-2">
                      {p.isGuestWeb ? 'Guest link' : 'Host'}
                    </span>
                  </div>
                  <div className="text-xs text-[#9AA5BC] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>{p.freeWindows.join(', ') || 'Flexible'}</span>
                    <span>·</span>
                    <span>{p.preferredStation || 'Flexible area'}</span>
                    <span>·</span>
                    <span className="font-mono-tabular">≤ £{p.budgetMaxGBP}</span>
                    {p.diet.length > 0 && (
                      <>
                        <span>·</span>
                        <span>{p.diet.join(', ')}</span>
                      </>
                    )}
                  </div>
                  {p.note && <p className="text-xs text-[#68738B] mt-1">{p.note}</p>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {isLocked && plan.consensus && <ConsensusCard plan={plan} compact />}
    </article>
  );
}

export function SyncView({
  uid,
  profile,
  memories,
  contacts,
  plans,
  prefill,
  onClearPrefill,
}: SyncViewProps) {
  const [title, setTitle] = useState('');
  const [area, setArea] = useState(profile.homeArea || 'Soho');
  const [budgetMaxGBP, setBudgetMaxGBP] = useState(35);
  const [vibe, setVibe] = useState('Relaxed food & good conversation');
  const [timeWindowHint, setTimeWindowHint] = useState('Friday evening');
  const [creating, setCreating] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactArea, setContactArea] = useState('');
  const [contactDiet, setContactDiet] = useState('');
  const [addingContact, setAddingContact] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill) return;
    setTitle(prefill.title);
    if (prefill.area) setArea(prefill.area);
    if (prefill.vibe) setVibe(prefill.vibe);
    if (prefill.timeWindowHint) setTimeWindowHint(prefill.timeWindowHint);
    onClearPrefill();
  }, [prefill, onClearPrefill]);

  const savedPlaces = memories
    .filter((m) => m.category === 'PLACE' && m.locationOrVenue)
    .map((m) => m.locationOrVenue as string);

  const handleCreatePlan = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!title.trim() || !area.trim() || creating) return;
    setCreating(true);
    setError(null);
    setStatusMsg(null);
    try {
      await createSyncPlan(uid, profile.displayName, {
        title: title.trim(),
        area: area.trim(),
        budgetMaxGBP: Number(budgetMaxGBP) || 35,
        vibe: vibe.trim() || 'Good food and drinks',
        timeWindowHint: timeWindowHint.trim() || 'This week',
        hostDiet: profile.diet,
        hostStation: profile.homeArea || area.trim(),
        hostFreeWindows:
          profile.preferredTimes.length > 0 ? profile.preferredTimes : [timeWindowHint.trim() || 'Flexible'],
      });
      setTitle('');
      setStatusMsg('Sync plan created. Share the link below to gather friends’ availability.');
      window.setTimeout(() => setStatusMsg(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create sync plan.');
    } finally {
      setCreating(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!contactName.trim() || addingContact) return;
    setAddingContact(true);
    setError(null);
    try {
      await addContact(uid, {
        name: contactName.trim(),
        usualArea: contactArea.trim() || 'Central London',
        dietNote: contactDiet.trim() || 'No restrictions',
        onSynq: false,
      });
      setContactName('');
      setContactArea('');
      setContactDiet('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add contact.');
    } finally {
      setAddingContact(false);
    }
  };

  const handleDeleteContact = async (id: string): Promise<void> => {
    try {
      await deleteContact(uid, id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete contact.');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      <div className="xl:col-span-8 space-y-6">
        <form
          onSubmit={handleCreatePlan}
          className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 sm:p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4F6FB]">
              Start a Sync Plan
            </h2>
            <p className="text-sm text-[#9AA5BC] mt-0.5">
              Set the vibe and budget. Friends respond via a zero-login link, and Synq negotiates
              the fairest time and venue.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">Plan title</span>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Friday dinner with Maya & Jake"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">Area</span>
              <input
                type="text"
                required
                maxLength={100}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Soho"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
                Max budget per person (£)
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

            <label className="block">
              <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">
                Time window hint
              </span>
              <input
                type="text"
                maxLength={120}
                value={timeWindowHint}
                onChange={(e) => setTimeWindowHint(e.target.value)}
                placeholder="Thu–Sat evening"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#9AA5BC] block mb-1.5">Vibe</span>
              <input
                type="text"
                maxLength={200}
                value={vibe}
                onChange={(e) => setVibe(e.target.value)}
                placeholder="Casual ramen, vegan options"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-[#68738B]">
              Uses {savedPlaces.length} saved venue{savedPlaces.length === 1 ? '' : 's'} from your Stream
            </span>
            <button
              type="submit"
              disabled={creating || !title.trim() || !area.trim()}
              className="min-h-[44px] px-5 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Create Sync Plan
            </button>
          </div>
        </form>

        {statusMsg && <p className="text-xs text-emerald-400">{statusMsg}</p>}
        {error && <p className="text-xs text-rose-400">{error}</p>}

        {plans.length === 0 ? (
          <div className="rounded-2xl bg-[#0D111B] border border-[#1C2438] p-8 text-center">
            <p className="text-sm text-[#9AA5BC]">
              No active plans yet. Create one above to generate a shareable link.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {plans.map((plan) => (
              <SyncPlanCard
                key={plan.id}
                plan={plan}
                savedPlaces={savedPlaces}
                onError={(msg) => setError(msg)}
              />
            ))}
          </div>
        )}
      </div>

      <aside className="xl:col-span-4 rounded-2xl bg-[#0D111B] border border-[#1C2438] p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F4F6FB]">Your Circle</h3>
          <p className="text-xs text-[#9AA5BC] mt-0.5">
            Keep friend areas and dietary notes handy for faster plans.
          </p>
        </div>

        <form onSubmit={handleAddContact} className="space-y-2.5">
          <input
            type="text"
            required
            maxLength={80}
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder="Friend's name"
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-sm text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              maxLength={80}
              value={contactArea}
              onChange={(e) => setContactArea(e.target.value)}
              placeholder="Usual area"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-xs text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
            />
            <input
              type="text"
              maxLength={120}
              value={contactDiet}
              onChange={(e) => setContactDiet(e.target.value)}
              placeholder="Diet note"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090F] border border-[#1C2438] focus:border-[#1C58F2] text-xs text-[#F4F6FB] placeholder:text-[#68738B] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={addingContact || !contactName.trim()}
            className="w-full min-h-[42px] rounded-xl bg-[#121826] hover:bg-[#192135] border border-[#28334E] disabled:opacity-50 text-sm font-medium text-[#F4F6FB] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#6694FF]" />
            Add friend
          </button>
        </form>

        <div className="divide-y divide-[#1C2438] border-t border-[#1C2438]">
          {contacts.length === 0 ? (
            <p className="pt-4 text-xs text-[#68738B]">No friends saved yet.</p>
          ) : (
            contacts.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F6FB] truncate">{c.name}</div>
                  <div className="text-xs text-[#68738B] truncate">
                    {c.usualArea} · {c.dietNote}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(`Catch up with ${c.name}`);
                      setArea(c.usualArea || 'Soho');
                      if (c.dietNote && c.dietNote.toLowerCase() !== 'no restrictions') {
                        setVibe(`Good food, ${c.dietNote} friendly`);
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1C58F2]/15 hover:bg-[#1C58F2]/25 text-[#8FB1FF] text-xs font-medium whitespace-nowrap cursor-pointer"
                  >
                    Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteContact(c.id)}
                    aria-label={`Remove ${c.name}`}
                    className="min-w-[34px] min-h-[34px] rounded-lg text-[#68738B] hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
