import type { RP, ChatMsg, Character, World } from "../db";
import { est } from "./utils";
import { getModel } from "./models";

export interface PromptMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const BUDGET = 1200;

function buildLayerA(rp: RP, chars: Character[], world?: World): string {
  if (rp.coreSysCache && !chars.length && !world) return rp.coreSysCache;

  const rules = rp.sysPrompt.trim()
    || "Immersive collaborative roleplay. Stay in character. Follow player directions precisely. Advance the story.";

  const worldDesc = world?.desc?.slice(0, 150) || rp.lore.slice(0, 150);
  const charLines = chars
    .map((c) => `<CHAR id="${c.id}">${c.name}: ${c.desc.slice(0, 80)}</CHAR>`)
    .join("\n    ");

  return `<RP>
  <RULES>${rules}</RULES>
  <WORLD>${worldDesc}</WORLD>
  <CHARS>
    ${charLines || "(no characters defined)"}
  </CHARS>
</RP>
Write naturally. Advance story. Match player tone. Stop at natural breaks.`;
}

function buildLayerB(rp: RP): string {
  const parts: string[] = [];
  if (rp.memorySummary?.trim())
    parts.push(`Recent summary: ${rp.memorySummary.slice(0, 300)}`);
  if (rp.summary?.trim())
    parts.push(`Story so far: ${rp.summary.slice(0, 200)}`);
  const facts = rp.facts.filter(Boolean).slice(0, 5).map((f) => `- ${f}`).join("\n");
  if (facts) parts.push(`Key facts:\n${facts}`);
  if (!parts.length) return "";
  return `<MEMORY>\n${parts.join("\n")}\n</MEMORY>`;
}

function getActiveChars(recent: ChatMsg[], chars: Character[]): string {
  const nameSet = new Set<string>();
  for (const msg of recent.slice(-6)) {
    for (const c of chars) {
      if (msg.content.toLowerCase().includes(c.name.toLowerCase())) {
        nameSet.add(c.name);
      }
    }
  }
  return [...nameSet].join(", ") || "";
}

function buildLayerC(recent: ChatMsg[], chars: Character[], maxTokens: number): string {
  const active = getActiveChars(recent, chars);
  const turns = recent.slice(-12);
  const truncated = turns.map((m) => {
    const tag = m.role === "user" ? "user" : "ai";
    return `<${tag}>${m.content.slice(0, 120)}</${tag}>`;
  }).join("\n  ");

  return `${active ? `<ACTIVE>${active}</ACTIVE>\n` : ""}<RECENT>
  ${truncated}
</RECENT>`;
}

function buildLayerD(input: string, lastAI?: ChatMsg): string {
  const cont = lastAI ? `  <CONTINUE_FROM>${lastAI.content.slice(-100)}</CONTINUE_FROM>\n` : "";
  return `<CURRENT>
  <INPUT>${input.slice(0, 180)}</INPUT>
${cont}</CURRENT>`;
}

export function build4LayerPrompt(
  rp: RP,
  chars: Character[],
  recentMsgs: ChatMsg[],
  input: string,
  world?: World
): PromptMessage[] {
  const model = getModel(rp.model);
  const style = model.promptStyle;

  if (style === "plain") {
    const sys = [
      rp.sysPrompt.trim() || "Collaborative roleplay. Stay in character.",
      rp.lore.trim() ? `World: ${rp.lore.slice(0, 200)}` : "",
      chars.length ? `Characters: ${chars.map((c) => `${c.name} — ${c.desc.slice(0, 60)}`).join("; ")}` : "",
      rp.summary.trim() ? `Story so far: ${rp.summary.slice(0, 200)}` : "",
      rp.facts.filter(Boolean).length ? `Facts: ${rp.facts.slice(0, 3).join(", ")}` : "",
    ].filter(Boolean).join("\n\n");

    const msgs: PromptMessage[] = [{ role: "system", content: sys }];
    for (const m of recentMsgs.slice(-12)) {
      if (m.role === "user") msgs.push({ role: "user", content: m.content });
      else if (m.role === "assistant") msgs.push({ role: "assistant", content: m.content });
    }
    msgs.push({ role: "user", content: input });
    return msgs;
  }

  const layerA = buildLayerA(rp, chars, world);
  const layerB = buildLayerB(rp);
  const lastAI = [...recentMsgs].reverse().find((m) => m.role === "assistant");

  let layerC = buildLayerC(recentMsgs, chars, 400);
  const layerD = buildLayerD(input, lastAI);

  let budgetUsed = est(layerA) + est(layerB) + est(layerC) + est(layerD);
  if (budgetUsed > BUDGET) {
    layerC = buildLayerC(recentMsgs.slice(-6), chars, 200);
    budgetUsed = est(layerA) + est(layerB) + est(layerC) + est(layerD);
  }

  const sysContent = [layerA, layerB, layerC, layerD].filter(Boolean).join("\n\n");

  if (style === "cot") {
    return [
      { role: "system", content: sysContent },
      { role: "user", content: input },
    ];
  }

  return [
    { role: "system", content: sysContent },
    { role: "user", content: input },
  ];
}

