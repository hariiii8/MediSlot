import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { MEDISLOT_MOBILE_COLORS } from '../theme/tokens';

export interface MobileQueueEntry {
  id: string;
  appointmentId: string;
  bookingReference: string;
  tokenNumber: number;
  status: string;
  queuePosition: number;
}

export interface LiveQueueScreenProps {
  readonly fetchQueue?: () => Promise<MobileQueueEntry[]>;
  readonly intervalMs?: number;
}

export function LiveQueueScreen({ fetchQueue, intervalMs = 4000 }: LiveQueueScreenProps) {
  const [entries, setEntries] = useState<MobileQueueEntry[]>([]);
  const [loading, setLoading] = useState(Boolean(fetchQueue));
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!fetchQueue) return;
    let active = true;

    const load = async () => {
      if (!active || inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const data = await fetchQueue();
        if (active) {
          setEntries(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to refresh queue');
        }
      } finally {
        inFlightRef.current = false;
        if (active) setLoading(false);
      }
    };

    void load();
    let timer: ReturnType<typeof setInterval> | null = setInterval(() => {
      void load();
    }, intervalMs);

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void load();
        if (!timer) {
          timer = setInterval(() => {
            void load();
          }, intervalMs);
        }
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });

    return () => {
      active = false;
      if (timer) clearInterval(timer);
      sub.remove();
    };
  }, [fetchQueue, intervalMs]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Live Queue &amp; QR Pass</Text>
      {loading ? (
        <Text style={styles.body}>Loading live queue status...</Text>
      ) : error ? (
        <Text style={styles.body}>{error}</Text>
      ) : entries.length === 0 ? (
        <Text style={styles.body}>
          No active queue entries. Check in at the hospital reception with your QR pass to join the
          live queue.
        </Text>
      ) : (
        entries.map((entry) => (
          <View key={entry.id} style={styles.entry}>
            <Text style={styles.token}>
              Token #{entry.tokenNumber} · {entry.status}
            </Text>
            <Text style={styles.body}>
              Ref: {entry.bookingReference} · Position: {entry.queuePosition}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 16,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: MEDISLOT_MOBILE_COLORS.softPeach,
  },
  title: { fontSize: 16, fontWeight: '700', color: MEDISLOT_MOBILE_COLORS.warmEspresso },
  entry: { marginTop: 10 },
  token: { fontSize: 14, fontWeight: '700', color: MEDISLOT_MOBILE_COLORS.warmEspresso },
  body: { marginTop: 6, fontSize: 13, color: MEDISLOT_MOBILE_COLORS.warmEspresso },
});
