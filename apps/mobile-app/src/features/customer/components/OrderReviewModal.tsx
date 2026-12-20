import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StarRating } from '../../../components';
import { colors, radii, spacing, theme } from '../../../theme';
import {
  CustomerOrderDetail,
  extractCustomerErrorMessage,
  OrderReviewStateDto,
} from '../api/customerApi';
import { useSubmitOrderReviewMutation } from '../hooks/useCustomerQueries';

const RIDER_COMPLIMENT_TAGS: Array<{ key: string; label: string }> = [
  { key: 'ON_TIME', label: 'On Time' },
  { key: 'POLITE', label: 'Polite' },
  { key: 'SAFE_HANDLING', label: 'Safe Handling' },
  { key: 'FOLLOWED_INSTRUCTIONS', label: 'Followed Instructions' },
];

export interface OrderReviewModalProps {
  visible: boolean;
  onClose: () => void;
  order: CustomerOrderDetail;
  existingReview?: OrderReviewStateDto | null;
}

export function OrderReviewModal({
  visible,
  onClose,
  order,
  existingReview,
}: OrderReviewModalProps) {
  const submitMutation = useSubmitOrderReviewMutation();

  const [shopRating, setShopRating] = useState(0);
  const [shopComment, setShopComment] = useState('');
  const [itemRatings, setItemRatings] = useState<Record<string, number>>({});
  const [riderRating, setRiderRating] = useState(0);
  const [riderTags, setRiderTags] = useState<string[]>([]);
  const [riderComment, setRiderComment] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setErrorMessage(null);
    setShopRating(existingReview?.shopReview?.rating ?? 0);
    setShopComment(existingReview?.shopReview?.comment ?? '');
    const initialItems: Record<string, number> = {};
    for (const itemReview of existingReview?.itemReviews ?? []) {
      initialItems[itemReview.orderItemId] = itemReview.rating;
    }
    setItemRatings(initialItems);
    setRiderRating(existingReview?.riderReview?.rating ?? 0);
    setRiderTags(existingReview?.riderReview?.tags ?? []);
    setRiderComment(existingReview?.riderReview?.comment ?? '');
  }, [visible, existingReview]);

  const canRateRider = existingReview?.canRateRider ?? false;

  const toggleRiderTag = (tag: string) => {
    setRiderTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleSubmit = async () => {
    setErrorMessage(null);

    const ratedItems = Object.entries(itemRatings)
      .filter(([, rating]) => rating >= 1 && rating <= 5)
      .map(([orderItemId, rating]) => ({ orderItemId, rating }));

    if (shopRating === 0 && ratedItems.length === 0 && riderRating === 0) {
      setErrorMessage('Please select at least one star rating before submitting.');
      return;
    }

    try {
      await submitMutation.mutateAsync({
        orderId: order.id,
        ...(shopRating > 0
          ? {
              shop: {
                rating: shopRating,
                comment: shopComment.trim() || undefined,
              },
            }
          : {}),
        ...(ratedItems.length > 0 ? { items: ratedItems } : {}),
        ...(canRateRider && riderRating > 0
          ? {
              rider: {
                rating: riderRating,
                tags: riderTags,
                comment: riderComment.trim() || undefined,
              },
            }
          : {}),
      });
      onClose();
    } catch (error) {
      setErrorMessage(
        extractCustomerErrorMessage(error, 'Could not submit your rating. Please try again.'),
      );
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Rate Your Order</Text>
              <Text style={styles.subtitle}>
                {order.shop?.name ?? 'Shop'} · #{order.orderNumber}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              testID="review-modal-close"
            >
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Shop Rating */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                How was {order.shop?.name ?? 'the shop'}?
              </Text>
              <StarRating
                value={shopRating}
                onChange={setShopRating}
                size={30}
                testIDPrefix="shop-rating"
              />
              <TextInput
                style={styles.input}
                placeholder="Share what you liked about packing or quality (optional)"
                placeholderTextColor={theme.text.muted}
                value={shopComment}
                onChangeText={setShopComment}
                multiline
                maxLength={500}
                testID="shop-review-comment"
              />
            </View>

            {/* Item Ratings */}
            {order.items.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Rate Items</Text>
                {order.items.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.quantity}x {item.productName}
                    </Text>
                    <StarRating
                      value={itemRatings[item.id] ?? 0}
                      onChange={(rating) =>
                        setItemRatings((prev) => ({ ...prev, [item.id]: rating }))
                      }
                      size={20}
                      testIDPrefix={`item-rating-${item.id}`}
                    />
                  </View>
                ))}
              </View>
            ) : null}

            {/* Rider Rating */}
            {canRateRider ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  Rate Delivery Partner
                  {existingReview?.riderName ? ` (${existingReview.riderName})` : ''}
                </Text>
                <StarRating
                  value={riderRating}
                  onChange={setRiderRating}
                  size={28}
                  testIDPrefix="rider-rating"
                />
                <View style={styles.tagsWrap}>
                  {RIDER_COMPLIMENT_TAGS.map((tag) => {
                    const active = riderTags.includes(tag.key);
                    return (
                      <Pressable
                        key={tag.key}
                        onPress={() => toggleRiderTag(tag.key)}
                        style={[styles.tagChip, active && styles.tagChipActive]}
                      >
                        <Text
                          style={[
                            styles.tagChipText,
                            active && styles.tagChipTextActive,
                          ]}
                        >
                          {tag.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Compliment or note for your rider (optional)"
                  placeholderTextColor={theme.text.muted}
                  value={riderComment}
                  onChangeText={setRiderComment}
                  multiline
                  maxLength={300}
                  testID="rider-review-comment"
                />
              </View>
            ) : null}

            {errorMessage ? (
              <Text style={styles.errorText}>{errorMessage}</Text>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              style={[
                styles.submitBtn,
                submitMutation.isPending && styles.submitBtnDisabled,
              ]}
              onPress={() => void handleSubmit()}
              disabled={submitMutation.isPending}
              testID="review-submit-button"
            >
              {submitMutation.isPending ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.submitText}>
                  {existingReview?.shopReview || existingReview?.riderReview
                    ? 'Update Rating'
                    : 'Submit Rating'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.surface.card,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: '88%',
    paddingTop: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.surface.divider,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text.primary,
  },
  subtitle: {
    fontSize: 12,
    color: theme.text.muted,
    marginTop: 2,
  },
  closeBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  closeText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text.secondary,
  },
  scroll: {
    paddingHorizontal: spacing.lg,
  },
  scrollContent: {
    paddingVertical: spacing.md,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.text.primary,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.surface.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 14,
    color: theme.text.primary,
    minHeight: 68,
    textAlignVertical: 'top',
    backgroundColor: colors.neutral[50],
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: theme.surface.divider,
  },
  itemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: theme.text.primary,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  tagChip: {
    borderWidth: 1,
    borderColor: theme.surface.border,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.neutral[50],
  },
  tagChipActive: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  tagChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.text.secondary,
  },
  tagChipTextActive: {
    color: colors.brand[700],
  },
  errorText: {
    fontSize: 13,
    color: theme.text.danger,
    fontWeight: '600',
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: theme.surface.divider,
  },
  submitBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.65,
  },
  submitText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
