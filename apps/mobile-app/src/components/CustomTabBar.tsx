import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, spacing } from '../theme';

export interface CustomTabBarProps extends BottomTabBarProps {
  accentColor?: string;
  accentBg?: string;
}

interface TabBarItemProps {
  label: string;
  isFocused: boolean;
  accentColor: string;
  accentBg: string;
  badge?: string | number;
  accessibilityLabel?: string;
  testID?: string;
  renderIcon?: (props: { focused: boolean; color: string; size: number }) => React.ReactNode;
  onPress: () => void;
  onLongPress: () => void;
}

function TabBarItem({
  label,
  isFocused,
  accentColor,
  accentBg,
  badge,
  accessibilityLabel,
  testID,
  renderIcon,
  onPress,
  onLongPress,
}: TabBarItemProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const indicatorAnim = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(indicatorAnim, {
      toValue: isFocused ? 1 : 0,
      useNativeDriver: true,
      speed: 22,
      bounciness: 6,
    }).start();
  }, [indicatorAnim, isFocused]);

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.92,
      useNativeDriver: true,
      speed: 35,
      bounciness: 0,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 22,
      bounciness: 8,
    }).start();
  };

  const iconColor = isFocused ? accentColor : colors.neutral[400];
  const labelColor = isFocused ? accentColor : colors.neutral[500];
  const hasBadge = badge !== undefined && badge !== null && badge !== '' && badge !== 0;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.tabItem}
    >
      <Animated.View
        style={[
          styles.topIndicator,
          {
            backgroundColor: accentColor,
            opacity: indicatorAnim,
            transform: [
              {
                scaleX: indicatorAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.25, 1],
                }),
              },
            ],
          },
        ]}
      />

      <Animated.View style={[styles.itemContent, { transform: [{ scale: scaleAnim }] }]}>
        <View style={[styles.iconCapsule, isFocused ? { backgroundColor: accentBg } : null]}>
          {renderIcon ? renderIcon({ focused: isFocused, color: iconColor, size: 20 }) : null}

          {hasBadge ? (
            <View style={[styles.badge, { backgroundColor: accentColor }]}>
              <Text style={styles.badgeText} numberOfLines={1}>
                {typeof badge === 'number' && badge > 99 ? '99+' : String(badge)}
              </Text>
            </View>
          ) : null}
        </View>

        <Text
          style={[
            styles.label,
            { color: labelColor },
            isFocused ? styles.labelActive : styles.labelInactive,
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function CustomTabBar({
  state,
  descriptors,
  navigation,
  accentColor = colors.brand[600],
  accentBg = colors.brand[50],
}: CustomTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 10);

  return (
    <View style={[styles.outerContainer, { paddingBottom: bottomPadding }]}>
      <View style={styles.tabRow}>
        {state.routes.map((route, index) => {
          const descriptor = descriptors[route.key];
          const options = descriptor?.options ?? {};
          const isFocused = state.index === index;

          const rawLabel =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options.title === 'string'
                ? options.title
                : route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <TabBarItem
              key={route.key}
              label={rawLabel}
              isFocused={isFocused}
              accentColor={accentColor}
              accentBg={accentBg}
              badge={options.tabBarBadge}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarTestID}
              renderIcon={options.tabBarIcon}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.sm,
    paddingTop: 0,
    shadowColor: colors.neutral[900],
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 14,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    minHeight: 54,
    paddingTop: 8,
  },
  topIndicator: {
    position: 'absolute',
    top: 0,
    width: 28,
    height: 3.5,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  itemContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconCapsule: {
    position: 'relative',
    minWidth: 46,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: 2,
    minWidth: 17,
    height: 17,
    borderRadius: radii.full,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
  },
  label: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
  labelActive: {
    fontWeight: '800',
  },
  labelInactive: {
    fontWeight: '600',
  },
});
