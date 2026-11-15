import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVendorStore } from '../stores/vendorStore';
import { spacing, radii } from '@yourmart/ui-tokens';

export function DashboardScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { businessName, activeShop, toggleShopOpen, subscriptionTier } = useVendorStore();

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
    >
      {/* Top Shop Status Card */}
      <View style={styles.shopStatusCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.shopName}>{activeShop.name}</Text>
          <Text style={styles.vendorName}>{businessName}</Text>
          <View style={styles.tierPill}>
            <Text style={styles.tierText}>{subscriptionTier} PLAN ACTIVE</Text>
          </View>
        </View>

        <View style={styles.switchCol}>
          <Text style={[styles.switchLabel, { color: activeShop.isOpen ? '#059669' : '#dc2626' }]}>
            {activeShop.isOpen ? 'OPEN' : 'CLOSED'}
          </Text>
          <Switch
            value={activeShop.isOpen}
            onValueChange={toggleShopOpen}
            trackColor={{ false: '#e5e7eb', true: '#a7f3d0' }}
            thumbColor={activeShop.isOpen ? '#059669' : '#9ca3af'}
          />
        </View>
      </View>

      {/* Today's Metrics */}
      <Text style={styles.sectionTitle}>Today's Snapshot</Text>
      <View style={styles.metricsGrid}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>TODAY'S ORDERS</Text>
          <Text style={styles.metricVal}>24</Text>
          <Text style={styles.metricSub}>3 awaiting acceptance</Text>
        </View>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>TODAY'S SALES</Text>
          <Text style={styles.metricVal}>₹8,450</Text>
          <Text style={styles.metricSub}>+18% vs yesterday</Text>
        </View>
      </View>

      {/* Fast Action Buttons */}
      <Text style={styles.sectionTitle}>Store Operations</Text>
      <TouchableOpacity
        style={[styles.actionBtn, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}
        onPress={() => navigation.navigate('OrdersTab')}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.actionBtnTitle, { color: '#065f46' }]}>⚡ Incoming Live Orders (3)</Text>
          <Text style={[styles.actionBtnSub, { color: '#047857' }]}>Accept, prepare & dispatch orders</Text>
        </View>
        <Text style={styles.arrowIcon}>→</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => navigation.navigate('CatalogueTab')}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.actionBtnTitle}>📦 Manage Catalogue & Stock</Text>
          <Text style={styles.actionBtnSub}>Update shelf quantities, prices & out-of-stock items</Text>
        </View>
        <Text style={styles.arrowIcon}>→</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => navigation.navigate('SubscriptionTab')}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.actionBtnTitle}>💎 Subscription & Billing</Text>
          <Text style={styles.actionBtnSub}>Check quota limits, renew plan, download invoices</Text>
        </View>
        <Text style={styles.arrowIcon}>→</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  shopStatusCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  shopName: { fontSize: 16, fontWeight: '800', color: '#111827' },
  vendorName: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  tierPill: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  tierText: { fontSize: 10, fontWeight: '800', color: '#047857' },
  switchCol: { alignItems: 'center' },
  switchLabel: { fontSize: 11, fontWeight: '800', marginBottom: 4 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#374151', marginVertical: spacing.sm },
  metricsGrid: { flexDirection: 'row', gap: 12, marginBottom: spacing.md },
  metricCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  metricLabel: { fontSize: 10, fontWeight: '800', color: '#6b7280', letterSpacing: 0.5 },
  metricVal: { fontSize: 22, fontWeight: '900', color: '#111827', marginVertical: 4 },
  metricSub: { fontSize: 11, color: '#059669', fontWeight: '600' },
  actionBtn: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  actionBtnTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  actionBtnSub: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  arrowIcon: { fontSize: 18, color: '#9ca3af', marginLeft: 10 },
});
