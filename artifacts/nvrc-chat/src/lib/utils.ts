import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }

export const est = (text = "") =>
  Math.ceil((text || "").split(/\s+/).filter(Boolean).length * 1.3);

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const fmtTime = (ts: number): string => {
  const d = new Date(ts);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 60000) return "just now";
  if (diff < 3600000) return Math.floor(diff / 60000) + "m ago";
  if (diff < 86400000) return Math.floor(diff / 3600000) + "h ago";
  if (diff < 604800000) return Math.floor(diff / 86400000) + "d ago";
  return d.toLocaleDateString();
};

export const fmtDate = (ts: number): string =>
  new Date(ts).toLocaleDateString("en-US", {
    year: "numeric", month: "short", day: "numeric",
  });

export const truncate = (text: string, max: number): string =>
  text.length > max ? text.slice(0, max) + "…" : text;

export const similarity = (a: string, b: string): number => {
  if (!a || !b) return 0;
  const sa = a.toLowerCase().split(/\s+/);
  const sb = new Set(b.toLowerCase().split(/\s+/));
  const common = sa.filter((w) => sb.has(w)).length;
  return common / Math.max(sa.length, sb.size);
};

export const parseStops = (stopText: string): string | string[] | undefined => {
  if (!stopText?.trim()) return undefined;
  const items = stopText.split(",").map((s) => s.trim()).filter(Boolean);
  if (!items.length) return undefined;
  return items.length === 1 ? items[0] : items;
};

export const getAdaptiveTemp = (txt = ""): number => {
  if (/fight|attack|shoot|run|danger|combat|stab|slash|battle/i.test(txt)) return 0.7;
  if (/quiet|calm|reflect|think|remember|wonder|feel|hope|dream/i.test(txt)) return 0.88;
  return 0.82;
};

export const exportJson = (data: unknown, filename: string) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

export const readJsonFile = (file: File): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try { resolve(JSON.parse(e.target?.result as string)); }
      catch (err) { reject(err); }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
