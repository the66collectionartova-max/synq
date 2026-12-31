import type {
  ConsensusResult,
  MemoryItem,
  MorningBriefResult,
  ParsedDumpItem,
  RecallResult,
  SyncParticipant,
  SyncPlan,
} from '../types/synq';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function parseBrainDump(
  rawText: string,
  homeArea: string
): Promise<ParsedDumpItem[]> {
  const data = await postJson<{ items: ParsedDumpItem[] }>('/api/ai/parse-dump', {
    rawText,
    todayISO: new Date().toISOString().slice(0, 10),
    homeArea,
  });
  return data.items || [];
}

export async function askRecall(
  question: string,
  memories: MemoryItem[]
): Promise<RecallResult> {
  return postJson<RecallResult>('/api/ai/recall', {
    question,
    memories: memories.slice(0, 150).map((m) => ({
      id: m.id,
      category: m.category,
      cleanSummary: m.cleanSummary,
      rawText: m.rawText,
      peopleMentioned: m.peopleMentioned,
      locationOrVenue: m.locationOrVenue || null,
      dueDateISO: m.dueDateISO || null,
      completed: m.completed,
    })),
  });
}

export async function negotiatePlanConsensus(
  plan: SyncPlan,
  participants: SyncParticipant[],
  savedPlaces: string[]
): Promise<ConsensusResult> {
  return postJson<ConsensusResult>('/api/ai/negotiate', {
    title: plan.title,
    area: plan.area,
    budgetMaxGBP: plan.budgetMaxGBP,
    vibe: plan.vibe,
    timeWindowHint: plan.timeWindowHint,
    hostName: plan.hostName,
    participants: participants.map((p) => ({
      name: p.name,
      isGuestWeb: p.isGuestWeb,
      freeWindows: p.freeWindows,
      diet: p.diet,
      preferredStation: p.preferredStation,
      budgetMaxGBP: p.budgetMaxGBP,
      note: p.note,
    })),
    savedPlaces: savedPlaces.slice(0, 20),
  });
}

export async function generateMorningBrief(
  displayName: string,
  homeArea: string,
  memories: MemoryItem[],
  activePlanTitles: string[]
): Promise<MorningBriefResult> {
  return postJson<MorningBriefResult>('/api/ai/morning-brief', {
    displayName,
    homeArea,
    todayISO: new Date().toISOString().slice(0, 10),
    memories: memories.slice(0, 50).map((m) => ({
      id: m.id,
      category: m.category,
      cleanSummary: m.cleanSummary,
      peopleMentioned: m.peopleMentioned,
      locationOrVenue: m.locationOrVenue || null,
      dueDateISO: m.dueDateISO || null,
      completed: m.completed,
    })),
    activePlanTitles: activePlanTitles.slice(0, 10),
  });
}
