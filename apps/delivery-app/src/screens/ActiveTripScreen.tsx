import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';

export function ActiveTripScreen({ route, navigation }: any) {
  const [stage, setStage] = useState<'PICKUP' | 'OUT_FOR_DELIVERY' | 'COMPLETED'>('PICKUP');
  const [otpInput, setOtpInput] = useState('');

  const job = route.params?.job || {
    orderNumber: 'YM-2026-9812',
    shopName: 'Fresh Greens Superstore',
    shopAddress: '12th Main Road, Indiranagar',
    customerName: 'Priya Sharma',
    customerPhone: '+91 98765 43210',
    dropAddress: 'Flat 302, Green Glen Layout, Indiranagar',
    payoutRupees: 45,
    paymentMethod: 'ONLINE_RAZORPAY',
  };

  function handleConfirmPickup() {
    setStage('OUT_FOR_DELIVERY');
    Alert.alert('Pickup Confirmed', 'Order marked OUT_FOR_DELIVERY. Navigate to customer drop-off location.');
  }

  function handleVerifyOtp() {
    if (otpInput.trim() !== '482910') {
      Alert.alert('Invalid OTP', 'The 6-digit delivery PIN is incorrect. Please verify with the customer.');
      return;
    }

    setStage('COMPLETED');
    Alert.alert(
      'Delivery Completed!',
      `Trip completed successfully! ₹${job.payoutRupees} added to your earnings.`,
      [{ text: 'Great!', onPress: () => navigation.navigate('JobsTab') }],
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Status */}
      <View style={styles.statusBar}>
        <Text style={styles.statusLabel}>ACTIVE TRIP &bull; {job.orderNumber}</Text>
        <Text style={styles.stageTitle}>
          {stage === 'PICKUP'
            ? 'Step 1: Pick up from Shop'
            : stage === 'OUT_FOR_DELIVERY'
            ? 'Step 2: Deliver to Customer'
            : 'Delivery Verified & Completed'}
        </Text>
      </View>

      {/* Pickup Card */}
      <View style={[styles.card, stage === 'PICKUP' && styles.cardHighlight]}>
        <View style={styles.cardHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="store" size={15} color="#059669" />
            <Text style={styles.cardSection}>SHOP PICKUP LOCATION</Text>
          </View>
          {stage === 'OUT_FOR_DELIVERY' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="check" size={12} color="#059669" />
              <Text style={styles.doneBadge}>PICKED UP</Text>
            </View>
          )}
        </View>
        <Text style={styles.locName}>{job.shopName}</Text>
        <Text style={styles.locAddress}>{job.shopAddress}</Text>

        {stage === 'PICKUP' && (
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={handleConfirmPickup}
          >
            <Text style={styles.actionBtnText}>Confirm Order Collected</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Customer Drop-off Card */}
      <View style={[styles.card, stage === 'OUT_FOR_DELIVERY' && styles.cardHighlight]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <Icon name="pin" size={15} color="#f59e0b" />
          <Text style={styles.cardSection}>CUSTOMER DROP-OFF LOCATION</Text>
        </View>
        <Text style={styles.locName}>{job.customerName}</Text>
        <Text style={styles.locAddress}>{job.dropAddress}</Text>
        <Text style={styles.locPhone}>Phone: {job.customerPhone}</Text>

        {stage === 'OUT_FOR_DELIVERY' && (
          <View style={styles.otpSection}>
            <Text style={styles.otpHeader}>Ask Customer for 6-Digit Delivery OTP</Text>
            <TextInput
              style={styles.otpField}
              placeholder="Enter 6-digit PIN"
              placeholderTextColor="#9ca3af"
              keyboardType="number-pad"
              maxLength={6}
              value={otpInput}
              onChangeText={setOtpInput}
            />
            <TouchableOpacity
              style={styles.verifyBtn}
              onPress={handleVerifyOtp}
            >
              <Text style={styles.verifyBtnText}>Verify OTP & Complete Delivery</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  statusBar: {
    backgroundColor: '#065f46',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  statusLabel: { fontSize: 10, fontWeight: '800', color: '#a7f3d0', letterSpacing: 0.5 },
  stageTitle: { fontSize: 16, fontWeight: '900', color: '#ffffff', marginTop: 4 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  cardHighlight: { borderColor: '#059669', borderWidth: 2 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardSection: { fontSize: 10, fontWeight: '800', color: '#6b7280', letterSpacing: 0.5 },
  doneBadge: { fontSize: 10, fontWeight: '800', color: '#059669' },
  locName: { fontSize: 15, fontWeight: '800', color: '#111827', marginTop: 4 },
  locAddress: { fontSize: 12, color: '#4b5563', marginTop: 2, lineHeight: 18 },
  locPhone: { fontSize: 12, color: '#059669', fontWeight: '700', marginTop: 6 },
  actionBtn: {
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: radii.lg,
    alignItems: 'center',
    marginTop: 12,
  },
  actionBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  otpSection: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  otpHeader: { fontSize: 12, fontWeight: '800', color: '#111827', textAlign: 'center', marginBottom: 8 },
  otpField: {
    backgroundColor: '#f9fafb',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#d1d5db',
    padding: 12,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 4,
    color: '#111827',
    marginBottom: 10,
  },
  verifyBtn: {
    backgroundColor: '#10b981',
    paddingVertical: 12,
    borderRadius: radii.lg,
    alignItems: 'center',
  },
  verifyBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
});
