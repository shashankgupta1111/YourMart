import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { spacing, radii } from '@yourmart/ui-tokens';

export function EarningsScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Driver Payout & Earnings</Text>

      {/* Main Stats Card */}
      <View style={styles.heroCard}>
        <Text style={styles.heroLabel}>TODAY'S PAYOUT</Text>
        <Text style={styles.heroAmount}>₹620.00</Text>
        <Text style={styles.heroSub}>12 Completed Trips today &bull; 100% on-time</Text>
      </View>

      {/* Weekly Breakdown */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Earnings Summary</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>This Week's Trips</Text>
          <Text style={styles.rowVal}>48 Trips</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Base Payout (₹35/trip)</Text>
          <Text style={styles.rowVal}>₹1,680.00</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Distance & Peak Surge Bonus</Text>
          <Text style={styles.rowVal}>₹540.00</Text>
        </View>
        <View style={[styles.row, styles.totalRow]}>
          <Text style={styles.totalLabel}>Total Weekly Payout</Text>
          <Text style={styles.totalVal}>₹2,220.00</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  pageTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: spacing.md },
  heroCard: {
    backgroundColor: '#065f46',
    borderRadius: radii.xl,
    padding: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  heroLabel: { fontSize: 11, fontWeight: '800', color: '#a7f3d0', letterSpacing: 1 },
  heroAmount: { fontSize: 36, fontWeight: '900', color: '#ffffff', marginVertical: 6 },
  heroSub: { fontSize: 12, color: '#d1fae5' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#111827', marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  rowLabel: { fontSize: 13, color: '#4b5563' },
  rowVal: { fontSize: 13, fontWeight: '700', color: '#111827' },
  totalRow: { borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 10, marginTop: 4 },
  totalLabel: { fontSize: 14, fontWeight: '800', color: '#111827' },
  totalVal: { fontSize: 16, fontWeight: '900', color: '#059669' },
});
