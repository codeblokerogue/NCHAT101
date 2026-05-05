import Dexie, { type Table } from "dexie";

export interface GenerationConfig {
  temperature: number;
  topP: number;
  maxTokens: number;
  frequencyPenalty: number;
  presencePenalty: number;
  responseFormat: "text" | "json";
  thinkingEnabled: boolean;
  streamingEnabled: boolean;
  stopText: string;
}

export interface RP {
  id?: number;
  name: string;
  created: number;
  lastActive: number;
  status: "active" | "archived";
  worldId?: number;
  sysPrompt: string;
  lore: string;
  customInstructions: string;
  facts: string[];
  charIds: number[];
  model: string;
  generation: GenerationConfig;
  summary: string;
  memorySummary: string;
  coreSysCache: string;
  nextSeqNum: number;
  totalTurns: number;
  lastSeqNum: number;
}

export interface Character {
  id?: number;
  name: string;
  desc: string;
  tags: string[];
}

export interface World {
  id?: number;
  name: string;
  desc: string;
  rules: string;
  factions: string[];
  locations: string[];
  timeline: string;
}

export interface ChatMsg {
  id?: number;
  rpId: number;
  seqNum: number;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  tokensEst: number;
}

export interface Setting {
  key: string;
  value: unknown;
}

export interface Template {
  id?: number;
  type: "rp" | "character" | "prompt";
  name: string;
  data: Record<string, unknown>;
}

export const DEFAULT_GENERATION: GenerationConfig = {
  temperature: 0.85,
  topP: 1,
  maxTokens: 2048,
  frequencyPenalty: 0,
  presencePenalty: 0,
  responseFormat: "text",
  thinkingEnabled: false,
  streamingEnabled: true,
  stopText: "",
};

export const DEFAULT_RP: Omit<RP, "id"> = {
  name: "",
  created: 0,
  lastActive: 0,
  status: "active",
  sysPrompt: "",
  lore: "",
  customInstructions: "",
  facts: [],
  charIds: [],
  model: "meta/llama-4-maverick-17b-128e-instruct",
  generation: { ...DEFAULT_GENERATION },
  summary: "",
  memorySummary: "",
  coreSysCache: "",
  nextSeqNum: 0,
  totalTurns: 0,
  lastSeqNum: 0,
};

class ForgeStudioDB extends Dexie {
  rps!: Table<RP>;
  characters!: Table<Character>;
  worlds!: Table<World>;
  chats!: Table<ChatMsg>;
  settings!: Table<Setting>;
  templates!: Table<Template>;

  constructor() {
    super("forge-studio");
    this.version(1).stores({
      rps: "++id, name, created, lastActive, status, worldId",
      characters: "++id, name",
      worlds: "++id, name",
      chats: "++id, rpId, seqNum, [rpId+seqNum], timestamp",
      settings: "key",
      templates: "++id, type, name",
    });
  }
}

export const db = new ForgeStudioDB();

export const getSetting = async <T>(key: string, fallback: T): Promise<T> => {
  const row = await db.settings.get(key);
  return row ? (row.value as T) : fallback;
};

export const setSetting = (key: string, value: unknown) =>
  db.settings.put({ key, value });

export const getApiKeys = async () => ({
  nvidia: (await getSetting<string>("apikey:nvidia", "")) ||
    (import.meta.env.VITE_NVIDIA_API_KEY as string) || "",
  deepseek: (await getSetting<string>("apikey:deepseek", "")) ||
    (import.meta.env.VITE_DEEPSEEK_API_KEY as string) || "",
  moonshot: (await getSetting<string>("apikey:moonshot", "")) ||
    (import.meta.env.VITE_MOONSHOT_API_KEY as string) || "",
});

export const getLastRpId = () => getSetting<number | null>("lastRpId", null);
export const setLastRpId = (id: number | null) => setSetting("lastRpId", id);

export const loadRecentMessages = (rpId: number, limit = 50): Promise<ChatMsg[]> =>
  db.chats
    .where("[rpId+seqNum]")
    .between([rpId, 0], [rpId, Infinity])
    .reverse()
    .limit(limit)
    .toArray()
    .then((rows) => rows.reverse());

export const loadOlderMessages = (rpId: number, beforeSeqNum: number, limit = 50): Promise<ChatMsg[]> =>
  db.chats
    .where("[rpId+seqNum]")
    .between([rpId, 0], [rpId, beforeSeqNum], true, false)
    .reverse()
    .limit(limit)
    .toArray()
    .then((rows) => rows.reverse());

export const countOlderMessages = (rpId: number, beforeSeqNum: number): Promise<number> =>
  db.chats
    .where("[rpId+seqNum]")
    .between([rpId, 0], [rpId, beforeSeqNum], true, false)
    .count();

export const addMessage = (msg: Omit<ChatMsg, "id">): Promise<number> =>
  db.chats.add(msg as ChatMsg);

export const deleteMessage = (id: number): Promise<void> =>
  db.chats.delete(id);

export const deleteRP = (rpId: number): Promise<void> =>
  db.transaction("rw", db.rps, db.chats, async () => {
    await db.rps.delete(rpId);
    await db.chats.where("rpId").equals(rpId).delete();
  });

export const duplicateRP = async (rpId: number): Promise<number> => {
  const rp = await db.rps.get(rpId);
  if (!rp) throw new Error("RP not found");
  const now = Date.now();
  const newId = await db.rps.add({
    ...rp,
    id: undefined,
    name: rp.name + " (copy)",
    created: now,
    lastActive: now,
    nextSeqNum: 0,
    totalTurns: 0,
    lastSeqNum: 0,
    coreSysCache: "",
    summary: "",
    memorySummary: "",
  } as RP);
  return newId as number;
};
