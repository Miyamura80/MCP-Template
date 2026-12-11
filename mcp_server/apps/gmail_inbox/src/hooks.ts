import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { extractStructuredContent } from "../../_shared/toolResult";
import { createMediaQueryStore, noMatch } from "../../_shared/mediaQuery";
import type { McpAppLike, Thread } from "./types";

export function useIsNarrow(breakpoint = 640): boolean {
  const { subscribe, getSnapshot } = useMemo(
    () => createMediaQueryStore(`(max-width: ${breakpoint}px)`),
    [breakpoint],
  );
  return useSyncExternalStore(subscribe, getSnapshot, noMatch);
}

export function useConversation(mcpApp: McpAppLike, threadId: string | undefined, thread: Thread | null) {
  const [threadResult, setThreadResult] = useState<{ id: string; thread: Thread | null } | null>(null);
  const suppliedThread = !threadId || thread?.thread_id === threadId ? thread : null;
  const needsThread = Boolean(threadId && !suppliedThread);
  const matchingResult = threadResult?.id === threadId ? threadResult : null;
  const loadingThread = needsThread && !matchingResult;
  const effectiveThread = suppliedThread ?? matchingResult?.thread;
  const loadConversation = useCallback((node: HTMLHeadingElement | null) => {
    if (!node || !threadId || !needsThread) return;
    let cancelled = false;
    void (async () => {
      let loaded: Thread | null = null;
      try {
        const result = await mcpApp.callServerTool({
          name: "gmail_composer_get_thread",
          arguments: { thread_id: threadId },
        });
        const data = extractStructuredContent<Thread>(result);
        if (data && Array.isArray(data.messages)) loaded = data;
      } catch { /* thread context is optional */ }
      if (!cancelled) setThreadResult({ id: threadId, thread: loaded });
    })();
    return () => { cancelled = true; };
  }, [mcpApp, needsThread, threadId]);
  return { effectiveThread, loadingThread, loadConversation };
}
