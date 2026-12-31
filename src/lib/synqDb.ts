import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  SYNQ_LIMITS,
  type BudgetTier,
  type CircleContact,
  type ConsensusResult,
  type MemoryCategory,
  type MemoryItem,
  type MemorySourceType,
  type ParsedDumpItem,
  type SyncParticipant,
  type SyncPlan,
  type UserProfile,
} from '../types/synq';

function clip(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, SYNQ_LIMITS.HANDLE_MAX);
  return cleaned || 'synquser';
}

function safeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function sanitizeStringList(items: string[] | undefined, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((s) => clip(String(s || ''), maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function timestampMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email?: string | null
): Promise<UserProfile> {
  const ref = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const cleanName = clip(displayName || 'Alex', SYNQ_LIMITS.DISPLAY_NAME_MAX) || 'Alex';
    const baseHandle = sanitizeHandle(cleanName.replace(/\s+/g, '.'));
    const profile: UserProfile = {
      ownerId: uid,
      displayName: cleanName,
      handle: baseHandle,
      ...(email ? { email: clip(email, SYNQ_LIMITS.EMAIL_MAX) } : {}),
      homeArea: 'Central London',
      diet: [],
      budgetTier: '££',
      preferredTimes: ['Weeknights after 18:30', 'Saturday afternoon'],
      maxTravelMins: 25,
      starterSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<{
    displayName: string;
    handle: string;
    homeArea: string;
    diet: string[];
    budgetTier: BudgetTier;
    preferredTimes: string[];
    maxTravelMins: number;
    starterSeeded: boolean;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) {
    payload.displayName = clip(patch.displayName, SYNQ_LIMITS.DISPLAY_NAME_MAX) || 'Synq User';
  }
  if (patch.handle !== undefined) {
    payload.handle = sanitizeHandle(patch.handle);
  }
  if (patch.homeArea !== undefined) {
    payload.homeArea = clip(patch.homeArea, SYNQ_LIMITS.AREA_MAX);
  }
  if (patch.diet !== undefined) {
    payload.diet = sanitizeStringList(patch.diet, SYNQ_LIMITS.DIET_LIST_MAX, SYNQ_LIMITS.DIET_ITEM_MAX);
  }
  if (patch.budgetTier !== undefined) {
    payload.budgetTier = patch.budgetTier;
  }
  if (patch.preferredTimes !== undefined) {
    payload.preferredTimes = sanitizeStringList(
      patch.preferredTimes,
      SYNQ_LIMITS.TIME_LIST_MAX,
      60
    );
  }
  if (patch.maxTravelMins !== undefined) {
    payload.maxTravelMins = Math.min(120, Math.max(5, Math.round(patch.maxTravelMins)));
  }
  if (patch.starterSeeded !== undefined) {
    payload.starterSeeded = patch.starterSeeded;
  }

  try {
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeMemories(
  uid: string,
  onData: (memories: MemoryItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/memories`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemoryItem, 'id'>) }));
      items.sort((a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addParsedMemories(
  uid: string,
  rawText: string,
  sourceType: MemorySourceType,
  parsedItems: ParsedDumpItem[]
): Promise<string[]> {
  const path = `users/${uid}/memories`;
  const batch = writeBatch(db);
  const createdIds: string[] = [];

  for (const item of parsedItems.slice(0, 12)) {
    const id = safeId('mem');
    createdIds.push(id);
    const ref = doc(db, path, id);
    batch.set(ref, {
      ownerId: uid,
      rawText: clip(rawText, SYNQ_LIMITS.RAW_TEXT_MAX) || 'Note',
      cleanSummary: clip(item.cleanSummary, SYNQ_LIMITS.SUMMARY_MAX) || clip(rawText, 180),
      category: item.category,
      peopleMentioned: sanitizeStringList(
        item.peopleMentioned,
        SYNQ_LIMITS.PEOPLE_LIST_MAX,
        SYNQ_LIMITS.PEOPLE_ITEM_MAX
      ),
      locationOrVenue: item.locationOrVenue ? clip(item.locationOrVenue, SYNQ_LIMITS.VENUE_MAX) : null,
      dueDateISO: item.dueDateISO ? clip(item.dueDateISO, SYNQ_LIMITS.DUE_DATE_MAX) : null,
      triggerHangoutWith: sanitizeStringList(
        item.triggerHangoutWith,
        SYNQ_LIMITS.PEOPLE_LIST_MAX,
        SYNQ_LIMITS.PEOPLE_ITEM_MAX
      ),
      completed: false,
      sourceType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return createdIds;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleMemoryCompleted(uid: string, memoryId: string, completed: boolean): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'memories', memoryId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMemory(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeContacts(
  uid: string,
  onData: (contacts: CircleContact[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/contacts`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(80));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CircleContact, 'id'>),
      }));
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addContact(
  uid: string,
  input: { name: string; handle?: string; usualArea: string; dietNote: string; onSynq: boolean }
): Promise<string> {
  const id = safeId('cnt');
  const path = `users/${uid}/contacts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'contacts', id), {
      ownerId: uid,
      name: clip(input.name, SYNQ_LIMITS.DISPLAY_NAME_MAX),
      handle: input.handle ? sanitizeHandle(input.handle) : null,
      usualArea: clip(input.usualArea, SYNQ_LIMITS.AREA_MAX),
      dietNote: clip(input.dietNote, 120),
      onSynq: input.onSynq,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteContact(uid: string, contactId: string): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'contacts', contactId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeHostSyncPlans(
  uid: string,
  onData: (plans: SyncPlan[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'syncPlans';
  const q = query(collection(db, path), where('hostUid', '==', uid), limit(40));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SyncPlan, 'id'>),
      }));
      items.sort((a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createSyncPlan(
  uid: string,
  hostName: string,
  input: {
    title: string;
    area: string;
    budgetMaxGBP: number;
    vibe: string;
    timeWindowHint: string;
    hostDiet: string[];
    hostStation: string;
    hostFreeWindows: string[];
  }
): Promise<string> {
  const planId = safeId('plan');
  const planPath = `syncPlans/${planId}`;
  const hostPartId = safeId('host');
  try {
    await setDoc(doc(db, 'syncPlans', planId), {
      hostUid: uid,
      hostName: clip(hostName || 'Host', SYNQ_LIMITS.DISPLAY_NAME_MAX),
      title: clip(input.title, SYNQ_LIMITS.PLAN_TITLE_MAX),
      area: clip(input.area, SYNQ_LIMITS.PLAN_AREA_MAX),
      budgetMaxGBP: Math.min(1000, Math.max(0, Number(input.budgetMaxGBP) || 0)),
      vibe: clip(input.vibe, SYNQ_LIMITS.PLAN_VIBE_MAX),
      timeWindowHint: clip(input.timeWindowHint, SYNQ_LIMITS.PLAN_WINDOW_MAX),
      status: 'COLLECTING',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'syncPlans', planId, 'participants', hostPartId), {
      planId,
      name: clip(hostName || 'Host', SYNQ_LIMITS.DISPLAY_NAME_MAX),
      isGuestWeb: false,
      freeWindows: sanitizeStringList(input.hostFreeWindows, SYNQ_LIMITS.TIME_LIST_MAX, SYNQ_LIMITS.TIME_ITEM_MAX),
      diet: sanitizeStringList(input.hostDiet, SYNQ_LIMITS.DIET_LIST_MAX, SYNQ_LIMITS.DIET_ITEM_MAX),
      preferredStation: clip(input.hostStation, SYNQ_LIMITS.AREA_MAX),
      budgetMaxGBP: Math.min(1000, Math.max(0, Number(input.budgetMaxGBP) || 0)),
      note: 'Plan host preferences',
      createdAt: serverTimestamp(),
    });

    return planId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, planPath);
  }
}

export async function getSyncPlanById(planId: string): Promise<SyncPlan | null> {
  const path = `syncPlans/${planId}`;
  try {
    const snap = await getDoc(doc(db, 'syncPlans', planId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<SyncPlan, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeSyncPlanById(
  planId: string,
  onData: (plan: SyncPlan | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `syncPlans/${planId}`;
  return onSnapshot(
    doc(db, 'syncPlans', planId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<SyncPlan, 'id'>) });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function fetchPlanParticipants(planId: string): Promise<SyncParticipant[]> {
  const path = `syncPlans/${planId}/participants`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SyncParticipant, 'id'>),
    }));
    list.sort((a, b) => timestampMillis(a.createdAt) - timestampMillis(b.createdAt));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribePlanParticipants(
  planId: string,
  onData: (participants: SyncParticipant[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `syncPlans/${planId}/participants`;
  const q = query(collection(db, path), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SyncParticipant, 'id'>),
      }));
      list.sort((a, b) => timestampMillis(a.createdAt) - timestampMillis(b.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function submitGuestParticipant(
  planId: string,
  input: {
    name: string;
    isGuestWeb: boolean;
    freeWindows: string[];
    diet: string[];
    preferredStation: string;
    budgetMaxGBP: number;
    note: string;
  }
): Promise<string> {
  const participantId = safeId(input.isGuestWeb ? 'guest' : 'agent');
  const path = `syncPlans/${planId}/participants/${participantId}`;
  try {
    await setDoc(doc(db, 'syncPlans', planId, 'participants', participantId), {
      planId,
      name: clip(input.name, SYNQ_LIMITS.DISPLAY_NAME_MAX),
      isGuestWeb: input.isGuestWeb,
      freeWindows: sanitizeStringList(input.freeWindows, SYNQ_LIMITS.TIME_LIST_MAX, SYNQ_LIMITS.TIME_ITEM_MAX),
      diet: sanitizeStringList(input.diet, SYNQ_LIMITS.DIET_LIST_MAX, SYNQ_LIMITS.DIET_ITEM_MAX),
      preferredStation: clip(input.preferredStation, SYNQ_LIMITS.AREA_MAX),
      budgetMaxGBP: Math.min(1000, Math.max(0, Number(input.budgetMaxGBP) || 0)),
      note: clip(input.note, SYNQ_LIMITS.NOTE_MAX),
      createdAt: serverTimestamp(),
    });
    return participantId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function lockSyncPlanWithConsensus(
  planId: string,
  consensus: ConsensusResult
): Promise<void> {
  const path = `syncPlans/${planId}`;
  const cleanConsensus: Record<string, unknown> = {
    winningSlot: clip(consensus.winningSlot, 120),
    primaryPick: {
      venueName: clip(consensus.primaryPick.venueName, 120),
      neighborhood: clip(consensus.primaryPick.neighborhood, 120),
      estimatedCostPerPersonGBP: Math.min(
        500,
        Math.max(0, Number(consensus.primaryPick.estimatedCostPerPersonGBP) || 0)
      ),
      whyItWins: clip(consensus.primaryPick.whyItWins, 320),
    },
    backupPick: {
      venueName: clip(consensus.backupPick.venueName, 120),
      ...(consensus.backupPick.neighborhood
        ? { neighborhood: clip(consensus.backupPick.neighborhood, 120) }
        : {}),
      whyItWorks: clip(consensus.backupPick.whyItWorks, 320),
    },
    ...(consensus.tradeOffNotes ? { tradeOffNotes: clip(consensus.tradeOffNotes, 400) } : {}),
    whatsappShareMessage: clip(consensus.whatsappShareMessage, 1000),
    lockedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'syncPlans', planId), {
      status: 'LOCKED',
      consensus: cleanConsensus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSyncPlan(planId: string): Promise<void> {
  const path = `syncPlans/${planId}`;
  try {
    const participants = await fetchPlanParticipants(planId);
    const batch = writeBatch(db);
    for (const p of participants) {
      batch.delete(doc(db, 'syncPlans', planId, 'participants', p.id));
    }
    batch.delete(doc(db, 'syncPlans', planId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadStarterPack(uid: string): Promise<void> {
  const starterMemories: Array<{
    rawText: string;
    cleanSummary: string;
    category: MemoryCategory;
    peopleMentioned: string[];
    locationOrVenue: string | null;
    dueDateISO: string | null;
    triggerHangoutWith: string[];
  }> = [
    {
      rawText: 'Sam raved about Kanada-Ya ramen near St Giles in Soho—definitely go next time we meet.',
      cleanSummary: 'Saved Kanada-Ya ramen in Soho (recommended by Sam).',
      category: 'PLACE',
      peopleMentioned: ['Sam'],
      locationOrVenue: 'Kanada-Ya, Soho',
      dueDateISO: null,
      triggerHangoutWith: ['Sam'],
    },
    {
      rawText: 'Remind me to book my car MOT before March 15th and pick up new wiper blades first.',
      cleanSummary: 'Book car MOT and replace wiper blades before March 15.',
      category: 'TASK',
      peopleMentioned: [],
      locationOrVenue: null,
      dueDateISO: '2027-03-15',
      triggerHangoutWith: [],
    },
    {
      rawText: 'Mum mentioned she loves the ceramic teapot from Toast and wants a quiet afternoon tea in Marylebone.',
      cleanSummary: 'Gift idea for Mum: ceramic teapot from Toast.',
      category: 'GIFT',
      peopleMentioned: ['Mum'],
      locationOrVenue: 'Marylebone',
      dueDateISO: null,
      triggerHangoutWith: [],
    },
    {
      rawText: 'Catch up with Maya and Jake for Friday food and drinks—Maya is vegan and finishes near Victoria at 6:30.',
      cleanSummary: 'Plan Friday vegan-friendly food and drinks with Maya and Jake.',
      category: 'HANGOUT_TRIGGER',
      peopleMentioned: ['Maya', 'Jake'],
      locationOrVenue: 'Soho / Victoria',
      dueDateISO: null,
      triggerHangoutWith: ['Maya', 'Jake'],
    },
    {
      rawText: 'Startup idea: zero-login guest links inside WhatsApp so friends never hit a signup wall to pick a dinner spot.',
      cleanSummary: 'Growth loop idea: zero-login guest web links for effortless plan coordination.',
      category: 'IDEA',
      peopleMentioned: [],
      locationOrVenue: null,
      dueDateISO: null,
      triggerHangoutWith: [],
    },
  ];

  const batch = writeBatch(db);
  for (const m of starterMemories) {
    const id = safeId('mem');
    batch.set(doc(db, 'users', uid, 'memories', id), {
      ownerId: uid,
      rawText: m.rawText,
      cleanSummary: m.cleanSummary,
      category: m.category,
      peopleMentioned: m.peopleMentioned,
      locationOrVenue: m.locationOrVenue,
      dueDateISO: m.dueDateISO,
      triggerHangoutWith: m.triggerHangoutWith,
      completed: false,
      sourceType: 'TEXT',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const starterContacts = [
    { name: 'Sam', handle: 'sam.r', usualArea: 'Soho', dietNote: 'No shellfish', onSynq: true },
    { name: 'Maya', handle: 'maya.k', usualArea: 'Victoria', dietNote: 'Vegan', onSynq: false },
    { name: 'Jake', handle: '', usualArea: 'Clapham', dietNote: 'No restrictions', onSynq: false },
  ];
  for (const c of starterContacts) {
    const cid = safeId('cnt');
    batch.set(doc(db, 'users', uid, 'contacts', cid), {
      ownerId: uid,
      name: c.name,
      handle: c.handle || null,
      usualArea: c.usualArea,
      dietNote: c.dietNote,
      onSynq: c.onSynq,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'users', uid), {
    starterSeeded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}
