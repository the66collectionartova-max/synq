import type { SyncPlan } from '../types/synq';

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function downloadPlanCalendarIcs(plan: SyncPlan): void {
  if (!plan.consensus) return;
  const start = new Date();
  start.setDate(start.getDate() + ((5 - start.getDay() + 7) % 7 || 7));
  start.setHours(19, 15, 0, 0);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Synq//Sync Together//EN',
    'BEGIN:VEVENT',
    `UID:${plan.id}@synq.app`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcs(`${plan.title} — ${plan.consensus.primaryPick.venueName}`)}`,
    `LOCATION:${escapeIcs(`${plan.consensus.primaryPick.venueName}, ${plan.consensus.primaryPick.neighborhood}`)}`,
    `DESCRIPTION:${escapeIcs(`${plan.consensus.winningSlot}. ${plan.consensus.primaryPick.whyItWins} Backup: ${plan.consensus.backupPick.venueName}.`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'synq-plan'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
