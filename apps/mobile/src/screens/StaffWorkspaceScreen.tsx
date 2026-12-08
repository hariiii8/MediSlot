import { StyleSheet, Text, View } from 'react-native';

import { MEDISLOT_MOBILE_COLORS } from '../theme/tokens';

export function StaffWorkspaceScreen() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Doctor &amp; Hospital Staff Workspace</Text>
      <Text style={styles.body}>
        Role-gated mobile operations for Doctors, Receptionists, Queue Managers, Billing Staff, and
        Hospital Managers/Admins.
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
    borderColor: MEDISLOT_MOBILE_COLORS.apricotOrange,
  },
  title: { fontSize: 16, fontWeight: '700', color: MEDISLOT_MOBILE_COLORS.warmEspresso },
  body: { marginTop: 6, fontSize: 13, color: MEDISLOT_MOBILE_COLORS.warmEspresso },
});
