import { useState } from 'react';
import { CalendarPlus, Check, Copy, MapPin, MessageSquare } from 'lucide-react';
import type { SyncPlan } from '../types/synq';
import { downloadPlanCalendarIcs } from '../lib/calendarIcs';

interface ConsensusCardProps {
  plan: SyncPlan;
  compact?: boolean;
}

export function ConsensusCard({ plan, compact = false }: ConsensusCardProps) {
  const [copiedMsg, setCopiedMsg] = useState(false);

  if (!plan.consensus) return null;
  const { consensus } = plan;

  const handleCopyMessage = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(consensus.whatsappShareMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2200);
    } catch {
      setCopiedMsg(false);
    }
  };

  return (
    <div className={`rounded-2xl bg-[#0B1120] border border-[#1C58F2]/40 ${compact ? 'p-4' : 'p-5 sm:p-6'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="text-xs font-medium text-[#6694FF] tracking-wide uppercase">
            Agreed Plan
          </div>
          <h4 className="font-display text-lg sm:text-xl font-semibold text-[#F4F6FB] mt-0.5">
            {consensus.winningSlot}
          </h4>
        </div>
        <button
          type="button"
          onClick={() => downloadPlanCalendarIcs(plan)}
          className="min-h-[40px] px-4 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4" />
          Download .ics
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 border-y border-[#1C2438]">
        <div>
          <div className="text-xs text-[#68738B] mb-1">Primary pick</div>
          <div className="font-display text-base font-semibold text-[#F4F6FB]">
            {consensus.primaryPick.venueName}
          </div>
          <div className="text-xs text-[#9AA5BC] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#6694FF]" />
              {consensus.primaryPick.neighborhood}
            </span>
            <span>·</span>
            <span className="font-mono-tabular text-[#F4F6FB]">
              £{consensus.primaryPick.estimatedCostPerPersonGBP}/person
            </span>
          </div>
          <p className="text-sm text-[#9AA5BC] leading-relaxed mt-2">
            {consensus.primaryPick.whyItWins}
          </p>
        </div>

        <div className="md:pl-4 md:border-l md:border-[#1C2438]">
          <div className="text-xs text-[#68738B] mb-1">Backup pick</div>
          <div className="font-display text-base font-medium text-[#F4F6FB]">
            {consensus.backupPick.venueName}
          </div>
          {consensus.backupPick.neighborhood && (
            <div className="text-xs text-[#9AA5BC] mt-1">
              {consensus.backupPick.neighborhood}
            </div>
          )}
          <p className="text-sm text-[#9AA5BC] leading-relaxed mt-2">
            {consensus.backupPick.whyItWorks}
          </p>
        </div>
      </div>

      {consensus.tradeOffNotes && (
        <p className="text-xs text-[#9AA5BC] leading-relaxed mt-4">
          <span className="text-[#F4F6FB] font-medium">Balance note: </span>
          {consensus.tradeOffNotes}
        </p>
      )}

      <div className="mt-4 rounded-xl bg-[#07090F] border border-[#1C2438] p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-medium text-[#9AA5BC] inline-flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-[#6694FF]" />
            Share message
          </span>
          <button
            type="button"
            onClick={handleCopyMessage}
            className="min-h-[36px] px-3 rounded-lg bg-[#121826] hover:bg-[#192135] border border-[#28334E] text-xs text-[#F4F6FB] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedMsg ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy text
              </>
            )}
          </button>
        </div>
        <p className="text-xs sm:text-sm text-[#C9D2E3] leading-relaxed whitespace-pre-wrap">
          {consensus.whatsappShareMessage}
        </p>
      </div>
    </div>
  );
}
