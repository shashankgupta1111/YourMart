import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  MapAddressPickerModal,
  MapPreviewCard,
} from '../../../components';
import { ResolvedAddress } from '../../../services/geocoding';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerAddressStore } from '../../../stores/customer/addressStore';
import {
  useCreateAddressMutation,
  useCustomerAddressesQuery,
  useDeleteAddressMutation,
  useUpdateAddressMutation,
} from '../hooks/useCustomerQueries';
import { CustomerAddress, extractCustomerErrorMessage } from '../api/customerApi';
import { CustomerFeatureStackParamList } from '../types';

export interface AddressBookScreenProps {
  navigation: NativeStackNavigationProp<CustomerFeatureStackParamList, 'AddressBook'>;
}

const LABELS = ['Home', 'Work', 'Other'] as const;

export function AddressBookScreen({ navigation }: AddressBookScreenProps) {
  const [showForm, setShowForm] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState<string>('Home');
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState('12.9716');
  const [longitude, setLongitude] = useState('77.5946');
  const [pinnedAreaTitle, setPinnedAreaTitle] = useState<string>('');
  const [pinnedSummary, setPinnedSummary] = useState<string>('');
  const [hasPickedPin, setHasPickedPin] = useState(false);
  const [isDefault, setIsDefault] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const addressesQuery = useCustomerAddressesQuery();
  const createAddress = useCreateAddressMutation();
  const updateAddress = useUpdateAddressMutation();
  const deleteAddress = useDeleteAddressMutation();

  const selectedAddressId = useCustomerAddressStore((state) => state.selectedAddressId);
  const selectAddress = useCustomerAddressStore((state) => state.selectAddress);

  const resetForm = () => {
    setEditingId(null);
    setLabel('Home');
    setStreet('');
    setLandmark('');
    setCity('');
    setStateName('');
    setPostalCode('');
    setLatitude('12.9716');
    setLongitude('77.5946');
    setPinnedAreaTitle('');
    setPinnedSummary('');
    setHasPickedPin(false);
    setIsDefault(true);
    setFormError(null);
    setShowMapPicker(false);
    setShowForm(false);
  };

  const openEditForm = (addr: CustomerAddress) => {
    setEditingId(addr.id);
    setLabel(addr.label || 'Home');
    setStreet(addr.street);
    setLandmark(addr.landmark || '');
    setCity(addr.city);
    setStateName(addr.state);
    setPostalCode(addr.postalCode);
    setLatitude(String(addr.latitude));
    setLongitude(String(addr.longitude));
    setPinnedAreaTitle(addr.label || addr.city);
    setPinnedSummary(`${addr.street}, ${addr.city}`);
    setHasPickedPin(true);
    setIsDefault(Boolean(addr.isDefault));
    setFormError(null);
    setShowForm(true);
  };

  const handleMapLocationConfirm = (resolved: ResolvedAddress) => {
    setLatitude(String(resolved.latitude));
    setLongitude(String(resolved.longitude));
    setPinnedAreaTitle(resolved.areaTitle);
    setPinnedSummary(resolved.displayName);
    setHasPickedPin(true);
    if (resolved.street) {
      setStreet(resolved.street);
    }
    if (resolved.landmark) {
      setLandmark(resolved.landmark);
    } else if (!editingId) {
      setLandmark('');
    }
    if (resolved.city) {
      setCity(resolved.city);
    }
    if (resolved.state) {
      setStateName(resolved.state);
    }
    if (resolved.postalCode) {
      setPostalCode(resolved.postalCode);
    }
    setFormError(null);
    setShowMapPicker(false);
    setShowForm(true);
  };

  const currentMapCoord = useMemo(
    () => ({
      latitude: Number.isFinite(Number(latitude)) ? Number(latitude) : 12.9716,
      longitude: Number.isFinite(Number(longitude)) ? Number(longitude) : 77.5946,
    }),
    [latitude, longitude],
  );

  const handleSave = async () => {
    const parsedLat = Number(latitude);
    const parsedLng = Number(longitude);
    if (!street.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      setFormError('Street, city, state, and postal code are required.');
      return;
    }
    if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
      setFormError('Latitude and longitude must be valid numbers.');
      return;
    }

    setFormError(null);
    const payload = {
      label: label.trim() || 'Home',
      street: street.trim(),
      landmark: landmark.trim() || undefined,
      city: city.trim(),
      state: stateName.trim(),
      postalCode: postalCode.trim(),
      latitude: parsedLat,
      longitude: parsedLng,
      isDefault,
    };

    try {
      if (editingId) {
        await updateAddress.mutateAsync({ addressId: editingId, payload });
      } else {
        const created = await createAddress.mutateAsync(payload);
        selectAddress(created.id);
      }
      resetForm();
    } catch (error) {
      setFormError(extractCustomerErrorMessage(error, 'Failed to save delivery address.'));
    }
  };

  const handleDelete = async (addressId: string) => {
    setFormError(null);
    try {
      await deleteAddress.mutateAsync(addressId);
    } catch (error) {
      setFormError(extractCustomerErrorMessage(error, 'Failed to delete address.'));
    }
  };

  if (addressesQuery.isLoading) {
    return <LoadingState message="Loading saved addresses..." />;
  }

  if (addressesQuery.error) {
    return (
      <ErrorState
        title="Could not load addresses"
        message={extractCustomerErrorMessage(addressesQuery.error, 'Please try again shortly.')}
        onRetry={() => void addressesQuery.refetch()}
      />
    );
  }

  const addresses = addressesQuery.data ?? [];

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="address-book-scroll"
      >
        <View style={styles.headerRow}>
          <Text style={styles.title}>Saved Addresses</Text>
          <TouchableOpacity
            style={styles.addHeaderBtn}
            onPress={() => {
              if (showForm) {
                resetForm();
              } else {
                setShowForm(true);
                setShowMapPicker(true);
              }
            }}
            testID="address-toggle-form-button"
          >
            <Text style={styles.addHeaderBtnText}>{showForm ? 'Cancel' : '+ Pick on Map'}</Text>
          </TouchableOpacity>
        </View>

        {showForm ? (
          <View style={styles.formCard} testID="address-form">
            <Text style={styles.formTitle}>
              {editingId ? 'Edit Delivery Address' : 'Complete Delivery Address'}
            </Text>

            <View style={styles.mapPreviewWrap}>
              <MapPreviewCard
                coordinate={currentMapCoord}
                areaTitle={pinnedAreaTitle || city || 'Pinned Location'}
                addressSummary={
                  pinnedSummary || [street, city, postalCode].filter(Boolean).join(', ')
                }
                onPressPick={() => setShowMapPicker(true)}
              />
            </View>

            <View style={styles.labelChips}>
              {LABELS.map((item) => (
                <TouchableOpacity
                  key={item}
                  style={[styles.labelChip, label === item && styles.labelChipActive]}
                  onPress={() => setLabel(item)}
                >
                  <Text
                    style={[styles.labelChipText, label === item && styles.labelChipTextActive]}
                  >
                    {item}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.input}
              placeholder="Street address / Flat / Building *"
              placeholderTextColor={colors.neutral[400]}
              value={street}
              onChangeText={setStreet}
              testID="address-street-input"
            />
            <TextInput
              style={styles.input}
              placeholder="Landmark (optional)"
              placeholderTextColor={colors.neutral[400]}
              value={landmark}
              onChangeText={setLandmark}
            />
            <View style={styles.twoCol}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="City *"
                placeholderTextColor={colors.neutral[400]}
                value={city}
                onChangeText={setCity}
                testID="address-city-input"
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="State *"
                placeholderTextColor={colors.neutral[400]}
                value={stateName}
                onChangeText={setStateName}
                testID="address-state-input"
              />
            </View>
            <TextInput
              style={styles.input}
              placeholder="Postal Code *"
              placeholderTextColor={colors.neutral[400]}
              value={postalCode}
              onChangeText={setPostalCode}
              testID="address-postal-input"
            />
            <View style={styles.coordSummaryRow}>
              <Icon name="pin" size={13} color={colors.brand[600]} />
              <Text style={styles.coordSummaryText}>
                Pin: {currentMapCoord.latitude.toFixed(5)}, {currentMapCoord.longitude.toFixed(5)}
              </Text>
              <TouchableOpacity
                onPress={() => setShowMapPicker(true)}
                testID="address-open-map-button"
              >
                <Text style={styles.coordChangeText}>Reposition Pin</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.defaultToggle}
              onPress={() => setIsDefault((prev) => !prev)}
            >
              <View style={[styles.checkbox, isDefault && styles.checkboxChecked]}>
                {isDefault ? <Icon name="check" size={12} color="#ffffff" /> : null}
              </View>
              <Text style={styles.defaultToggleText}>Set as default delivery address</Text>
            </TouchableOpacity>

            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => void handleSave()}
              disabled={createAddress.isPending || updateAddress.isPending}
              testID="address-save-button"
            >
              <Text style={styles.saveBtnText}>
                {createAddress.isPending || updateAddress.isPending
                  ? 'Saving...'
                  : editingId
                    ? 'Update Address'
                    : 'Save Address'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {addresses.length === 0 && !showForm ? (
          <EmptyState
            icon="pin"
            title="No saved addresses yet"
            description="Drop a pin on the map to add your home or work location and discover nearby stores."
            actionLabel="Pick Location on Map"
            onAction={() => {
              setShowForm(true);
              setShowMapPicker(true);
            }}
          />
        ) : (
          addresses.map((addr) => {
            const isSelected = selectedAddressId === addr.id;
            return (
              <View
                key={addr.id}
                style={[styles.addressCard, isSelected && styles.addressCardSelected]}
                testID={`address-card-${addr.id}`}
              >
                <TouchableOpacity
                  style={styles.addressMain}
                  onPress={() => {
                    selectAddress(addr.id);
                    navigation.goBack();
                  }}
                >
                  <View style={styles.addressHeader}>
                    <Icon name="pin" size={16} color={colors.brand[600]} />
                    <Text style={styles.addressLabel}>{addr.label || 'Address'}</Text>
                    {addr.isDefault ? <Text style={styles.defaultBadge}>DEFAULT</Text> : null}
                    {isSelected ? <Text style={styles.activeBadge}>ACTIVE</Text> : null}
                  </View>
                  <Text style={styles.addressBody}>
                    {addr.street}
                    {addr.landmark ? `, ${addr.landmark}` : ''}
                  </Text>
                  <Text style={styles.addressSub}>
                    {addr.city}, {addr.state} - {addr.postalCode}
                  </Text>
                </TouchableOpacity>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    onPress={() => openEditForm(addr)}
                    testID={`address-edit-${addr.id}`}
                  >
                    <Text style={styles.editText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleDelete(addr.id)}
                    testID={`address-delete-${addr.id}`}
                  >
                    <Text style={styles.deleteText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <MapAddressPickerModal
        visible={showMapPicker}
        initialCoordinate={currentMapCoord}
        autoLocateOnOpen={!editingId && !hasPickedPin}
        onClose={() => setShowMapPicker(false)}
        onConfirm={handleMapLocationConfirm}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  content: {
    padding: spacing.md,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  addHeaderBtn: {
    backgroundColor: colors.brand[600],
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
  },
  addHeaderBtnText: {
    color: '#ffffff',
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  formTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  mapPreviewWrap: {
    marginBottom: spacing.md,
  },
  coordSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.neutral[50],
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: spacing.sm,
  },
  coordSummaryText: {
    flex: 1,
    fontSize: 12,
    color: colors.neutral[600],
    fontWeight: '600',
  },
  coordChangeText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.brand[600],
  },
  labelChips: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  labelChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.neutral[300],
  },
  labelChipActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  labelChipText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  labelChipTextActive: {
    color: '#ffffff',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  defaultToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.neutral[400],
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  defaultToggleText: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[700],
    fontWeight: '600',
  },
  errorText: {
    color: colors.status.error,
    fontSize: typography.fontSize.caption,
    marginVertical: spacing.xs,
  },
  saveBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
  addressCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.sm,
  },
  addressCardSelected: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  addressMain: {
    marginBottom: spacing.sm,
  },
  addressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 4,
  },
  addressLabel: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  defaultBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand[700],
    backgroundColor: colors.brand[100],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  activeBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
    backgroundColor: colors.brand[600],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  addressBody: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[800],
  },
  addressSub: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  editText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[600],
  },
  deleteText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.status.error,
  },
});
