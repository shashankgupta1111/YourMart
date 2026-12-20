import React, { useState } from 'react';
import {
  Image,
  ImageResizeMode,
  ImageStyle,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { colors } from '../theme';
import { resolveAssetUrl } from '../utils/assetUrl';
import { Icon, IconName } from './Icon';

export interface RemoteImageProps {
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  fallbackIcon?: IconName;
  fallbackIconSize?: number;
  fallbackIconColor?: string;
  fallbackBackgroundColor?: string;
}

export const RemoteImage: React.FC<RemoteImageProps> = ({
  uri,
  style,
  imageStyle,
  resizeMode = 'contain',
  fallbackIcon = 'package',
  fallbackIconSize = 26,
  fallbackIconColor = colors.brand[600],
  fallbackBackgroundColor = colors.brand[50],
}) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveAssetUrl(uri);

  if (!resolved || failed) {
    return (
      <View
        style={[
          styles.fallback,
          { backgroundColor: fallbackBackgroundColor },
          style,
        ]}
      >
        <Icon
          name={fallbackIcon}
          size={fallbackIconSize}
          color={fallbackIconColor}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <Image
        source={{ uri: resolved }}
        style={[styles.image, imageStyle]}
        resizeMode={resizeMode}
        onError={() => setFailed(true)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
