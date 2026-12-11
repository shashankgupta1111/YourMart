import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, ViewStyle, DimensionValue, Easing } from 'react-native';
import { colors } from '../theme';

interface ShimmerBoxProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  style?: ViewStyle;
}

export function ShimmerBox({
  width = '100%',
  height = 20,
  borderRadius = 4,
  style,
}: ShimmerBoxProps) {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 850,
          easing: Easing.bezier(0.4, 0, 0.6, 1),
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 850,
          easing: Easing.bezier(0.4, 0, 0.6, 1),
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [animatedValue]);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.85],
  });

  return (
    <Animated.View
      style={[
        styles.skeletonBase,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function CategorySkeleton() {
  return (
    <View style={styles.categoryItem}>
      <ShimmerBox width={56} height={56} borderRadius={28} />
      <ShimmerBox width={64} height={12} borderRadius={6} style={{ marginTop: 8 }} />
    </View>
  );
}

export function ShopCardSkeleton() {
  return (
    <View style={styles.cardContainer}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, gap: 8 }}>
          <ShimmerBox width="70%" height={18} borderRadius={6} />
          <ShimmerBox width="45%" height={14} borderRadius={4} />
        </View>
        <ShimmerBox width={50} height={24} borderRadius={12} />
      </View>
      <View style={[styles.row, { marginTop: 16, gap: 12 }]}>
        <ShimmerBox width={70} height={14} borderRadius={4} />
        <ShimmerBox width={70} height={14} borderRadius={4} />
        <ShimmerBox width={60} height={14} borderRadius={4} />
      </View>
    </View>
  );
}

export function ProductCardSkeleton() {
  return (
    <View style={styles.cardContainer}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, gap: 8 }}>
          <ShimmerBox width="65%" height={18} borderRadius={6} />
          <ShimmerBox width="35%" height={14} borderRadius={4} />
          <ShimmerBox width="25%" height={16} borderRadius={4} style={{ marginTop: 4 }} />
        </View>
        <ShimmerBox width={72} height={32} borderRadius={8} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonBase: {
    backgroundColor: colors.neutral[300],
  },
  cardContainer: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.neutral[100],
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryItem: {
    alignItems: 'center',
    marginRight: 16,
  },
});
