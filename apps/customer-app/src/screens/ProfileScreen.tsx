import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useAuthStore } from '../stores/authStore';
import { spacing, radii } from '@yourmart/ui-tokens';

export function ProfileScreen() {
  const { user, logout } = useAuthStore();
  const [lang, setLang] = useState<'EN' | 'HI'>('EN');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Header */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user?.name?.slice(0, 2).toUpperCase() || 'PS'}</Text>
        </View>
        <Text style={styles.userName}>{user?.name || 'Priya Sharma'}</Text>
        <Text style={styles.userPhone}>{user?.phone || '+91 98765 43210'}</Text>
        <Text style={styles.userEmail}>{user?.email || 'priya@gmail.com'}</Text>
      </View>

      {/* Language Switcher */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Language / भाषा</Text>
        <View style={styles.langRow}>
          <TouchableOpacity
            style={[styles.langBtn, lang === 'EN' && styles.langBtnActive]}
            onPress={() => setLang('EN')}
          >
            <Text style={[styles.langText, lang === 'EN' && styles.langTextActive]}>
              English
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.langBtn, lang === 'HI' && styles.langBtnActive]}
            onPress={() => setLang('HI')}
          >
            <Text style={[styles.langText, lang === 'HI' && styles.langTextActive]}>
              हिन्दी
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Saved Addresses */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Saved Addresses</Text>
        <View style={styles.addressBox}>
          <Text style={styles.addressLabel}>Home (Default)</Text>
          <Text style={styles.addressSub}>Flat 302, Green Glen Layout, Indiranagar, Bangalore</Text>
        </View>
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutBtnText}>Log Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  profileCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  avatarText: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  userName: { fontSize: 17, fontWeight: '800', color: '#111827' },
  userPhone: { fontSize: 13, color: '#4b5563', marginTop: 2 },
  userEmail: { fontSize: 12, color: '#9ca3af', marginTop: 1 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 10 },
  langRow: { flexDirection: 'row', gap: 10 },
  langBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
  },
  langBtnActive: { borderColor: '#059669', backgroundColor: '#ecfdf5' },
  langText: { fontSize: 13, fontWeight: '600', color: '#4b5563' },
  langTextActive: { color: '#059669', fontWeight: '800' },
  addressBox: { backgroundColor: '#f9fafb', padding: 12, borderRadius: radii.lg },
  addressLabel: { fontSize: 12, fontWeight: '700', color: '#111827' },
  addressSub: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  logoutBtn: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    paddingVertical: 12,
    borderRadius: radii.xl,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  logoutBtnText: { color: '#dc2626', fontWeight: '700', fontSize: 13 },
});
