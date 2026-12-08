import { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { MEDISLOT_MOBILE_COLORS } from './src/theme/tokens';

type MobileTab = 'home' | 'discover' | 'queue' | 'staff';

export default function App() {
  const [activeTab, setActiveTab] = useState<MobileTab>('home');

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>MEDISLOT MOBILE</Text>
          <Text style={styles.title}>Appointment Token &amp; Queue</Text>
          <Text style={styles.subtitle}>
            Token Booking Fee (MediSlot) &amp; Consultation Fee (Payable at Hospital) are strictly
            separated.
          </Text>
        </View>

        <View style={styles.glassCard}>
          <Text style={styles.cardTitle}>
            {activeTab === 'home' && 'Patient Dashboard'}
            {activeTab === 'discover' && 'Discover Approved Hospitals'}
            {activeTab === 'queue' && 'Live Queue & QR Pass'}
            {activeTab === 'staff' && 'Doctor & Staff Workspace'}
          </Text>
          <Text style={styles.cardBody}>
            Connected to /api/v1 with Firebase Auth, Razorpay Token Checkout, and Socket.IO
            real-time queue updates.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.floatingNav}>
        {(['home', 'discover', 'queue', 'staff'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => setActiveTab(tab)}
            style={[styles.navPill, activeTab === tab && styles.navPillActive]}
          >
            <Text style={[styles.navText, activeTab === tab && styles.navTextActive]}>
              {tab.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: MEDISLOT_MOBILE_COLORS.warmIvory },
  scroll: { padding: 20, paddingBottom: 100, gap: 16 },
  heroCard: {
    borderRadius: 24,
    padding: 20,
    backgroundColor: MEDISLOT_MOBILE_COLORS.paleButter,
    borderWidth: 1,
    borderColor: MEDISLOT_MOBILE_COLORS.butterYellow,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: MEDISLOT_MOBILE_COLORS.warmEspresso,
    letterSpacing: 1,
  },
  title: {
    marginTop: 4,
    fontSize: 22,
    fontWeight: '800',
    color: MEDISLOT_MOBILE_COLORS.warmEspresso,
  },
  subtitle: { marginTop: 6, fontSize: 13, color: MEDISLOT_MOBILE_COLORS.warmEspresso },
  glassCard: {
    borderRadius: 24,
    padding: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: MEDISLOT_MOBILE_COLORS.softPeach,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: MEDISLOT_MOBILE_COLORS.warmEspresso,
  },
  cardBody: { marginTop: 6, fontSize: 13, color: MEDISLOT_MOBILE_COLORS.warmEspresso },
  floatingNav: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 8,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 246, 217, 0.92)',
    borderWidth: 1,
    borderColor: MEDISLOT_MOBILE_COLORS.butterYellow,
  },
  navPill: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20 },
  navPillActive: { backgroundColor: MEDISLOT_MOBILE_COLORS.warmEspresso },
  navText: { fontSize: 11, fontWeight: '700', color: MEDISLOT_MOBILE_COLORS.warmEspresso },
  navTextActive: { color: MEDISLOT_MOBILE_COLORS.paleButter },
});
