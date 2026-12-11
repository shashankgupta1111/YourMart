import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { colors } from '../theme';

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
  | 'snacks'
  | 'bike'
  | 'bell'
  | 'refresh'
  | 'alert'
  | 'arrow-right'
  | 'arrow-left'
  | 'log-out';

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
  color = colors.neutral[800],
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
              <View
                style={{
                  width: strokeWidth,
                  height: size * 0.22,
                  backgroundColor: color,
                  transform: [{ rotate: '15deg' }],
                }}
              />
              <View
                style={{
                  width: strokeWidth,
                  height: size * 0.22,
                  backgroundColor: color,
                  transform: [{ rotate: '15deg' }],
                }}
              />
            </View>
          </View>
        );
      }

      case 'snacks': {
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
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: color,
                  position: 'absolute',
                  top: size * 0.18,
                  left: size * 0.22,
                }}
              />
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: color,
                  position: 'absolute',
                  bottom: size * 0.2,
                  right: size * 0.24,
                }}
              />
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: color,
                  position: 'absolute',
                  top: size * 0.32,
                  right: size * 0.2,
                }}
              />
            </View>
          </View>
        );
      }

      case 'bike': {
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
                left: size * 0.08,
                bottom: size * 0.18,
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
                right: size * 0.08,
                bottom: size * 0.18,
              }}
            />
            <View
              style={{
                width: size * 0.44,
                height: size * 0.26,
                borderTopWidth: strokeWidth,
                borderRightWidth: strokeWidth,
                borderColor: color,
                transform: [{ skewX: '-16deg' }],
                position: 'absolute',
                top: size * 0.24,
              }}
            />
          </View>
        );
      }

      case 'bell': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.56,
                height: size * 0.58,
                borderTopLeftRadius: size * 0.28,
                borderTopRightRadius: size * 0.28,
                borderWidth: strokeWidth,
                borderColor: color,
                position: 'absolute',
                top: size * 0.14,
              }}
            />
            <View
              style={{
                width: size * 0.72,
                height: strokeWidth,
                backgroundColor: color,
                position: 'absolute',
                bottom: size * 0.22,
              }}
            />
            <View
              style={{
                width: size * 0.18,
                height: size * 0.12,
                borderBottomLeftRadius: size * 0.09,
                borderBottomRightRadius: size * 0.09,
                backgroundColor: color,
                position: 'absolute',
                bottom: size * 0.1,
              }}
            />
          </View>
        );
      }

      case 'refresh': {
        const d = size * 0.7;
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: d,
                height: d,
                borderRadius: d / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                borderTopColor: 'transparent',
              }}
            />
          </View>
        );
      }

      case 'alert': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.78,
                height: size * 0.78,
                borderRadius: (size * 0.78) / 2,
                borderWidth: strokeWidth,
                borderColor: color,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: strokeWidth,
                  height: size * 0.26,
                  backgroundColor: color,
                  marginBottom: 2,
                }}
              />
              <View
                style={{
                  width: strokeWidth,
                  height: strokeWidth,
                  borderRadius: strokeWidth / 2,
                  backgroundColor: color,
                }}
              />
            </View>
          </View>
        );
      }

      case 'arrow-right': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.56,
                height: strokeWidth,
                backgroundColor: color,
              }}
            />
            <View
              style={{
                width: size * 0.34,
                height: size * 0.34,
                borderTopWidth: strokeWidth,
                borderRightWidth: strokeWidth,
                borderColor: color,
                transform: [{ rotate: '45deg' }],
                position: 'absolute',
                right: size * 0.22,
              }}
            />
          </View>
        );
      }

      case 'arrow-left': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.56,
                height: strokeWidth,
                backgroundColor: color,
              }}
            />
            <View
              style={{
                width: size * 0.34,
                height: size * 0.34,
                borderBottomWidth: strokeWidth,
                borderLeftWidth: strokeWidth,
                borderColor: color,
                transform: [{ rotate: '45deg' }],
                position: 'absolute',
                left: size * 0.22,
              }}
            />
          </View>
        );
      }

      case 'log-out': {
        return (
          <View style={[styles.center, { width: size, height: size }]}>
            <View
              style={{
                width: size * 0.48,
                height: size * 0.72,
                borderWidth: strokeWidth,
                borderRightWidth: 0,
                borderColor: color,
                borderTopLeftRadius: 3,
                borderBottomLeftRadius: 3,
                position: 'absolute',
                left: size * 0.14,
              }}
            />
            <View
              style={{
                width: size * 0.42,
                height: strokeWidth,
                backgroundColor: color,
                position: 'absolute',
                right: size * 0.16,
              }}
            />
            <View
              style={{
                width: size * 0.24,
                height: size * 0.24,
                borderTopWidth: strokeWidth,
                borderRightWidth: strokeWidth,
                borderColor: color,
                transform: [{ rotate: '45deg' }],
                position: 'absolute',
                right: size * 0.18,
              }}
            />
          </View>
        );
      }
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
