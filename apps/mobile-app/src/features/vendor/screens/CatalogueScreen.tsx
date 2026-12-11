import React, { useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { Icon } from '../../../components/Icon';
import { LoadingState } from '../../../components/LoadingState';
import { VendorStackParamList } from '../../../navigation/types';
import { useVendorWorkspaceStore } from '../../../stores/vendor/vendorWorkspaceStore';
import { colors, radii, spacing } from '../../../theme';
import { ShopProductListing, toNumber } from '../api/vendorApi';
import {
  getApiErrorMessage,
  useCreateShopProductMutation,
  usePresignedAssetUploadMutation,
  useShopProductsQuery,
  useUpdateShopProductMutation,
  useVendorShopsQuery,
} from '../hooks/useVendorQueries';

export function CatalogueScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<VendorStackParamList>>();

  const activeShopId = useVendorWorkspaceStore((s) => s.activeShopId);
  const shopsQuery = useVendorShopsQuery();
  const resolvedShopId = activeShopId ?? shopsQuery.data?.[0]?.id ?? null;

  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newMrp, setNewMrp] = useState('');
  const [newInitialStock, setNewInitialStock] = useState('10');
  const [variantName, setVariantName] = useState('');
  const [variantValue, setVariantValue] = useState('');
  const [imageFileName, setImageFileName] = useState('product-photo.jpg');
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const productsQuery = useShopProductsQuery(resolvedShopId, search.trim());
  const createProductMutation = useCreateShopProductMutation();
  const updateProductMutation = useUpdateShopProductMutation();
  const uploadAssetMutation = usePresignedAssetUploadMutation();

  async function handleUploadProductImage() {
    setFeedbackError(null);
    const safeName = imageFileName.trim() || 'product.jpg';
    const mimeType = safeName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    const content = `yourmart-product-image:${safeName}`;

    try {
      const uploaded = await uploadAssetMutation.mutateAsync({
        request: {
          purpose: 'PRODUCT_IMAGE',
          mimeType,
          sizeBytes: content.length,
          fileName: safeName,
        },
        fileBody: content,
      });
      setUploadedImageUrl(uploaded.publicUrl);
      setFeedbackSuccess('Product image uploaded via presigned URL.');
    } catch (error: unknown) {
      setFeedbackError(getApiErrorMessage(error, 'Failed to upload product image.'));
    }
  }

  async function handleCreateProduct() {
    if (!resolvedShopId) {
      return;
    }
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const parsedPrice = Number(newPrice);
    const parsedMrp = newMrp.trim() ? Number(newMrp) : undefined;
    const parsedStock = Math.max(0, Math.floor(Number(newInitialStock) || 0));

    if (!newName.trim()) {
      setFeedbackError('Product name is required.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFeedbackError('Please enter a valid selling price.');
      return;
    }

    try {
      await createProductMutation.mutateAsync({
        shopId: resolvedShopId,
        payload: {
          newProductName: newName.trim(),
          brand: newBrand.trim() || undefined,
          baseImage: uploadedImageUrl || undefined,
          price: parsedPrice,
          mrp: parsedMrp,
          initialStock: parsedStock,
          variants:
            variantName.trim() && variantValue.trim()
              ? [{ name: variantName.trim(), value: variantValue.trim() }]
              : undefined,
        },
      });
      setNewName('');
      setNewBrand('');
      setNewPrice('');
      setNewMrp('');
      setNewInitialStock('10');
      setVariantName('');
      setVariantValue('');
      setUploadedImageUrl(null);
      setShowCreateForm(false);
      setFeedbackSuccess('Product added to shop catalogue.');
    } catch (error: unknown) {
      setFeedbackError(getApiErrorMessage(error, 'Could not add product.'));
    }
  }

  async function handleToggleActive(listing: ShopProductListing) {
    if (!resolvedShopId) {
      return;
    }
    setFeedbackError(null);
    try {
      await updateProductMutation.mutateAsync({
        shopId: resolvedShopId,
        shopProductId: listing.id,
        payload: { isActive: !listing.isActive },
      });
    } catch (error: unknown) {
      setFeedbackError(getApiErrorMessage(error, 'Could not update listing visibility.'));
    }
  }

  if (!resolvedShopId) {
    return (
      <EmptyState
        icon="package"
        title="Select a shop first"
        description="Choose an active storefront on the Dashboard to manage its catalogue."
      />
    );
  }

  const products = productsQuery.data?.items ?? [];

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.sm }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="vendor-catalogue-screen"
      >
      <View style={styles.headerRow}>
        <Text style={styles.pageTitle}>Catalogue ({productsQuery.data?.total ?? products.length})</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.inventoryBtn}
            onPress={() => navigation.navigate('VendorInventory', { shopId: resolvedShopId })}
            testID="catalogue-open-inventory-btn"
          >
            <Text style={styles.inventoryBtnText}>Stock</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => setShowCreateForm((prev) => !prev)}
            testID="catalogue-toggle-add-btn"
          >
            <Text style={styles.addBtnText}>{showCreateForm ? 'Close' : '+ Add'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchBox}>
        <Icon name="search" size={16} color={colors.neutral[400]} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search shop products..."
          placeholderTextColor={colors.neutral[400]}
          testID="catalogue-search-input"
        />
      </View>

      {feedbackError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{feedbackError}</Text>
        </View>
      ) : null}

      {feedbackSuccess ? (
        <View style={styles.successBanner}>
          <Text style={styles.successText}>{feedbackSuccess}</Text>
        </View>
      ) : null}

      {showCreateForm ? (
        <View style={styles.formCard} testID="catalogue-create-form">
          <Text style={styles.formTitle}>Add Product Listing</Text>

          <Text style={styles.label}>Product Name *</Text>
          <TextInput
            style={styles.input}
            value={newName}
            onChangeText={setNewName}
            placeholder="e.g. Amul Taaza Milk 500ml"
            placeholderTextColor={colors.neutral[400]}
          />

          <Text style={styles.label}>Brand</Text>
          <TextInput
            style={styles.input}
            value={newBrand}
            onChangeText={setNewBrand}
            placeholder="e.g. Amul"
            placeholderTextColor={colors.neutral[400]}
          />

          <View style={styles.twoCol}>
            <View style={styles.flex}>
              <Text style={styles.label}>Selling Price (₹) *</Text>
              <TextInput
                style={styles.input}
                value={newPrice}
                onChangeText={setNewPrice}
                keyboardType="numeric"
                placeholder="58"
                placeholderTextColor={colors.neutral[400]}
              />
            </View>
            <View style={styles.flex}>
              <Text style={styles.label}>MRP (₹)</Text>
              <TextInput
                style={styles.input}
                value={newMrp}
                onChangeText={setNewMrp}
                keyboardType="numeric"
                placeholder="60"
                placeholderTextColor={colors.neutral[400]}
              />
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={styles.flex}>
              <Text style={styles.label}>Variant Name</Text>
              <TextInput
                style={styles.input}
                value={variantName}
                onChangeText={setVariantName}
                placeholder="Pack Size"
                placeholderTextColor={colors.neutral[400]}
              />
            </View>
            <View style={styles.flex}>
              <Text style={styles.label}>Variant Value</Text>
              <TextInput
                style={styles.input}
                value={variantValue}
                onChangeText={setVariantValue}
                placeholder="500 ml"
                placeholderTextColor={colors.neutral[400]}
              />
            </View>
          </View>

          <Text style={styles.label}>Initial Stock Count</Text>
          <TextInput
            style={styles.input}
            value={newInitialStock}
            onChangeText={setNewInitialStock}
            keyboardType="numeric"
            placeholder="10"
            placeholderTextColor={colors.neutral[400]}
          />

          <Text style={styles.label}>Product Image (Presigned Upload)</Text>
          <View style={styles.uploadRow}>
            <TextInput
              style={[styles.input, styles.flex]}
              value={imageFileName}
              onChangeText={setImageFileName}
              placeholder="product-photo.jpg"
              placeholderTextColor={colors.neutral[400]}
            />
            <TouchableOpacity
              style={styles.uploadBtn}
              onPress={() => {
                void handleUploadProductImage();
              }}
              disabled={uploadAssetMutation.isPending}
              testID="catalogue-upload-image-btn"
            >
              <Text style={styles.uploadBtnText}>
                {uploadAssetMutation.isPending ? '...' : 'Upload'}
              </Text>
            </TouchableOpacity>
          </View>
          {uploadedImageUrl ? (
            <Text style={styles.uploadedHint} numberOfLines={1}>
              Uploaded: {uploadedImageUrl}
            </Text>
          ) : null}

          <TouchableOpacity
            style={styles.submitBtn}
            onPress={() => {
              void handleCreateProduct();
            }}
            disabled={createProductMutation.isPending}
            testID="catalogue-save-product-btn"
          >
            <Text style={styles.submitBtnText}>
              {createProductMutation.isPending ? 'Saving...' : 'Save Product Listing'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {productsQuery.isLoading ? (
        <LoadingState variant="skeleton" skeletonCount={3} message="Loading shop catalogue..." />
      ) : productsQuery.isError ? (
        <ErrorState
          title="Could not load catalogue"
          message={getApiErrorMessage(productsQuery.error)}
          onRetry={() => {
            void productsQuery.refetch();
          }}
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon="package"
          title="No products listed yet"
          description="Add your first product listing with pricing, MRP, and stock counts."
          actionLabel="Add Product"
          onAction={() => setShowCreateForm(true)}
        />
      ) : (
        products.map((item) => {
          const stockQty = item.inventory?.quantity ?? 0;
          const mrpVal = item.mrp !== null && item.mrp !== undefined ? toNumber(item.mrp) : null;
          return (
            <View key={item.id} style={styles.card} testID={`catalogue-item-${item.id}`}>
              <View style={styles.flex}>
                <Text style={styles.prodName}>{item.product.name}</Text>
                <Text style={styles.prodMeta}>
                  {item.product.category?.name || item.product.brand || 'General'} •{' '}
                  {formatCurrency(toNumber(item.price))}
                  {mrpVal ? ` (MRP ${formatCurrency(mrpVal)})` : ''}
                </Text>
                {item.variants && item.variants.length > 0 ? (
                  <Text style={styles.variantText}>
                    Variants: {item.variants.map((v) => `${v.name}: ${v.value}`).join(', ')}
                  </Text>
                ) : null}
                <View style={styles.badgeRow}>
                  <Text
                    style={[
                      styles.badge,
                      stockQty === 0
                        ? styles.badgeOut
                        : stockQty <= 5
                          ? styles.badgeLow
                          : styles.badgeIn,
                    ]}
                  >
                    {stockQty === 0 ? 'OUT OF STOCK' : `STOCK: ${stockQty}`}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.statusBtn, item.isActive ? styles.statusActive : styles.statusPaused]}
                onPress={() => {
                  void handleToggleActive(item);
                }}
              >
                <Text style={styles.statusBtnText}>{item.isActive ? 'ACTIVE' : 'PAUSED'}</Text>
              </TouchableOpacity>
            </View>
          );
        })
      )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.md, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  headerActions: { flexDirection: 'row', gap: 8 },
  pageTitle: { fontSize: 18, fontWeight: '800', color: colors.neutral[900] },
  inventoryBtn: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.md,
  },
  inventoryBtnText: { color: colors.accent.indigo, fontWeight: '700', fontSize: 12 },
  addBtn: {
    backgroundColor: colors.brand[600],
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
  },
  addBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.neutral[900] },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorText: { fontSize: 12, color: colors.status.error, fontWeight: '600' },
  successBanner: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  successText: { fontSize: 12, color: colors.brand[700], fontWeight: '600' },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  formTitle: { fontSize: 15, fontWeight: '800', color: colors.neutral[900], marginBottom: 4 },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.neutral[700],
    marginTop: spacing.xs,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.neutral[900],
    backgroundColor: '#ffffff',
  },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
  uploadRow: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  uploadBtn: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radii.md,
  },
  uploadBtnText: { fontSize: 12, fontWeight: '700', color: colors.accent.indigo },
  uploadedHint: { fontSize: 11, color: colors.brand[700], marginTop: 4 },
  submitBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  submitBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  prodName: { fontSize: 14, fontWeight: '700', color: colors.neutral[900] },
  prodMeta: { fontSize: 12, color: colors.neutral[500], marginTop: 2 },
  variantText: { fontSize: 11, color: colors.neutral[600], marginTop: 4 },
  badgeRow: { marginTop: 6 },
  badge: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  badgeIn: { backgroundColor: colors.brand[50], color: colors.brand[700] },
  badgeLow: { backgroundColor: '#fef3c7', color: '#b45309' },
  badgeOut: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  statusBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.md },
  statusActive: { backgroundColor: colors.brand[50] },
  statusPaused: { backgroundColor: colors.neutral[200] },
  statusBtnText: { fontSize: 11, fontWeight: '800', color: colors.neutral[800] },
});
