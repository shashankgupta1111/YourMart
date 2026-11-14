import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { spacing, radii } from '@yourmart/ui-tokens';

export function SubscriptionScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Subscription & Entitlements</Text>

      {/* Active Plan Card */}
      <View style={styles.activePlanCard}>
        <View style={styles.planHeader}>
          <Text style={styles.planBadge}>ACTIVE PLAN</Text>
          <Text style={styles.priceTag}>₹599 / month</Text>
        </View>
        <Text style={styles.planTitle}>Growth Plan</Text>
        <Text style={styles.expiryNote}>Renews in 18 days (02 Dec 2026)</Text>

        <View style={styles.limitsGrid}>
          <View style={styles.limitItem}>
            <Text style={styles.limitLabel}>MAX SHOPS</Text>
            <Text style={styles.limitVal}>1 / 1 Used</Text>
          </View>
          <View style={styles.limitItem}>
            <Text style={styles.limitLabel}>PRODUCT CAPACITY</Text>
            <Text style={styles.limitVal}>42 / 500 Used</Text>
          </View>
          <View style={styles.limitItem}>
            <Text style={styles.limitLabel}>DELIVERY FLEET</Text>
            <Text style={styles.limitVal}>YourMart Fleet + Self</Text>
          </View>
          <View style={styles.limitItem}>
            <Text style={styles.limitLabel}>STAFF SEATS</Text>
            <Text style={styles.limitVal}>3 Accounts</Text>
          </View>
        </View>
      </View>

      {/* Upgrade Callout */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Need More Stores or Products?</Text>
        <Text style={styles.cardDesc}>
          Upgrade to Business Plan (₹999/month) for up to 5 stores, 2000 products per store, and advanced analytics.
        </Text>
        <TouchableOpacity style={styles.upgradeBtn}>
          <Text style={styles.upgradeBtnText}>Upgrade to Business Plan</Text>
        </TouchableOpacity>
      </View>

      {/* Invoices List */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent Subscription Invoices</Text>
        <View style={styles.invoiceRow}>
          <View>
            <Text style={styles.invNumber}>INV-2026-8812</Text>
            <Text style={styles.invDate}>02 Nov 2026 &bull; Growth Plan (Monthly)</Text>
          </View>
          <Text style={styles.invAmount}>₹599.00</Text>
        </View>
        <View style={styles.invoiceRow}>
          <View>
            <Text style={styles.invNumber}>INV-2026-7241</Text>
            <Text style={styles.invDate}>02 Oct 2026 &bull; Growth Plan (Monthly)</Text>
          </View>
          <Text style={styles.invAmount}>₹599.00</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  pageTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: spacing.md },
  activePlanCard: {
    backgroundColor: '#065f46',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  planHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planBadge: { fontSize: 10, fontWeight: '800', color: '#34d399', letterSpacing: 0.5 },
  priceTag: { fontSize: 13, fontWeight: '700', color: '#a7f3d0' },
  planTitle: { fontSize: 24, fontWeight: '900', color: '#ffffff', marginTop: 4 },
  expiryNote: { fontSize: 12, color: '#d1fae5', marginTop: 2, marginBottom: 14 },
  limitsGrid: {
    backgroundColor: '#047857',
    borderRadius: radii.lg,
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  limitItem: { width: '47%' },
  limitLabel: { fontSize: 9, fontWeight: '700', color: '#a7f3d0' },
  limitVal: { fontSize: 13, fontWeight: '800', color: '#ffffff', marginTop: 2 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  cardDesc: { fontSize: 12, color: '#6b7280', marginTop: 4, lineHeight: 18 },
  upgradeBtn: {
    backgroundColor: '#059669',
    paddingVertical: 10,
    borderRadius: radii.md,
    alignItems: 'center',
    marginTop: 12,
  },
  upgradeBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  invoiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  invNumber: { fontSize: 13, fontWeight: '700', color: '#111827' },
  invDate: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  invAmount: { fontSize: 13, fontWeight: '800', color: '#059669' },
});
