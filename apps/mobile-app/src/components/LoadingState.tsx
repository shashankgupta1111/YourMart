import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { colors, spacing, typography } from '../theme';
import { ShopCardSkeleton } from './Shimmer';

export interface LoadingStateProps {
  message?: string;
  variant?: 'spinner' | 'skeleton';
  skeletonCount?: number;
  style?: StyleProp<ViewStyle>;
}

export function LoadingState({
  message = 'Loading...',
  variant = 'spinner',
  skeletonCount = 3,
  style,
}: LoadingStateProps) {
  if (variant === 'skeleton') {
    return (
      <View style={[styles.skeletonContainer, style]} testID="loading-state-skeleton">
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <ShopCardSkeleton key={index} />
        ))}
      </View>
    );
  }

  return (
    <View style={[styles.container, style]} testID="loading-state-spinner">
      <ActivityIndicator size="large" color={colors.brand[600]} />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  skeletonContainer: {
    padding: spacing.md,
  },
  message: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    fontWeight: '500',
    textAlign: 'center',
  },
});
