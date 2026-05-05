import { useState, useEffect, useCallback, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, loadOlderMessages, countOlderMessages } from "../db";
import type { ChatMsg } from "../db";

export const useMessages = (rpId: number | undefined) => {
  const [olderMessages, setOlderMessages] = useState<ChatMsg[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const initialized = useRef(false);

  const liveMessages: ChatMsg[] = useLiveQuery(
    () => rpId !== undefined
      ? db.chats
          .where("[rpId+seqNum]")
          .between([rpId, 0], [rpId, Infinity])
          .reverse()
          .limit(50)
          .toArray()
          .then((rows) => rows.reverse())
      : Promise.resolve([] as ChatMsg[]),
    [rpId],
    [] as ChatMsg[]
  ) ?? [];

  useEffect(() => {
    if (rpId === undefined) return;
    setOlderMessages([]);
    setHasMore(false);
    initialized.current = false;
  }, [rpId]);

  useEffect(() => {
    if (!liveMessages.length || initialized.current) return;
    initialized.current = true;
    const earliest = liveMessages[0]?.seqNum ?? 0;
    if (earliest <= 0) { setHasMore(false); return; }
    countOlderMessages(rpId!, earliest).then((n) => setHasMore(n > 0));
  }, [liveMessages, rpId]);

  const loadEarlier = useCallback(async () => {
    if (!rpId || !hasMore || loadingMore) return;
    const allShown = [...olderMessages, ...liveMessages];
    const earliest = allShown[0]?.seqNum ?? 0;
    if (earliest <= 0) { setHasMore(false); return; }
    setLoadingMore(true);
    try {
      const page = await loadOlderMessages(rpId, earliest, 50);
      if (!page.length) { setHasMore(false); return; }
      setOlderMessages((prev) => [...page, ...prev]);
      const newEarliest = page[0]?.seqNum ?? 0;
      const count = newEarliest > 0 ? await countOlderMessages(rpId, newEarliest) : 0;
      setHasMore(count > 0);
    } finally {
      setLoadingMore(false);
    }
  }, [rpId, hasMore, loadingMore, olderMessages, liveMessages]);

  const allMessages: ChatMsg[] = [...olderMessages, ...liveMessages];

  return { allMessages, liveMessages, olderMessages, loadEarlier, hasMore, loadingMore };
};
