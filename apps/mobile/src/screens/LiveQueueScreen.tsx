import { StyleSheet, Text, View } from 'react-native';

import { MEDISLOT_MOBILE_COLORS } from '../theme/tokens';

export function LiveQueueScreen() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Live Queue &amp; QR Pass</Text>
      <Text style={styles.body}>
        Track your token number, currently serving token, and estimated wait time via authorized
        PostgreSQL-backed queue polling.
      </Text>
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
  body: { marginTop: 6, fontSize: 13, color: MEDISLOT_MOBILE_COLORS.warmEspresso },
});
