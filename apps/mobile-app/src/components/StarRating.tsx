import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme';
import { Icon } from './Icon';

export interface StarRatingProps {
  value: number;
  onChange?: (rating: number) => void;
  size?: number;
  disabled?: boolean;
  testIDPrefix?: string;
}

export function StarRating({
  value,
  onChange,
  size = 24,
  disabled = false,
  testIDPrefix,
}: StarRatingProps) {
  const interactive = Boolean(onChange) && !disabled;

  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        const tintColor = filled ? '#f59e0b' : colors.neutral[300];
        if (!interactive) {
          return (
            <View key={star} style={styles.starStatic}>
              <Icon name="star" size={size} color={tintColor} />
            </View>
          );
        }
        return (
          <Pressable
            key={star}
            accessibilityRole="button"
            accessibilityLabel={`Rate ${star} out of 5`}
            onPress={() => onChange?.(star)}
            style={styles.starButton}
            testID={testIDPrefix ? `${testIDPrefix}-star-${star}` : undefined}
          >
            <Icon name="star" size={size} color={tintColor} />
          </Pressable>
        );
      })}
    </View>
  );
}

export interface RatingBadgeProps {
  averageRating?: number | string | null;
  ratingCount?: number | null;
  compact?: boolean;
}

export function RatingBadge({
  averageRating,
  ratingCount,
  compact = false,
}: RatingBadgeProps) {
  const avg = Number(averageRating ?? 0);
  const count = Number(ratingCount ?? 0);

  if (count <= 0 || avg <= 0) {
    return (
      <View style={[styles.badge, styles.badgeNew]}>
        <Text style={styles.badgeNewText}>New</Text>
      </View>
    );
  }

  return (
    <View style={[styles.badge, compact && styles.badgeCompact]}>
      <Icon name="star" size={compact ? 11 : 12} color="#ffffff" />
      <Text style={[styles.badgeValue, compact && styles.badgeValueCompact]}>
        {avg.toFixed(1)}
      </Text>
      {!compact ? (
        <Text style={styles.badgeCount}>({count})</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  starButton: {
    padding: 4,
  },
  starStatic: {
    padding: 1,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#15803d',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  badgeCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeValue: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  badgeValueCompact: {
    fontSize: 11,
  },
  badgeCount: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11,
    fontWeight: '600',
  },
  badgeNew: {
    backgroundColor: colors.neutral[100],
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  badgeNewText: {
    color: colors.neutral[600],
    fontSize: 11,
    fontWeight: '700',
  },
});