export function buildSummarizationPrompt(
  msgs: ChatMsg[],
  existingFacts: string[],
  chars: Character[]
): { role: string; content: string }[] {
  const charSections = chars
    .map((c) => `[${c.name}]\nWhat this character did, said, decided, or feels.`)
    .join("\n\n");

  const prompt = `You are a story state extractor. Return structured output ONLY — no preamble.

EXISTING CANON FACTS (preserve unless explicitly contradicted):
${existingFacts.join("\n") || "(none yet)"}

Return in this EXACT format:

<SUMMARY>
[Plot]
What happened.

${charSections || "[Characters]\nNotable character actions."}

[Player Direction]
What the player is steering toward.
</SUMMARY>

<FACTS>
[FACTS]
- one fact per line

[RELATIONSHIPS]
- one relationship per line
</FACTS>

Rules:
- SUMMARY under 500 words
- FACTS: preserve existing, add new, remove only if explicitly resolved
- No invented facts

--- CONVERSATION ---
${msgs.map((m) => `${m.role === "user" ? "▸ PLAYER" : "▸ AI"}: ${m.content}`).join("\n\n")}`;

  return [{ role: "user", content: prompt }];
}

export function parseSummarizationResponse(raw: string, existingFacts: string[]): { summary: string; facts: string[] } {
  const summaryMatch = raw.match(/<SUMMARY>([\s\S]*?)<\/SUMMARY>/);
  const factsMatch = raw.match(/<FACTS>([\s\S]*?)<\/FACTS>/);
  const summary = summaryMatch?.[1]?.trim() ?? raw;
  const factsRaw = factsMatch?.[1]?.trim() ?? existingFacts.join("\n");
  const facts = factsRaw.split("\n").map((l) => l.trim()).filter(Boolean);
  return { summary, facts };
}

export function buildWAPrompt(
  mode: "impersonate" | "continue" | "expand",
  input: string,
  recentMsgs: ChatMsg[],
  rp: RP,
  chars: Character[]
): { system: string; user: string; maxTokens: number; temperature: number } {
  const ctx = recentMsgs.slice(-16)
    .map((m) => (m.role === "user" ? "PLAYER" : "AI") + ": " + m.content)
    .join("\n\n");

  const memory = [
    rp.lore.trim() ? `=== WORLD ===\n${rp.lore.trim()}` : "",
    chars.length ? `=== CHARACTERS ===\n${chars.map((c) => `▸ ${c.name}: ${c.desc.slice(0, 80)}`).join("\n")}` : "",
    rp.facts.filter(Boolean).length ? `=== FACTS ===\n${rp.facts.filter(Boolean).join("\n")}` : "",
    rp.summary.trim() ? `=== STORY SO FAR ===\n${rp.summary.slice(0, 300)}` : "",
  ].filter(Boolean).join("\n\n");

  const rules = rp.sysPrompt.trim()
    ? `=== HARD RULES ===\n${rp.sysPrompt.trim()}\n\n`
    : "";

  if (mode === "impersonate") {
    return {
      system: rules + "You are a masterful writing assistant. Write the PLAYER's next input — action, dialogue, or direction — based on the story. Return ONLY the player's text — no labels, no quotes, no preamble.",
      user: (memory ? memory + "\n\n" : "") + "=== RECENT ===\n" + ctx + (input.trim() ? "\n\n=== PLAYER DRAFT ===\n" + input.trim() + "\nExpand this into the player's next message:" : "\n\nNow write the player's next message:"),
      maxTokens: 900,
      temperature: 0.95,
    };
  }
  if (mode === "continue") {
    const lastAI = recentMsgs.filter((m) => m.role === "assistant").slice(-1)[0]?.content || "";
    return {
      system: rules + "You are a writing assistant. Continue the player's text SEAMLESSLY — no repetition, no preamble. Match tone and style exactly.",
      user: (memory ? memory + "\n\n" : "") + (lastAI ? `Last AI response:\n${lastAI}\n\n` : "") + (input.trim() ? `=== PLAYER DRAFT ===\n${input.trim()}\nContinue seamlessly:` : `Recent:\n${ctx}\n\nWrite the player's next action:`),
      maxTokens: 700,
      temperature: 0.95,
    };
  }
  const draft = input.trim();
  return {
    system: rules + "You are a masterful prose writer. Take the writer's SKELETON and expand it into RICH, DETAILED prose. Preserve ALL information from the skeleton. Return ONLY the expanded prose.",
    user: (memory ? memory + "\n\n" : "") + "=== RECENT ===\n" + ctx + "\n\n=== WRITER'S SKELETON ===\n" + draft + "\n\nNow expand into full prose:",
    maxTokens: 3000,
    temperature: 0.88,
  };
}

export function buildAutocompletePrompt(
  input: string, recentMsgs: ChatMsg[], rp: RP, chars: Character[]
): { system: string; user: string } {
  const ctx = recentMsgs.slice(-6)
    .map((m) => (m.role === "user" ? "PLAYER" : "AI") + ": " + m.content)
    .join("\n\n");

  const memory = [
    rp.lore.trim() ? `=== LORE ===\n${rp.lore.trim()}` : "",
    chars.length ? `=== CHARS ===\n${chars.map((c) => `▸ ${c.name}: ${c.desc.slice(0, 60)}`).join("\n")}` : "",
    rp.facts.filter(Boolean).slice(0, 3).length ? `=== FACTS ===\n${rp.facts.filter(Boolean).slice(0, 3).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");

  return {
    system: (rp.sysPrompt.trim() ? `=== RULES ===\n${rp.sysPrompt.trim()}\n\n` : "") +
      "You are an inline co-writer. Continue or expand the player's text seamlessly. Return ONLY the continuation — no explanation, no labels, no repetition.",
    user: (memory ? memory + "\n\n" : "") + (ctx ? `=== CONTEXT ===\n${ctx}\n\n` : "") +
      `=== USER DRAFT ===\n${input}\nContinue:`,
  };
}
