import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import type { RP, Character, World, Template } from "../db";

export const useRPs = (): RP[] =>
  useLiveQuery(
    () => db.rps.where("status").equals("active").sortBy("lastActive").then((a) => [...a].reverse()),
    [],
    [] as RP[]
  ) ?? [];

export const useArchivedRPs = (): RP[] =>
  useLiveQuery(
    () => db.rps.where("status").equals("archived").sortBy("lastActive").then((a) => [...a].reverse()),
    [],
    [] as RP[]
  ) ?? [];

export const useRP = (id: number | undefined): RP | undefined =>
  useLiveQuery(
    () => (id !== undefined ? db.rps.get(id) : Promise.resolve(undefined as RP | undefined)),
    [id]
  );

export const useCharacters = (): Character[] =>
  useLiveQuery(
    () => db.characters.orderBy("name").toArray(),
    [],
    [] as Character[]
  ) ?? [];

export const useCharactersByIds = (ids: number[]): Character[] =>
  useLiveQuery(
    () => ids.length ? db.characters.where("id").anyOf(ids).toArray() : Promise.resolve([] as Character[]),
    [ids.join(",")],
    [] as Character[]
  ) ?? [];

export const useWorlds = (): World[] =>
  useLiveQuery(
    () => db.worlds.orderBy("name").toArray(),
    [],
    [] as World[]
  ) ?? [];

export const useWorld = (id: number | undefined): World | undefined =>
  useLiveQuery(
    () => (id !== undefined ? db.worlds.get(id) : Promise.resolve(undefined as World | undefined)),
    [id]
  );

export const useTemplates = (type?: "rp" | "character" | "prompt"): Template[] =>
  useLiveQuery(
    () => type ? db.templates.where("type").equals(type).toArray() : db.templates.toArray(),
    [type],
    [] as Template[]
  ) ?? [];

export const useSetting = <T>(key: string, fallback: T): T =>
  useLiveQuery(
    () => db.settings.get(key).then((r) => r ? (r.value as T) : fallback),
    [key],
    fallback
  ) ?? fallback;

export const useRPCount = (): number =>
  useLiveQuery(
    () => db.rps.where("status").equals("active").count(),
    [],
    0
  ) ?? 0;

export const useMessageCount = (rpId: number | undefined): number =>
  useLiveQuery(
    () => rpId !== undefined ? db.chats.where("rpId").equals(rpId).count() : Promise.resolve(0),
    [rpId],
    0
  ) ?? 0;
