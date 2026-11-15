import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';

export function DashboardScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [isOpen, setIsOpen] = useState(true);

  return (
    <ScrollView style={[styles.container, { paddingTop: insets.top }]}>
      {/* Live Store Status Switch */}
      <View style={styles.shopStatusCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.shopStatusTitle}>Live Store Status</Text>
          <Text style={[styles.shopStatusSub, { color: isOpen ? '#059669' : '#dc2626' }]}>
            {isOpen ? '● Online & Accepting Orders' : '○ Offline (Store Closed)'}
          </Text>
        </View>
        <Switch
          value={isOpen}
          onValueChange={setIsOpen}
          trackColor={{ false: '#d1d5db', true: '#a7f3d0' }}
          thumbColor={isOpen ? '#059669' : '#9ca3af'}
        />
      </View>

      {/* Metrics Row */}
      <Text style={styles.sectionTitle}>Today's Performance</Text>
      <View style={styles.metricsGrid}>
        <View style={styles.metricCard}>
          <Text style={styles.metricVal}>₹12,450</Text>
          <Text style={styles.metricLabel}>Net Sales</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricVal}>28</Text>
          <Text style={styles.metricLabel}>Orders Fulfilled</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricVal}>4.8 / 5.0</Text>
          <Text style={styles.metricLabel}>Customer Rating</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricVal}>14 mins</Text>
          <Text style={styles.metricLabel}>Avg Prep Time</Text>
        </View>
      </View>

      {/* Fast Action Buttons */}
      <Text style={styles.sectionTitle}>Store Operations</Text>
      <TouchableOpacity
        style={[styles.actionBtn, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}
        onPress={() => navigation.navigate('OrdersTab')}
      >
        <View style={styles.actionBtnContent}>
          <View style={styles.actionHeaderRow}>
            <Icon name="zap" size={16} color="#059669" />
            <Text style={[styles.actionBtnTitle, { color: '#065f46' }]}>Incoming Live Orders (3)</Text>
          </View>
          <Text style={[styles.actionBtnSub, { color: '#047857' }]}>Accept, prepare & dispatch orders</Text>
        </View>
        <Text style={styles.arrowIcon}>→</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => navigation.navigate('CatalogueTab')}
      >
        <View style={styles.actionBtnContent}>
          <View style={styles.actionHeaderRow}>
            <Icon name="package" size={16} color="#374151" />
            <Text style={styles.actionBtnTitle}>Manage Catalogue & Stock</Text>
          </View>
          <Text style={styles.actionBtnSub}>Update shelf quantities, prices & out-of-stock items</Text>
        </View>
        <Text style={styles.arrowIcon}>→</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => navigation.navigate('SubscriptionTab')}
      >
        <View style={styles.actionBtnContent}>
          <View style={styles.actionHeaderRow}>
            <Icon name="card" size={16} color="#374151" />
            <Text style={styles.actionBtnTitle}>Subscription & Billing</Text>
          </View>
          <Text style={styles.actionBtnSub}>Check quota limits, renew plan, download invoices</Text>
        </View>
        <Text style={styles.arrowIcon}>→</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  shopStatusCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  shopStatusTitle: { fontSize: 16, fontWeight: 'bold', color: '#111827' },
  shopStatusSub: { fontSize: 13, marginTop: 2, fontWeight: '500' },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
    marginHorizontal: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  metricCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    width: '47%',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  metricVal: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  metricLabel: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  actionBtn: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  actionBtnContent: { flex: 1 },
  actionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionBtnTitle: { fontSize: 15, fontWeight: '600', color: '#111827' },
  actionBtnSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  arrowIcon: { fontSize: 18, color: '#9ca3af', fontWeight: 'bold' },
});
