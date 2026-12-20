import React from 'react';
import {
  Image,
  ImageSourcePropType,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { colors } from '../theme';

import homeIcon from '../assets/icons/home.png';
import packageIcon from '../assets/icons/package.png';
import userIcon from '../assets/icons/user.png';
import dashboardIcon from '../assets/icons/dashboard.png';
import zapIcon from '../assets/icons/zap.png';
import cardIcon from '../assets/icons/card.png';
import settingsIcon from '../assets/icons/settings.png';
import navigationIcon from '../assets/icons/navigation.png';
import walletIcon from '../assets/icons/wallet.png';
import searchIcon from '../assets/icons/search.png';
import pinIcon from '../assets/icons/pin.png';
import checkIcon from '../assets/icons/check.png';
import starIcon from '../assets/icons/star.png';
import shieldIcon from '../assets/icons/shield.png';
import cartIcon from '../assets/icons/cart.png';
import phoneIcon from '../assets/icons/phone.png';
import storeIcon from '../assets/icons/store.png';
import clockIcon from '../assets/icons/clock.png';
import fruitIcon from '../assets/icons/fruit.png';
import vegetableIcon from '../assets/icons/vegetable.png';
import dairyIcon from '../assets/icons/dairy.png';
import bakeryIcon from '../assets/icons/bakery.png';
import snacksIcon from '../assets/icons/snacks.png';
import bikeIcon from '../assets/icons/bike.png';
import bellIcon from '../assets/icons/bell.png';
import refreshIcon from '../assets/icons/refresh.png';
import alertIcon from '../assets/icons/alert.png';
import arrowRightIcon from '../assets/icons/arrow-right.png';
import arrowLeftIcon from '../assets/icons/arrow-left.png';
import logOutIcon from '../assets/icons/log-out.png';

import groceryBagIllustration from '../assets/illustrations/grocery-bag.png';
import deliveryScooterIllustration from '../assets/illustrations/delivery-scooter.png';
import shopFrontIllustration from '../assets/illustrations/shop-front.png';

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

const ICON_SOURCES: Record<IconName, ImageSourcePropType> = {
  home: homeIcon,
  package: packageIcon,
  user: userIcon,
  dashboard: dashboardIcon,
  zap: zapIcon,
  card: cardIcon,
  settings: settingsIcon,
  navigation: navigationIcon,
  wallet: walletIcon,
  search: searchIcon,
  pin: pinIcon,
  check: checkIcon,
  star: starIcon,
  shield: shieldIcon,
  cart: cartIcon,
  phone: phoneIcon,
  store: storeIcon,
  clock: clockIcon,
  fruit: fruitIcon,
  vegetable: vegetableIcon,
  dairy: dairyIcon,
  bakery: bakeryIcon,
  snacks: snacksIcon,
  bike: bikeIcon,
  bell: bellIcon,
  refresh: refreshIcon,
  alert: alertIcon,
  'arrow-right': arrowRightIcon,
  'arrow-left': arrowLeftIcon,
  'log-out': logOutIcon,
};

export const ILLUSTRATIONS = {
  groceryBag: groceryBagIllustration,
  deliveryScooter: deliveryScooterIllustration,
  shopFront: shopFrontIllustration,
} as const;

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
  style,
}) => {
  const source = ICON_SOURCES[name];

  return (
    <View style={[styles.wrapper, { width: size, height: size }, style]}>
      <Image
        source={source}
        style={{ width: size, height: size, tintColor: color }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
