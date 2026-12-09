import { useEffect, useRef } from 'react';

export function useQueuePolling(
  onPoll: () => void | Promise<void>,
  enabled: boolean,
  intervalMs = 4000,
): void {
  const onPollRef = useRef(onPoll);
  onPollRef.current = onPoll;
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    const runPoll = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        await onPollRef.current();
      } finally {
        inFlightRef.current = false;
      }
    };

    const id = window.setInterval(() => {
      void runPoll();
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runPoll();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, intervalMs]);
}
