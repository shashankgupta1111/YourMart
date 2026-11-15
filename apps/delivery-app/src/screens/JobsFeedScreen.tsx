import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDriverStore } from '../stores/driverStore';
import { spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';
import { TripCardSkeleton } from '../components/Shimmer';

interface JobItem {
  id: string;
  orderNumber: string;
  shopName: string;
  shopAddress: string;
  dropArea: string;
  distanceKm: number;
  payoutRupees: number;
  itemCount: number;
}

const SAMPLE_JOBS: JobItem[] = [
  {
    id: 'del-job-1',
    orderNumber: 'YM-2026-9812',
    shopName: 'Fresh Greens Superstore',
    shopAddress: '12th Main Road, Indiranagar',
    dropArea: 'Green Glen Layout (1.2 km away)',
    distanceKm: 1.2,
    payoutRupees: 45,
    itemCount: 4,
  },
  {
    id: 'del-job-2',
    orderNumber: 'YM-2026-9815',
    shopName: 'Bangalore Dairy Essentials',
    shopAddress: 'Koramangala 4th Block',
    dropArea: 'Ejipura Signal (2.1 km away)',
    distanceKm: 2.1,
    payoutRupees: 55,
    itemCount: 2,
  },
];

export function JobsFeedScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { isOnline, toggleOnline, isVerified } = useDriverStore();
  const [jobs, setJobs] = useState<JobItem[]>(SAMPLE_JOBS);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 1200);
  }, []);

  function handleAcceptJob(job: JobItem) {
    Alert.alert(
      'Claim Delivery Job',
      `Accept order ${job.orderNumber} for ₹${job.payoutRupees} payout?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept Job',
          onPress: () => {
            setJobs((prev) => prev.filter((j) => j.id !== job.id));
            navigation.navigate('ActiveTab', { job });
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#0d9488" colors={['#0d9488']} />
      }
    >
      {/* Online / Offline Availability Switch */}
      <View style={styles.availabilityCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.driverName}>Karthik Raja &bull; Bike</Text>
          <Text style={[styles.statusText, { color: isOnline ? '#059669' : '#dc2626' }]}>
            {isOnline ? '● You are Online & Receiving Jobs' : '● You are Offline'}
          </Text>
        </View>
        <Switch
          value={isOnline}
          onValueChange={toggleOnline}
          trackColor={{ false: '#e5e7eb', true: '#a7f3d0' }}
          thumbColor={isOnline ? '#059669' : '#9ca3af'}
        />
      </View>

      <Text style={styles.sectionTitle}>Available Dispatches ({jobs.length})</Text>

      {refreshing ? (
        <>
          <TripCardSkeleton />
          <TripCardSkeleton />
        </>
      ) : !isOnline ? (
        <View style={styles.offlineNotice}>
          <Text style={styles.offlineTitle}>You are currently offline</Text>
          <Text style={styles.offlineSub}>Switch toggle above to receive nearby customer delivery dispatches.</Text>
        </View>
      ) : jobs.length === 0 ? (
        <View style={styles.offlineNotice}>
          <Text style={styles.offlineTitle}>No orders in dispatch queue</Text>
          <Text style={styles.offlineSub}>New orders will appear automatically when shops pack items.</Text>
        </View>
      ) : (
        jobs.map((job) => (
          <View key={job.id} style={styles.jobCard}>
            <View style={styles.jobHeader}>
              <View>
                <Text style={styles.orderNumber}>{job.orderNumber}</Text>
                <Text style={styles.shopName}>{job.shopName}</Text>
              </View>
              <View style={styles.payoutBadge}>
                <Text style={styles.payoutText}>₹{job.payoutRupees}</Text>
              </View>
            </View>

            <View style={styles.routeBox}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="store" size={13} color="#059669" />
                <Text style={styles.routePoint}>Pickup: {job.shopAddress}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                <Icon name="pin" size={13} color="#f59e0b" />
                <Text style={styles.routePoint}>Drop: {job.dropArea}</Text>
              </View>
            </View>

            <View style={styles.jobFooter}>
              <Text style={styles.itemSummary}>{job.itemCount} Items &bull; {job.distanceKm} km total</Text>
              <TouchableOpacity
                style={styles.acceptBtn}
                onPress={() => handleAcceptJob(job)}
              >
                <Text style={styles.acceptBtnText}>Claim Job →</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  availabilityCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  driverName: { fontSize: 15, fontWeight: '800', color: '#111827' },
  statusText: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#374151', marginVertical: spacing.sm },
  offlineNotice: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    marginTop: 20,
  },
  offlineTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  offlineSub: { fontSize: 12, color: '#6b7280', textAlign: 'center', marginTop: 4 },
  jobCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  jobHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderNumber: { fontSize: 14, fontWeight: '800', color: '#111827' },
  shopName: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  payoutBadge: { backgroundColor: '#ecfdf5', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.md },
  payoutText: { fontSize: 16, fontWeight: '900', color: '#047857' },
  routeBox: {
    backgroundColor: '#f9fafb',
    borderRadius: radii.md,
    padding: 10,
    marginVertical: 10,
  },
  routePoint: { fontSize: 12, color: '#374151', marginBottom: 4 },
  jobFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    paddingTop: 8,
  },
  itemSummary: { fontSize: 11, color: '#6b7280' },
  acceptBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.md,
  },
  acceptBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
});
