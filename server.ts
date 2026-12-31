import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_FAST = 'gemini-helium';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

// Security headers suitable for iFrame preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const ParseDumpSchema = z.object({
  rawText: z.string().trim().min(1).max(2000),
  todayISO: z.string().max(32).optional(),
  homeArea: z.string().max(80).optional(),
});

const MemorySnapshotSchema = z.object({
  id: z.string().min(1).max(128),
  category: z.enum(['PLACE', 'TASK', 'IDEA', 'PERSON_NOTE', 'GIFT', 'HANGOUT_TRIGGER']),
  cleanSummary: z.string().max(400),
  rawText: z.string().max(2000).optional(),
  peopleMentioned: z.array(z.string().max(60)).max(10).optional(),
  locationOrVenue: z.string().max(160).nullable().optional(),
  dueDateISO: z.string().max(32).nullable().optional(),
  completed: z.boolean().optional(),
});

const RecallSchema = z.object({
  question: z.string().trim().min(1).max(500),
  memories: z.array(MemorySnapshotSchema).max(150),
});

const ParticipantSchema = z.object({
  name: z.string().trim().min(1).max(80),
  isGuestWeb: z.boolean().optional(),
  freeWindows: z.array(z.string().max(80)).max(8),
  diet: z.array(z.string().max(40)).max(8),
  preferredStation: z.string().max(80),
  budgetMaxGBP: z.number().min(0).max(1000),
  note: z.string().max(240),
});

const NegotiateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  area: z.string().trim().min(1).max(100),
  budgetMaxGBP: z.number().min(0).max(1000),
  vibe: z.string().max(200),
  timeWindowHint: z.string().max(120),
  hostName: z.string().max(80),
  participants: z.array(ParticipantSchema).min(1).max(20),
  savedPlaces: z.array(z.string().max(160)).max(20).optional(),
});

const MorningBriefSchema = z.object({
  displayName: z.string().max(80),
  homeArea: z.string().max(80).optional(),
  todayISO: z.string().max(32),
  memories: z.array(MemorySnapshotSchema).max(60),
  activePlanTitles: z.array(z.string().max(120)).max(10).optional(),
});

function formatUpstreamError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach Synq AI right now. Please try again.',
  };
}

function parseJsonText<T>(raw: string | undefined, fallbackMsg: string): T {
  if (!raw) throw new Error(fallbackMsg);
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'synq' });
});

