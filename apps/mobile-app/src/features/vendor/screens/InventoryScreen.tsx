import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { LoadingState } from '../../../components/LoadingState';
import { VendorStackParamList } from '../../../navigation/types';
import { useVendorWorkspaceStore } from '../../../stores/vendor/vendorWorkspaceStore';
import { colors, radii, spacing } from '../../../theme';
import { ShopInventoryItem, toNumber } from '../api/vendorApi';
import {
  getApiErrorMessage,
  useLowStockInventoryQuery,
  useShopInventoryQuery,
  useUpdateInventoryStockMutation,
  useVendorShopsQuery,
} from '../hooks/useVendorQueries';

export function InventoryScreen() {
  const route = useRoute<RouteProp<VendorStackParamList, 'VendorInventory'>>();
  const activeShopId = useVendorWorkspaceStore((s) => s.activeShopId);
  const lowStockThreshold = useVendorWorkspaceStore((s) => s.lowStockThreshold);
  const shopsQuery = useVendorShopsQuery();

  const resolvedShopId = route.params?.shopId ?? activeShopId ?? shopsQuery.data?.[0]?.id ?? null;

  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const inventoryQuery = useShopInventoryQuery(resolvedShopId);
  const lowStockQuery = useLowStockInventoryQuery(resolvedShopId, lowStockThreshold);
  const updateStockMutation = useUpdateInventoryStockMutation();

  const activeQuery = lowStockOnly ? lowStockQuery : inventoryQuery;

  async function handleAdjustStock(item: ShopInventoryItem, delta: number) {
    if (!resolvedShopId) {
      return;
    }
    setActionError(null);
    const nextQty = Math.max(0, item.quantity + delta);
    try {
      await updateStockMutation.mutateAsync({
        shopId: resolvedShopId,
        shopProductId: item.shopProductId,
        quantity: nextQty,
      });
    } catch (error: unknown) {
      setActionError(getApiErrorMessage(error, 'Could not update stock count.'));
    }
  }

  if (!resolvedShopId) {
    return (
      <EmptyState
        icon="package"
        title="No active shop selected"
        description="Select a storefront from the Dashboard to manage live shelf inventory."
      />
    );
  }

  if (activeQuery.isLoading) {
    return <LoadingState variant="skeleton" skeletonCount={3} message="Loading shop inventory..." />;
  }

  if (activeQuery.isError) {
    return (
      <ErrorState
        title="Could not load inventory"
        message={getApiErrorMessage(activeQuery.error)}
        onRetry={() => {
          void activeQuery.refetch();
        }}
      />
    );
  }

  const items = activeQuery.data ?? [];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      testID="vendor-inventory-screen"
    >
      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterTab, !lowStockOnly && styles.filterTabActive]}
          onPress={() => setLowStockOnly(false)}
          testID="inventory-filter-all"
        >
          <Text style={[styles.filterText, !lowStockOnly && styles.filterTextActive]}>
            All Items ({inventoryQuery.data?.length ?? 0})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterTab, lowStockOnly && styles.filterTabActive]}
          onPress={() => setLowStockOnly(true)}
          testID="inventory-filter-low"
        >
          <Text style={[styles.filterText, lowStockOnly && styles.filterTextActive]}>
            Low Stock ({lowStockQuery.data?.length ?? 0})
          </Text>
        </TouchableOpacity>
      </View>

      {actionError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{actionError}</Text>
        </View>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon="package"
          title={lowStockOnly ? 'No low-stock alerts' : 'No inventory records'}
          description={
            lowStockOnly
              ? `Every item in this shop has more than ${lowStockThreshold} units available.`
              : 'Add products in the Catalogue tab to start tracking live shelf stock.'
          }
        />
      ) : (
        items.map((item) => (
          <View
            key={item.shopProductId}
            style={styles.card}
            testID={`inventory-row-${item.shopProductId}`}
          >
            <View style={styles.flex}>
              <Text style={styles.prodName}>{item.productName}</Text>
              <Text style={styles.prodMeta}>
                {formatCurrency(toNumber(item.price))} • Reserved: {item.reservedQuantity}
              </Text>
              <Text
                style={[
                  styles.stockStatus,
                  item.effectiveStock === 0
                    ? styles.outText
                    : item.effectiveStock <= lowStockThreshold
                      ? styles.lowText
                      : styles.inText,
                ]}
              >
                Available: {item.effectiveStock}
              </Text>
            </View>

            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                disabled={updateStockMutation.isPending || item.quantity <= 0}
                onPress={() => {
                  void handleAdjustStock(item, -1);
                }}
                testID={`stock-dec-${item.shopProductId}`}
              >
                <Text style={styles.stepText}>−</Text>
              </TouchableOpacity>
              <Text style={styles.stockValue} testID={`stock-val-${item.shopProductId}`}>
                {item.quantity}
              </Text>
              <TouchableOpacity
                style={styles.stepBtn}
                disabled={updateStockMutation.isPending}
                onPress={() => {
                  void handleAdjustStock(item, 1);
                }}
                testID={`stock-inc-${item.shopProductId}`}
              >
                <Text style={styles.stepText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.md, paddingBottom: 32 },
  filterRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  filterTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.lg,
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  filterTabActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  filterText: { fontSize: 13, fontWeight: '700', color: colors.neutral[700] },
  filterTextActive: { color: '#ffffff' },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorText: { fontSize: 12, color: colors.status.error, fontWeight: '600' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  prodName: { fontSize: 14, fontWeight: '700', color: colors.neutral[900] },
  prodMeta: { fontSize: 12, color: colors.neutral[500], marginTop: 2 },
  stockStatus: { fontSize: 11, fontWeight: '800', marginTop: 4 },
  inText: { color: colors.brand[700] },
  lowText: { color: '#b45309' },
  outText: { color: colors.status.error },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.neutral[100],
    borderRadius: radii.md,
  },
  stepBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  stepText: { fontSize: 16, fontWeight: '800', color: colors.neutral[800] },
  stockValue: { fontSize: 14, fontWeight: '800', color: colors.neutral[900], minWidth: 26, textAlign: 'center' },
});
