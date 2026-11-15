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
  | 'fruit'
  | 'vegetable'
  | 'dairy'
  | 'bakery'
  | 'snacks';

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

      case 'dashboard': {
        const tile = size * 0.34;
        const gap = size * 0.12;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View style={{ flexDirection: 'row', gap }}>
              <View
                style={{
                  width: tile,
                  height: tile,
                  borderWidth: strokeWidth,
                  borderColor: color,
                  borderRadius: 2,
                }}
              />
              <View
                style={{
                  width: tile,
                  height: tile,
                  borderWidth: strokeWidth,
                  borderColor: color,
                  borderRadius: 2,
                }}
              />
            </View>
            <View style={{ flexDirection: 'row', gap, marginTop: gap }}>
              <View
                style={{
                  width: tile,
                  height: tile,
                  borderWidth: strokeWidth,
                  borderColor: color,
                  borderRadius: 2,
                }}
              />
              <View
                style={{
                  width: tile,
                  height: tile,
                  borderWidth: strokeWidth,
                  borderColor: color,
                  borderRadius: 2,
                }}
              />
            </View>
          </View>
        );
      }

      case 'zap': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.28,
                height: size * 0.48,
                borderRightWidth: strokeWidth * 1.4,
                borderTopWidth: strokeWidth * 1.4,
                borderColor: color,
                transform: [{ skewX: '-22deg' }],
                position: 'absolute',
                top: size * 0.14,
                left: size * 0.32,
              }}
            />
            <View
              style={{
                width: size * 0.28,
                height: size * 0.48,
                borderLeftWidth: strokeWidth * 1.4,
                borderBottomWidth: strokeWidth * 1.4,
                borderColor: color,
                transform: [{ skewX: '-22deg' }],
                position: 'absolute',
                bottom: size * 0.14,
                right: size * 0.32,
              }}
            />
          </View>
        );
      }

      case 'card': {
        const w = size * 0.88;
        const h = size * 0.62;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: w,
                height: h,
                borderRadius: 4,
                borderWidth: strokeWidth,
                borderColor: color,
                justifyContent: 'space-between',
              }}
            >
              <View
                style={{
                  width: '100%',
                  height: strokeWidth * 1.8,
                  backgroundColor: color,
                  marginTop: h * 0.22,
                }}
              />
              <View
                style={{
                  width: w * 0.28,
                  height: strokeWidth * 1.4,
                  backgroundColor: color,
                  marginBottom: h * 0.18,
                  marginLeft: w * 0.12,
                  borderRadius: 1,
                }}
              />
            </View>
          </View>
        );
      }

      case 'settings': {
        const w = size * 0.82;
        const h = size * 0.66;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View style={{ width: w, height: h, justifyContent: 'space-between' }}>
              <View
                style={{
                  width: '100%',
                  height: strokeWidth,
                  backgroundColor: color,
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: size * 0.2,
                    height: size * 0.2,
                    borderRadius: size * 0.1,
                    backgroundColor: color,
                    position: 'absolute',
                    left: size * 0.14,
                  }}
                />
              </View>
              <View
                style={{
                  width: '100%',
                  height: strokeWidth,
                  backgroundColor: color,
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: size * 0.2,
                    height: size * 0.2,
                    borderRadius: size * 0.1,
                    backgroundColor: color,
                    position: 'absolute',
                    right: size * 0.16,
                  }}
                />
              </View>
              <View
                style={{
                  width: '100%',
                  height: strokeWidth,
                  backgroundColor: color,
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: size * 0.2,
                    height: size * 0.2,
                    borderRadius: size * 0.1,
                    backgroundColor: color,
                    position: 'absolute',
                    left: size * 0.36,
                  }}
                />
              </View>
            </View>
          </View>
        );
      }

      case 'search': {
        const d = size * 0.54;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: d,
                height: d,
                borderRadius: d / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                position: 'absolute',
                top: size * 0.12,
                left: size * 0.14,
              }}
            />
            <View
              style={{
                position: 'absolute',
                width: size * 0.36,
                height: strokeWidth * 1.2,
                backgroundColor: color,
                transform: [{ rotate: '45deg' }],
                bottom: size * 0.22,
                right: size * 0.14,
              }}
            />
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

      case 'star': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.56,
                height: size * 0.56,
                borderWidth: strokeWidth,
                borderColor: color,
                borderRadius: 2,
                transform: [{ rotate: '45deg' }],
              }}
            />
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

      case 'cart': {
        const basketW = size * 0.74;
        const basketH = size * 0.44;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: basketW,
                height: basketH,
                borderWidth: strokeWidth,
                borderColor: color,
                borderRadius: 3,
                position: 'absolute',
                top: size * 0.22,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                width: basketW * 0.65,
                position: 'absolute',
                bottom: size * 0.12,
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
              <View
                style={{
                  width: size * 0.16,
                  height: size * 0.16,
                  borderRadius: (size * 0.16) / 2,
                  backgroundColor: color,
                }}
              />
            </View>
          </View>
        );
      }

      case 'clock': {
        const d = size * 0.8;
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
              }}
            >
              <View
                style={{
                  width: strokeWidth,
                  height: size * 0.25,
                  backgroundColor: color,
                  position: 'absolute',
                  top: size * 0.15,
                }}
              />
              <View
                style={{
                  width: size * 0.2,
                  height: strokeWidth,
                  backgroundColor: color,
                  position: 'absolute',
                  right: size * 0.18,
                }}
              />
            </View>
          </View>
        );
      }

      case 'fruit': {
        // Crisp rounded apple shape with leaf
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.7,
                height: size * 0.65,
                borderRadius: size * 0.32,
                borderWidth: strokeWidth,
                borderColor: color,
                position: 'absolute',
                bottom: size * 0.12,
              }}
            />
            <View
              style={{
                width: size * 0.24,
                height: size * 0.24,
                borderTopLeftRadius: size * 0.24,
                borderBottomRightRadius: size * 0.24,
                backgroundColor: color,
                position: 'absolute',
                top: size * 0.1,
                right: size * 0.26,
              }}
            />
          </View>
        );
      }

      case 'vegetable': {
        // Organic leaf shape
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.68,
                height: size * 0.68,
                borderTopLeftRadius: size * 0.68,
                borderBottomRightRadius: size * 0.68,
                borderWidth: strokeWidth,
                borderColor: color,
                transform: [{ rotate: '-45deg' }],
              }}
            />
          </View>
        );
      }

      case 'dairy': {
        // Milk bottle silhouette
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.28,
                height: size * 0.18,
                borderWidth: strokeWidth,
                borderColor: color,
                borderRadius: 2,
                position: 'absolute',
                top: size * 0.12,
              }}
            />
            <View
              style={{
                width: size * 0.55,
                height: size * 0.55,
                borderWidth: strokeWidth,
                borderColor: color,
                borderTopLeftRadius: 6,
                borderTopRightRadius: 6,
                borderRadius: 4,
                position: 'absolute',
                bottom: size * 0.14,
              }}
            />
          </View>
        );
      }

      case 'bakery': {
        // Bread loaf oval with slash marks
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.85,
                height: size * 0.5,
                borderRadius: size * 0.25,
                borderWidth: strokeWidth,
                borderColor: color,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: size * 0.14,
              }}
            >
              <View style={{ width: strokeWidth, height: size * 0.22, backgroundColor: color, transform: [{ rotate: '15deg' }] }} />
              <View style={{ width: strokeWidth, height: size * 0.22, backgroundColor: color, transform: [{ rotate: '15deg' }] }} />
            </View>
          </View>
        );
      }

      case 'snacks': {
        // Crisp cookie shape with chocolate chips
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.75,
                height: size * 0.75,
                borderRadius: (size * 0.75) / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, position: 'absolute', top: size * 0.18, left: size * 0.22 }} />
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, position: 'absolute', bottom: size * 0.2, right: size * 0.24 }} />
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, position: 'absolute', top: size * 0.32, right: size * 0.2 }} />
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
