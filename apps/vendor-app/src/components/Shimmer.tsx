import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, ViewStyle, DimensionValue, Easing } from 'react-native';

interface ShimmerBoxProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  style?: ViewStyle;
}

export function ShimmerBox({ width = '100%', height = 20, borderRadius = 4, style }: ShimmerBoxProps) {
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

export function KpiCardSkeleton() {
  return (
    <View style={styles.metricCard}>
      <ShimmerBox width={80} height={22} borderRadius={6} />
      <ShimmerBox width={65} height={12} borderRadius={4} style={{ marginTop: 8 }} />
    </View>
  );
}

export function OrderCardSkeleton() {
  return (
    <View style={styles.orderCard}>
      <View style={styles.rowBetween}>
        <View style={{ gap: 6 }}>
          <ShimmerBox width={120} height={16} borderRadius={4} />
          <ShimmerBox width={160} height={12} borderRadius={4} />
        </View>
        <ShimmerBox width={70} height={22} borderRadius={11} />
      </View>
      <View style={{ marginVertical: 14, gap: 8 }}>
        <ShimmerBox width="90%" height={14} borderRadius={4} />
        <ShimmerBox width="70%" height={14} borderRadius={4} />
      </View>
      <View style={styles.rowBetween}>
        <ShimmerBox width={80} height={16} borderRadius={4} />
        <ShimmerBox width={100} height={32} borderRadius={8} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonBase: {
    backgroundColor: '#cbd5e1',
  },
  metricCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    width: '48%',
    marginBottom: 12,
  },
  orderCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
