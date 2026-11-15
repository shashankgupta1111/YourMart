import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';

export type IconName =
  | 'home'
  | 'package'
  | 'user'
  | 'dashboard'
  | 'zap'
  | 'card'
  | 'settings'
  | 'navigation'
  | 'wallet'
  | 'search'
  | 'pin'
  | 'check'
  | 'star'
  | 'shield'
  | 'cart'
  | 'phone'
  | 'store'
  | 'clock'
  | 'bike';

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

export const Icon: React.FC<IconProps> = ({
  name,
  size = 20,
  color = '#1f2937',
  strokeWidth = 2,
  style,
}) => {
  const renderIcon = () => {
    switch (name) {
      case 'home': {
        const roofSize = size * 0.58;
        const bodyW = size * 0.72;
        const bodyH = size * 0.44;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: roofSize,
                height: roofSize,
                borderTopWidth: strokeWidth,
                borderLeftWidth: strokeWidth,
                borderColor: color,
                transform: [{ rotate: '45deg' }],
                position: 'absolute',
                top: size * 0.08,
              }}
            />
            <View
              style={{
                width: bodyW,
                height: bodyH,
                borderWidth: strokeWidth,
                borderTopWidth: 0,
                borderColor: color,
                position: 'absolute',
                bottom: size * 0.12,
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              <View
                style={{
                  width: size * 0.22,
                  height: size * 0.22,
                  borderTopLeftRadius: 2,
                  borderTopRightRadius: 2,
                  backgroundColor: color,
                }}
              />
            </View>
          </View>
        );
      }

      case 'package': {
        const boxW = size * 0.8;
        const boxH = size * 0.72;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: boxW,
                height: boxH,
                borderWidth: strokeWidth,
                borderColor: color,
                borderRadius: 3,
                alignItems: 'center',
              }}
            >
              <View
                style={{
                  width: '100%',
                  height: strokeWidth,
                  backgroundColor: color,
                  marginTop: boxH * 0.26,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  width: strokeWidth,
                  backgroundColor: color,
                }}
              />
            </View>
          </View>
        );
      }

      case 'user': {
        const headSize = size * 0.38;
        const bodyW = size * 0.78;
        const bodyH = size * 0.36;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: headSize,
                height: headSize,
                borderRadius: headSize / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                position: 'absolute',
                top: size * 0.1,
              }}
            />
            <View
              style={{
                width: bodyW,
                height: bodyH,
                borderTopLeftRadius: bodyW / 2,
                borderTopRightRadius: bodyW / 2,
                borderWidth: strokeWidth,
                borderBottomWidth: 0,
                borderColor: color,
                position: 'absolute',
                bottom: size * 0.1,
              }}
            />
          </View>
        );
      }

      case 'navigation': {
        const s = size * 0.52;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: s,
                height: s,
                borderTopWidth: strokeWidth * 1.5,
                borderRightWidth: strokeWidth * 1.5,
                borderColor: color,
                transform: [{ rotate: '-45deg' }, { translateY: size * 0.04 }],
              }}
            />
            <View
              style={{
                position: 'absolute',
                width: strokeWidth * 1.5,
                height: size * 0.44,
                backgroundColor: color,
                bottom: size * 0.18,
              }}
            />
          </View>
        );
      }

      case 'wallet': {
        const w = size * 0.86;
        const h = size * 0.64;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: w,
                height: h,
                borderRadius: 4,
                borderWidth: strokeWidth,
                borderColor: color,
                justifyContent: 'center',
                alignItems: 'flex-end',
              }}
            >
              <View
                style={{
                  width: size * 0.28,
                  height: size * 0.26,
                  borderTopLeftRadius: 4,
                  borderBottomLeftRadius: 4,
                  borderWidth: strokeWidth,
                  borderRightWidth: 0,
                  borderColor: color,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: color,
                  }}
                />
              </View>
            </View>
          </View>
        );
      }

      case 'pin': {
        const d = size * 0.5;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: d,
                height: d,
                borderRadius: d / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                alignItems: 'center',
                justifyContent: 'center',
                position: 'absolute',
                top: size * 0.1,
              }}
            >
              <View
                style={{
                  width: size * 0.16,
                  height: size * 0.16,
                  borderRadius: (size * 0.16) / 2,
                  backgroundColor: color,
                }}
              />
            </View>
            <View
              style={{
                position: 'absolute',
                bottom: size * 0.14,
                width: size * 0.3,
                height: size * 0.3,
                borderLeftWidth: strokeWidth,
                borderBottomWidth: strokeWidth,
                borderColor: color,
                transform: [{ rotate: '-45deg' }],
              }}
            />
          </View>
        );
      }

      case 'check': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.32,
                height: size * 0.56,
                borderRightWidth: strokeWidth * 1.5,
                borderBottomWidth: strokeWidth * 1.5,
                borderColor: color,
                transform: [{ rotate: '45deg' }, { translateY: -size * 0.08 }],
              }}
            />
          </View>
        );
      }

      case 'phone': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.5,
                height: size * 0.8,
                borderWidth: strokeWidth,
                borderColor: color,
                borderRadius: 6,
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 2,
              }}
            >
              <View
                style={{
                  width: size * 0.18,
                  height: strokeWidth,
                  backgroundColor: color,
                  borderRadius: 1,
                }}
              />
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: color,
                }}
              />
            </View>
          </View>
        );
      }

      case 'bike': {
        // Modern scooter / bike silhouette
        const wheel = size * 0.32;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: wheel,
                height: wheel,
                borderRadius: wheel / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                position: 'absolute',
                bottom: size * 0.14,
                left: size * 0.1,
              }}
            />
            <View
              style={{
                width: wheel,
                height: wheel,
                borderRadius: wheel / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                position: 'absolute',
                bottom: size * 0.14,
                right: size * 0.1,
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: size * 0.3,
                width: size * 0.5,
                height: strokeWidth,
                backgroundColor: color,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: size * 0.16,
                right: size * 0.22,
                width: strokeWidth,
                height: size * 0.44,
                backgroundColor: color,
                transform: [{ rotate: '-20deg' }],
              }}
            />
          </View>
        );
      }

      case 'store': {
        const roofW = size * 0.78;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: roofW,
                height: size * 0.22,
                borderTopLeftRadius: 3,
                borderTopRightRadius: 3,
                borderWidth: strokeWidth,
                borderColor: color,
                backgroundColor: color,
                position: 'absolute',
                top: size * 0.14,
              }}
            />
            <View
              style={{
                width: roofW * 0.88,
                height: size * 0.44,
                borderWidth: strokeWidth,
                borderTopWidth: 0,
                borderColor: color,
                position: 'absolute',
                bottom: size * 0.14,
                flexDirection: 'row',
                justifyContent: 'space-around',
                alignItems: 'flex-end',
              }}
            >
              <View
                style={{
                  width: size * 0.22,
                  height: size * 0.28,
                  borderWidth: strokeWidth,
                  borderBottomWidth: 0,
                  borderColor: color,
                }}
              />
            </View>
          </View>
        );
      }

      case 'shield': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.72,
                height: size * 0.8,
                borderWidth: strokeWidth,
                borderColor: color,
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
                borderBottomLeftRadius: size * 0.36,
                borderBottomRightRadius: size * 0.36,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: strokeWidth,
                  height: size * 0.44,
                  backgroundColor: color,
                }}
              />
            </View>
          </View>
        );
      }

      default:
        return null;
    }
  };

  return <View style={[{ width: size, height: size }, style]}>{renderIcon()}</View>;
};

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
