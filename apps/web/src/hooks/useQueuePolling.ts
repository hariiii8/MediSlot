import { useEffect } from 'react';

export function useQueuePolling(
  onPoll: () => void | Promise<void>,
  enabled: boolean,
  intervalMs = 4000,
): void {
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => {
      void onPoll();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [onPoll, enabled, intervalMs]);
}
