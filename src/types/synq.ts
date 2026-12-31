export const SYNQ_LIMITS = {
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  HANDLE_MAX: 40,
  EMAIL_MAX: 160,
  AREA_MAX: 80,
  DIET_LIST_MAX: 8,
  DIET_ITEM_MAX: 40,
  TIME_LIST_MAX: 8,
  TIME_ITEM_MAX: 80,
  RAW_TEXT_MAX: 2000,
  SUMMARY_MAX: 400,
  PEOPLE_LIST_MAX: 10,
  PEOPLE_ITEM_MAX: 60,
  VENUE_MAX: 160,
  DUE_DATE_MAX: 32,
  PLAN_TITLE_MAX: 120,
  PLAN_AREA_MAX: 100,
  PLAN_VIBE_MAX: 200,
  PLAN_WINDOW_MAX: 120,
  NOTE_MAX: 240,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const HANDLE_PATTERN = /^[a-zA-Z0-9_.]+$/;

export type MemoryCategory =
  | 'PLACE'
  | 'TASK'
  | 'IDEA'
  | 'PERSON_NOTE'
  | 'GIFT'
  | 'HANGOUT_TRIGGER';

export type MemorySourceType = 'TEXT' | 'VOICE' | 'SHARE_LINK';
export type BudgetTier = '£' | '££' | '£££';
export type SyncPlanStatus = 'COLLECTING' | 'NEGOTIATING' | 'LOCKED';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  handle: string;
  email?: string;
  homeArea: string;
  diet: string[];
  budgetTier: BudgetTier;
  preferredTimes: string[];
  maxTravelMins: number;
  starterSeeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemoryItem {
  id: string;
  ownerId: string;
  rawText: string;
  cleanSummary: string;
  category: MemoryCategory;
  peopleMentioned: string[];
  locationOrVenue?: string | null;
  dueDateISO?: string | null;
  triggerHangoutWith: string[];
  completed: boolean;
  sourceType: MemorySourceType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CircleContact {
  id: string;
  ownerId: string;
  name: string;
  handle?: string | null;
  usualArea: string;
  dietNote: string;
  onSynq: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VenuePick {
  venueName: string;
  neighborhood: string;
  estimatedCostPerPersonGBP: number;
  whyItWins: string;
}

export interface BackupPick {
  venueName: string;
  neighborhood?: string;
  whyItWorks: string;
}

export interface ConsensusResult {
  winningSlot: string;
  primaryPick: VenuePick;
  backupPick: BackupPick;
  tradeOffNotes?: string;
  whatsappShareMessage: string;
  lockedAt?: unknown;
}

export interface SyncPlan {
  id: string;
  hostUid: string;
  hostName: string;
  title: string;
  area: string;
  budgetMaxGBP: number;
  vibe: string;
  timeWindowHint: string;
  status: SyncPlanStatus;
  consensus?: ConsensusResult | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SyncParticipant {
  id: string;
  planId: string;
  name: string;
  isGuestWeb: boolean;
  freeWindows: string[];
  diet: string[];
  preferredStation: string;
  budgetMaxGBP: number;
  note: string;
  createdAt?: unknown;
}

export interface ParsedDumpItem {
  category: MemoryCategory;
  cleanSummary: string;
  peopleMentioned: string[];
  locationOrVenue: string | null;
  dueDateISO: string | null;
  triggerHangoutWith: string[];
}

export interface RecallResult {
  answer: string;
  citedMemoryIds: string[];
  followUpSuggestions: string[];
}

export interface MorningBriefResult {
  headline: string;
  summary: string;
  resurfacedMemoryId: string | null;
  resurfacedReason: string | null;
  suggestedAction: string | null;
}

export const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  PLACE: 'Place',
  TASK: 'Task',
  IDEA: 'Idea',
  PERSON_NOTE: 'Person',
  GIFT: 'Gift',
  HANGOUT_TRIGGER: 'Hangout',
};
