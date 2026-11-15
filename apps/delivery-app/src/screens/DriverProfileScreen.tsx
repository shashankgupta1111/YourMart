import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native';
import { spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';

export function DriverProfileScreen() {
  const [backgroundTracking, setBackgroundTracking] = useState(true);
  const [batteryOptimizationDisabled, setBatteryOptimizationDisabled] = useState(true);

  function handleHelpline() {
    Alert.alert('Rider Support', 'Calling 24x7 Delivery Partner Helpline: 1800-YOURMART');
  }

  return (
    <ScrollView style={styles.container}>
      {/* Driver Identity Card */}
      <View style={styles.card}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Icon name="bike" size={26} color="#059669" />
          </View>
          <View style={{ marginLeft: spacing.sm, flex: 1 }}>
            <Text style={styles.name}>Ramesh Kumar</Text>
            <Text style={styles.subtext}>Partner ID: YM-DRV-8491</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <Icon name="shield" size={13} color="#059669" />
              <Text style={styles.verifiedBadge}>Verified Partner (DL & Aadhaar Approved)</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Payout & Vehicle Info */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Payout Account & Vehicle</Text>
        
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Vehicle</Text>
          <Text style={styles.infoValue}>Honda Activa 6G (KA 03 HM 2910)</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Bank Account</Text>
          <Text style={styles.infoValue}>HDFC Bank (A/C **4819)</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Payout Cycle</Text>
          <Text style={styles.infoValue}>Weekly (Every Tuesday)</Text>
        </View>
      </View>

      {/* Android Background GPS & Battery Optimization */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Android Background Tracking</Text>
        
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: spacing.sm }}>
            <Text style={styles.switchTitle}>Foreground Location Service</Text>
            <Text style={styles.switchDesc}>Maintains GPS ping when screen is locked or while using Google Maps</Text>
          </View>
          <Switch value={backgroundTracking} onValueChange={setBackgroundTracking} />
        </View>

        <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1, paddingRight: spacing.sm }}>
            <Text style={styles.switchTitle}>Battery Optimization Exemption</Text>
            <Text style={styles.switchDesc}>Prevents MIUI / ColorOS / OneUI from killing the driver app during trips</Text>
          </View>
          <Switch value={batteryOptimizationDisabled} onValueChange={setBatteryOptimizationDisabled} />
        </View>
      </View>

      {/* SOS / Support Button */}
      <TouchableOpacity style={styles.supportBtn} onPress={handleHelpline}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Icon name="phone" size={16} color="#ffffff" />
          <Text style={styles.supportBtnText}>Call 24x7 Partner Helpline / SOS</Text>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
    padding: spacing.md,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  subtext: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  verifiedBadge: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  infoLabel: {
    fontSize: 13,
    color: '#6b7280',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  switchDesc: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  supportBtn: {
    backgroundColor: '#ef4444',
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 40,
  },
  supportBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
