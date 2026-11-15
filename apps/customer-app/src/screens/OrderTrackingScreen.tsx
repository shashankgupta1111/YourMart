import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';

const STEPS = [
  { key: 'PLACED', title: 'Order Placed', desc: 'Sent to shop owner', done: true },
  { key: 'ACCEPTED', title: 'Shop Accepted', desc: 'Shop confirmed order', done: true },
  { key: 'PREPARING', title: 'Packing Items', desc: 'Preparing fresh items', done: true },
  { key: 'OUT_FOR_DELIVERY', title: 'Out for Delivery', desc: 'Courier on the way', done: true },
  { key: 'DELIVERED', title: 'Delivered', desc: 'Verified with doorstep OTP', done: false },
];

export function OrderTrackingScreen({ route, navigation }: any) {
  const orderNumber = route.params?.orderNumber || 'YM-981245';
  const totalAmount = route.params?.totalAmount || 450;
  const paymentMethod = route.params?.paymentMethod || 'ONLINE_RAZORPAY';
  const otp = route.params?.otp || '482910';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Banner */}
      <View style={styles.topCard}>
        <View style={styles.orderBadgeRow}>
          <Text style={styles.orderNumber}>{orderNumber}</Text>
          <Text style={styles.liveBadge}>● LIVE TRACKING</Text>
        </View>
        <Text style={styles.etaText}>Arriving in 15-20 minutes</Text>
        <Text style={styles.etaSub}>Courier assigned: Karthik Raja (TVS Jupiter)</Text>
      </View>

      {/* Doorstep Delivery OTP Card */}
      <View style={styles.otpCard}>
        <Text style={styles.otpLabel}>DELIVERY CONFIRMATION PIN</Text>
        <Text style={styles.otpCode}>{otp}</Text>
        <Text style={styles.otpInstructions}>
          Share this 6-digit OTP code with your delivery driver at your doorstep to verify order receipt.
        </Text>
      </View>

      {/* Progress Stepper */}
      <View style={styles.stepperCard}>
        <Text style={styles.stepperTitle}>Order Progress</Text>
        {STEPS.map((step, idx) => (
          <View key={step.key} style={styles.stepRow}>
            <View style={styles.indicatorCol}>
              <View
                style={[
                  styles.dot,
                  step.done ? styles.dotDone : styles.dotPending,
                ]}
              >
                {step.done && <Icon name="check" size={10} color="#ffffff" strokeWidth={2} />}
              </View>
              {idx < STEPS.length - 1 && (
                <View
                  style={[
                    styles.line,
                    step.done ? styles.lineDone : styles.linePending,
                  ]}
                />
              )}
            </View>

            <View style={styles.stepInfo}>
              <Text style={[styles.stepTitle, !step.done && { color: '#9ca3af' }]}>
                {step.title}
              </Text>
              <Text style={styles.stepDesc}>{step.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Order Total & Home Link */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Payment Status</Text>
          <Text style={styles.summaryVal}>
            {paymentMethod === 'ONLINE_RAZORPAY' ? 'Paid Online via Razorpay' : 'Pay Cash at Doorstep'}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Paid</Text>
          <Text style={styles.summaryTotal}>₹{Number(totalAmount).toFixed(2)}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.homeBtn}
        onPress={() => navigation.navigate('Home')}
      >
        <Text style={styles.homeBtnText}>Return to Home</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md, paddingBottom: 40 },
  topCard: {
    backgroundColor: '#065f46',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  orderBadgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNumber: { fontSize: 13, fontWeight: '700', color: '#a7f3d0' },
  liveBadge: { fontSize: 11, fontWeight: '800', color: '#34d399' },
  etaText: { fontSize: 20, fontWeight: '900', color: '#ffffff', marginTop: 8 },
  etaSub: { fontSize: 12, color: '#d1fae5', marginTop: 4 },
  otpCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 2,
    borderColor: '#10b981',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  otpLabel: { fontSize: 11, fontWeight: '800', color: '#047857', letterSpacing: 1 },
  otpCode: { fontSize: 36, fontWeight: '900', color: '#111827', letterSpacing: 8, marginVertical: 8 },
  otpInstructions: { fontSize: 12, color: '#4b5563', textAlign: 'center', lineHeight: 18 },
  stepperCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  stepperTitle: { fontSize: 14, fontWeight: '800', color: '#111827', marginBottom: spacing.md },
  stepRow: { flexDirection: 'row', minHeight: 48 },
  indicatorCol: { alignItems: 'center', width: 24, marginRight: 12 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotDone: { backgroundColor: '#059669' },
  dotPending: { backgroundColor: '#e5e7eb' },
  checkMark: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },
  line: { width: 2, flex: 1, marginVertical: 2 },
  lineDone: { backgroundColor: '#059669' },
  linePending: { backgroundColor: '#e5e7eb' },
  stepInfo: { flex: 1, paddingBottom: 16 },
  stepTitle: { fontSize: 13, fontWeight: '700', color: '#111827' },
  stepDesc: { fontSize: 11, color: '#6b7280', marginTop: 1 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  summaryLabel: { fontSize: 12, color: '#6b7280' },
  summaryVal: { fontSize: 12, fontWeight: '600', color: '#111827' },
  summaryTotal: { fontSize: 15, fontWeight: '900', color: '#059669' },
  homeBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingVertical: 12,
    borderRadius: radii.xl,
    alignItems: 'center',
  },
  homeBtnText: { color: '#374151', fontWeight: '700', fontSize: 13 },
});
