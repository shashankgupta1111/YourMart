import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native';
import { spacing, radii } from '@yourmart/ui-tokens';

export function ShopSettingsScreen() {
  const [shopName, setShopName] = useState('Green Valley Fresh Supermarket');
  const [deliveryRadius, setDeliveryRadius] = useState('8');
  const [minOrder, setMinOrder] = useState('150');
  const [autoAcceptOrders, setAutoAcceptOrders] = useState(true);
  const [bluetoothPrinter, setBluetoothPrinter] = useState(true);

  function handleSave() {
    Alert.alert('Settings Updated', 'Store configuration and operating parameters have been updated.');
  }

  return (
    <ScrollView style={styles.container}>
      {/* Verification Badge */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Merchant Verification Status</Text>
        <View style={styles.badgeRow}>
          <Text style={styles.badgeText}>Verified Merchant (GSTIN & FSSAI Approved)</Text>
        </View>
        <Text style={styles.helperText}>GSTIN: 29AAAAA0000A1Z5 | FSSAI: 11223344556677</Text>
      </View>

      {/* Store Parameters */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Store Operating Parameters</Text>
        
        <Text style={styles.label}>Shop Name</Text>
        <TextInput
          style={styles.input}
          value={shopName}
          onChangeText={setShopName}
          placeholder="Shop Name"
        />

        <Text style={styles.label}>Delivery Radius (Kilometers)</Text>
        <TextInput
          style={styles.input}
          value={deliveryRadius}
          onChangeText={setDeliveryRadius}
          keyboardType="numeric"
          placeholder="e.g. 5"
        />

        <Text style={styles.label}>Minimum Order Value (₹)</Text>
        <TextInput
          style={styles.input}
          value={minOrder}
          onChangeText={setMinOrder}
          keyboardType="numeric"
          placeholder="e.g. 100"
        />
      </View>

      {/* Android Hardware & Automation */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Hardware & Order Automation</Text>
        
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>Auto-Accept Regular Orders</Text>
            <Text style={styles.switchDesc}>Automatically accept incoming orders during store open hours</Text>
          </View>
          <Switch value={autoAcceptOrders} onValueChange={setAutoAcceptOrders} />
        </View>

        <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>Bluetooth Thermal Printer (ESC/POS)</Text>
            <Text style={styles.switchDesc}>Automatically print 58mm kitchen KOT / billing slip on accept</Text>
          </View>
          <Switch value={bluetoothPrinter} onValueChange={setBluetoothPrinter} />
        </View>
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
        <Text style={styles.saveBtnText}>Save Store Settings</Text>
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: spacing.sm,
  },
  badgeRow: {
    backgroundColor: '#ecfdf5',
    padding: spacing.sm,
    borderRadius: radii.sm,
    marginBottom: 4,
  },
  badgeText: {
    color: '#059669',
    fontWeight: '600',
    fontSize: 13,
  },
  helperText: {
    fontSize: 12,
    color: '#6b7280',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginTop: spacing.sm,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    fontSize: 14,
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
  saveBtn: {
    backgroundColor: '#059669',
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 40,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
