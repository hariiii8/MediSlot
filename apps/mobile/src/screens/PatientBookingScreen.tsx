import { StyleSheet, Text, View } from 'react-native';

import { MEDISLOT_MOBILE_COLORS } from '../theme/tokens';

export function PatientBookingScreen() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Book Appointment Token</Text>
      <Text style={styles.body}>
        Select an approved hospital, branch, department, doctor, and available slot. MediSlot
        collects only the token booking fee, if applicable.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 16,
    backgroundColor: MEDISLOT_MOBILE_COLORS.paleButter,
    borderWidth: 1,
    borderColor: MEDISLOT_MOBILE_COLORS.butterYellow,
  },
  title: { fontSize: 16, fontWeight: '700', color: MEDISLOT_MOBILE_COLORS.warmEspresso },
  body: { marginTop: 6, fontSize: 13, color: MEDISLOT_MOBILE_COLORS.warmEspresso },
});
