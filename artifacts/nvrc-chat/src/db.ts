import Dexie, { type Table } from "dexie";

export interface ChatChar {
  id: number;
  name: string;
  desc: string;
}

export interface ChatMessage {
  role: string;
  content: string;
  ts?: number;
}

export interface GenerationConfig {
  temperatureMode: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  frequencyPenalty: number;
  presencePenalty: number;
  responseFormat: string;
  thinkingEnabled: boolean;
  streamingEnabled: boolean;
  stopText: string;
}

export interface Chat {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  model: string;
  lore: string;
  chars: ChatChar[];
  messages: ChatMessage[];
  summary: string;
  facts: string;
  customInstructions: string;
  sysPrompt: string;
  nextSeqNum: number;
  generation: GenerationConfig;
}

export interface ArchivedMessage {
  chatId: string;
  seqNum: number;
  role: string;
  content: string;
  ts?: number;
}

class NvrcDB extends Dexie {
  chats!: Table<Chat>;
  messages!: Table<ArchivedMessage>;

  constructor() {
    super("nvidia-rp-chat");

    // v1 and v2 declared so Dexie knows the full lineage
    this.version(1).stores({ chats: "id" });
    this.version(2).stores({ chats: "id" });
    this.version(3)
      .stores({
        chats: "id, updatedAt",
        messages: "[chatId+seqNum], chatId",
      })
      .upgrade((tx) => {
        return tx
          .table("chats")
          .toCollection()
          .modify((chat: Chat & { messages: ChatMessage[] }) => {
            const msgs = Array.isArray(chat.messages) ? chat.messages : [];
            if (msgs.length > 0) {
              const records = msgs.map((m, i) => ({
                chatId: chat.id,
                seqNum: i,
                role: m.role,
                content: m.content,
                ts: m.ts || Date.now(),
              }));
              tx.table("messages").bulkAdd(records);
            }
            chat.nextSeqNum = msgs.length;
            chat.messages = msgs.slice(-60);
          });
      });
  }
}

export const db = new NvrcDB();

export const saveChat = (chat: Chat) => db.chats.put(chat);

export const deleteChatFromDB = (id: string) =>
  db.transaction("rw", db.chats, db.messages, async () => {
    await db.chats.delete(id);
    await db.messages.where("chatId").equals(id).delete();
  });

export const archiveMessages = (chatId: string, msgs: ChatMessage[], seqStart: number) => {
  const records = msgs.map((m, i) => ({
    chatId,
    seqNum: seqStart + i,
    role: m.role,
    content: m.content,
    ts: m.ts || Date.now(),
  }));
  return db.messages.bulkPut(records);
};

export const loadArchivedPage = async (
  chatId: string,
  beforeSeqNum: number,
  pageSize = 30
): Promise<ArchivedMessage[]> => {
  const rows = await db.messages
    .where("[chatId+seqNum]")
    .between([chatId, 0], [chatId, beforeSeqNum], true, false)
    .reverse()
    .limit(pageSize)
    .toArray();
  return rows.reverse();
};

export const countArchivedBefore = (chatId: string, beforeSeqNum: number) =>
  db.messages
    .where("[chatId+seqNum]")
    .between([chatId, 0], [chatId, beforeSeqNum], true, false)
    .count();