app.post('/api/ai/parse-dump', async (req: Request, res: Response) => {
  const parsed = ParseDumpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid brain dump input.', details: parsed.error.flatten() });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }

  const { rawText, todayISO, homeArea } = parsed.data;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction: `You are Synq, a sharp Personal Second Brain parser.
Split the user's raw input into every distinct memory, saved place, task, idea, person note, gift idea, or social hangout intent.
Today's date is ${todayISO || new Date().toISOString().slice(0, 10)}. User's home area: ${homeArea || 'London'}.
Rules:
- Keep cleanSummary concise (1 clear sentence, max 180 chars).
- Resolve relative dates like "next Friday" or "before March 15th" to YYYY-MM-DD when clearly implied, else null.
- Populate peopleMentioned with first names or full names mentioned.
- Set category to HANGOUT_TRIGGER whenever the user mentions wanting to meet, grab coffee/drinks/dinner, or plan something with someone.
- Extract locationOrVenue with venue name and area when relevant, else null.
- Extract triggerHangoutWith only when a meetup/hangout intent exists for those people.`,
      input: rawText,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  category: {
                    type: 'string',
                    enum: ['PLACE', 'TASK', 'IDEA', 'PERSON_NOTE', 'GIFT', 'HANGOUT_TRIGGER'],
                  },
                  cleanSummary: { type: 'string' },
                  peopleMentioned: { type: 'array', items: { type: 'string' } },
                  locationOrVenue: { type: ['string', 'null'] },
                  dueDateISO: { type: ['string', 'null'] },
                  triggerHangoutWith: { type: 'array', items: { type: 'string' } },
                },
                required: [
                  'category',
                  'cleanSummary',
                  'peopleMentioned',
                  'locationOrVenue',
                  'dueDateISO',
                  'triggerHangoutWith',
                ],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    const data = parseJsonText<{ items: unknown[] }>(
      interaction.output_text,
      'Empty response from brain dump parser.'
    );
    res.json({ items: Array.isArray(data.items) ? data.items.slice(0, 12) : [] });
  } catch (err) {
    console.error('parse-dump error:', err);
    const { status, message } = formatUpstreamError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/recall', async (req: Request, res: Response) => {
  const parsed = RecallSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recall query.' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }

  const { question, memories } = parsed.data;
  if (memories.length === 0) {
    res.json({
      answer: 'Your Second Brain is empty right now. Save a thought, place, or note in Stream first, then ask me anything about it.',
      citedMemoryIds: [],
      followUpSuggestions: [],
    });
    return;
  }

  const contextLines = memories.map((m) =>
    JSON.stringify({
      id: m.id,
      category: m.category,
      summary: m.cleanSummary,
      raw: m.rawText?.slice(0, 260),
      people: m.peopleMentioned || [],
      place: m.locationOrVenue || null,
      due: m.dueDateISO || null,
      done: Boolean(m.completed),
    })
  );

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction: `You are Synq Recall, a grounded personal memory assistant.
Answer the user's question STRICTLY from the provided memory JSON records.
Rules:
- Never invent facts, places, dates, or people not present in the memories.
- If nothing matches, state clearly what is missing and offer 2 helpful suggestions.
- Return exact memory IDs used in citedMemoryIds.
- Keep answers warm, crisp, and practical (2–5 short sentences).`,
      input: `Question: ${question}\n\nMemories:\n${contextLines.join('\n')}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            citedMemoryIds: { type: 'array', items: { type: 'string' } },
            followUpSuggestions: { type: 'array', items: { type: 'string' } },
          },
          required: ['answer', 'citedMemoryIds', 'followUpSuggestions'],
        },
      },
    });

    const data = parseJsonText<{
      answer: string;
      citedMemoryIds: string[];
      followUpSuggestions: string[];
    }>(interaction.output_text, 'Empty recall response.');

    const validIds = new Set(memories.map((m) => m.id));
    res.json({
      answer: data.answer,
      citedMemoryIds: (data.citedMemoryIds || []).filter((id) => validIds.has(id)).slice(0, 8),
      followUpSuggestions: (data.followUpSuggestions || []).slice(0, 3),
    });
  } catch (err) {
    console.error('recall error:', err);
    const { status, message } = formatUpstreamError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/negotiate', async (req: Request, res: Response) => {
  const parsed = NegotiateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sync plan data for negotiation.' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }

  const payload = parsed.data;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      store: false,
      generation_config: { thinking_level: 'medium' },
      system_instruction: `You are Synq, an autonomous Agent-to-Agent Social Coordinator.
You are resolving a real-life hangout across a group of friends who submitted their availability windows, dietary requirements, starting stations, budgets, and notes.
Rules:
- Pick the fairest overlapping winningSlot based on everyone's freeWindows and the plan timeWindowHint.
- Recommend 2 real, well-known, well-loved venues (primaryPick + backupPick) in or very near the requested area that strictly respect EVERY participant's dietary needs and the lowest budget ceiling in the group.
- If the host has relevant savedPlaces in their Second Brain that match the vibe, area, budget, and diet, strongly prefer them and mention it in whyItWins.
- Keep cost realistic in GBP (£) per person.
- Write a crisp, ready-to-paste whatsappShareMessage that summarizes the locked plan cleanly.`,
      input: JSON.stringify(payload),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            winningSlot: { type: 'string' },
            primaryPick: {
              type: 'object',
              properties: {
                venueName: { type: 'string' },
                neighborhood: { type: 'string' },
                estimatedCostPerPersonGBP: { type: 'number' },
                whyItWins: { type: 'string' },
              },
              required: ['venueName', 'neighborhood', 'estimatedCostPerPersonGBP', 'whyItWins'],
            },
            backupPick: {
              type: 'object',
              properties: {
                venueName: { type: 'string' },
                neighborhood: { type: 'string' },
                whyItWorks: { type: 'string' },
              },
              required: ['venueName', 'whyItWorks'],
            },
            tradeOffNotes: { type: 'string' },
            whatsappShareMessage: { type: 'string' },
          },
          required: ['winningSlot', 'primaryPick', 'backupPick', 'whatsappShareMessage'],
        },
      },
    });

    const data = parseJsonText<Record<string, unknown>>(
      interaction.output_text,
      'Empty consensus response.'
    );
    res.json(data);
  } catch (err) {
    console.error('negotiate error:', err);
    const { status, message } = formatUpstreamError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/morning-brief', async (req: Request, res: Response) => {
  const parsed = MorningBriefSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid morning brief input.' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }

  const { displayName, homeArea, todayISO, memories, activePlanTitles } = parsed.data;
  if (memories.length === 0 && (!activePlanTitles || activePlanTitles.length === 0)) {
    res.json({
      headline: `Good day, ${displayName}`,
      summary: 'Capture your first voice note or thought below to start building your Second Brain.',
      resurfacedMemoryId: null,
      resurfacedReason: null,
      suggestedAction: null,
    });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_FAST,
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction: `You are Synq, creating a crisp Morning Brief for ${displayName} (${homeArea || 'London'}) on ${todayISO}.
Look at their open tasks, deadlines, saved places, people notes, and active Sync Plans.
Surface 1 genuinely useful forgotten memory ID (resurfacedMemoryId) if one fits today or an upcoming date/hangout, otherwise null.
Write tightly: headline (max 8 words), summary (2 crisp sentences max), resurfacedReason (1 short sentence), suggestedAction (short 3–6 word CTA).`,
      input: JSON.stringify({
        activePlanTitles: activePlanTitles || [],
        memories: memories.slice(0, 40).map((m) => ({
          id: m.id,
          category: m.category,
          summary: m.cleanSummary,
          people: m.peopleMentioned || [],
          place: m.locationOrVenue || null,
          due: m.dueDateISO || null,
          done: Boolean(m.completed),
        })),
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            summary: { type: 'string' },
            resurfacedMemoryId: { type: ['string', 'null'] },
            resurfacedReason: { type: ['string', 'null'] },
            suggestedAction: { type: ['string', 'null'] },
          },
          required: ['headline', 'summary', 'resurfacedMemoryId', 'resurfacedReason', 'suggestedAction'],
        },
      },
    });

    const data = parseJsonText<{
      headline: string;
      summary: string;
      resurfacedMemoryId: string | null;
      resurfacedReason: string | null;
      suggestedAction: string | null;
    }>(interaction.output_text, 'Empty morning brief response.');

    const validIds = new Set(memories.map((m) => m.id));
    res.json({
      headline: data.headline,
      summary: data.summary,
      resurfacedMemoryId:
        data.resurfacedMemoryId && validIds.has(data.resurfacedMemoryId)
          ? data.resurfacedMemoryId
          : null,
      resurfacedReason: data.resurfacedReason,
      suggestedAction: data.suggestedAction,
    });
  } catch (err) {
    console.error('morning-brief error:', err);
    const { status, message } = formatUpstreamError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Synq server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Synq server:', err);
  process.exit(1);
});
