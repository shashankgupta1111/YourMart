import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  buildTileGrid,
  detectCurrentLocation,
  GeoCoordinate,
  panCoordinateByPixels,
  PlaceSearchResult,
  ResolvedAddress,
  reverseGeocodeCoordinate,
  searchPlacesByQuery,
} from '../services/geocoding';
import { colors, radii, spacing, theme, typography } from '../theme';
import { Icon } from './Icon';

const DEFAULT_ZOOM = 16;
const MIN_ZOOM = 12;
const MAX_ZOOM = 18;
const TILE_SIZE = 256;

async function ensureAndroidLocationPermission(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    if (!PermissionsAndroid) {
      return;
    }
    const fine = PermissionsAndroid.PERMISSIONS?.ACCESS_FINE_LOCATION;
    const coarse = PermissionsAndroid.PERMISSIONS?.ACCESS_COARSE_LOCATION;
    if (typeof PermissionsAndroid.requestMultiple === 'function' && fine && coarse) {
      await PermissionsAndroid.requestMultiple([fine, coarse]);
      return;
    }
    if (typeof PermissionsAndroid.request === 'function' && fine) {
      await PermissionsAndroid.request(fine);
    }
  } catch {
    // Ignore permission prompt failures; network fallback will still locate the user
  }
}

export interface MapPreviewCardProps {
  coordinate: GeoCoordinate;
  areaTitle?: string;
  addressSummary?: string;
  onPressPick: () => void;
  testID?: string;
}

export function MapPreviewCard({
  coordinate,
  areaTitle,
  addressSummary,
  onPressPick,
  testID,
}: MapPreviewCardProps) {
  const [size, setSize] = useState({ width: 320, height: 150 });

  const tiles = useMemo(
    () => buildTileGrid(coordinate, 15, size.width, size.height, 1),
    [coordinate, size.height, size.width],
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setSize({ width, height });
    }
  };

  return (
    <TouchableOpacity
      style={styles.previewCard}
      activeOpacity={0.92}
      onPress={onPressPick}
      testID={testID ?? 'address-map-preview-card'}
    >
      <View style={styles.previewMapViewport} onLayout={handleLayout}>
        {tiles.map((tile) => (
          <Image
            key={tile.key}
            source={{ uri: tile.url }}
            fadeDuration={0}
            style={[styles.tileImage, { left: tile.left, top: tile.top }]}
          />
        ))}

        <View pointerEvents="none" style={styles.previewPinAnchor}>
          <View style={styles.miniPinHead}>
            <Icon name="pin" size={14} color="#ffffff" />
          </View>
          <View style={styles.miniPinStem} />
          <View style={styles.miniPinShadow} />
        </View>

        <View style={styles.previewChangePill}>
          <Icon name="navigation" size={12} color={colors.brand[600]} />
          <Text style={styles.previewChangeText}>Adjust Pin on Map</Text>
        </View>
      </View>

      <View style={styles.previewFooter}>
        <View style={styles.previewFooterLeft}>
          <View style={styles.previewPinBadge}>
            <Icon name="pin" size={14} color={colors.brand[600]} />
          </View>
          <View style={styles.previewCopy}>
            <Text style={styles.previewTitle} numberOfLines={1}>
              {areaTitle || 'Pinned Delivery Location'}
            </Text>
            <Text style={styles.previewSubtitle} numberOfLines={1}>
              {addressSummary ||
                `${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(5)}`}
            </Text>
          </View>
        </View>
        <Text style={styles.previewActionLink}>Change</Text>
      </View>
    </TouchableOpacity>
  );
}

export interface MapAddressPickerModalProps {
  visible: boolean;
  initialCoordinate: GeoCoordinate;
  autoLocateOnOpen?: boolean;
  onClose: () => void;
  onConfirm: (resolved: ResolvedAddress) => void;
}

export function MapAddressPickerModal({
  visible,
  initialCoordinate,
  autoLocateOnOpen = true,
  onClose,
  onConfirm,
}: MapAddressPickerModalProps) {
  const insets = useSafeAreaInsets();
  const [center, setCenter] = useState<GeoCoordinate>(initialCoordinate);
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [viewport, setViewport] = useState({ width: 390, height: 520 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [resolvedAddress, setResolvedAddress] = useState<ResolvedAddress | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const pinLiftAnim = useRef(new Animated.Value(0)).current;
  const centerRef = useRef<GeoCoordinate>(center);
  const zoomRef = useRef<number>(zoom);
  const skipNextReverseRef = useRef(false);

  useEffect(() => {
    centerRef.current = center;
  }, [center]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const locateControllerRef = useRef<AbortController | null>(null);
  const wasVisibleRef = useRef(false);

  const runLocateMe = useCallback(async (isAutoOnOpen = false) => {
    locateControllerRef.current?.abort();
    const controller = new AbortController();
    locateControllerRef.current = controller;

    setLocating(true);
    if (!isAutoOnOpen) {
      setStatusMessage('Detecting your current location...');
    }

    await ensureAndroidLocationPermission();
    const detected = await detectCurrentLocation(controller.signal);

    if (controller.signal.aborted) {
      return;
    }

    setLocating(false);

    if (detected) {
      setCenter(detected.coordinate);
      setZoom(detected.source === 'gps' ? 17 : 15);
      setStatusMessage(
        detected.source === 'gps'
          ? null
          : 'Centered near your current area — drag the map to fine-tune your exact door pin.',
      );
      return;
    }

    if (!isAutoOnOpen) {
      setStatusMessage(
        'Could not detect current location automatically. Search or drag the map to drop your pin.',
      );
    }
  }, []);

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      wasVisibleRef.current = true;
      setCenter({
        latitude: initialCoordinate.latitude,
        longitude: initialCoordinate.longitude,
      });
      setZoom(DEFAULT_ZOOM);
      setDragOffset({ x: 0, y: 0 });
      setSearchQuery('');
      setSearchResults([]);
      setStatusMessage(null);
      setResolvedAddress(null);
      if (autoLocateOnOpen) {
        void runLocateMe(true);
      }
    } else if (!visible && wasVisibleRef.current) {
      wasVisibleRef.current = false;
      locateControllerRef.current?.abort();
    }
  }, [
    autoLocateOnOpen,
    initialCoordinate.latitude,
    initialCoordinate.longitude,
    runLocateMe,
    visible,
  ]);

  useEffect(() => {
    Animated.spring(pinLiftAnim, {
      toValue: isDragging ? 1 : 0,
      useNativeDriver: true,
      speed: 24,
      bounciness: 7,
    }).start();
  }, [isDragging, pinLiftAnim]);

  // Debounced reverse geocoding when center changes
  useEffect(() => {
    if (!visible) {
      return undefined;
    }

    if (skipNextReverseRef.current) {
      skipNextReverseRef.current = false;
      return undefined;
    }

    const controller = new AbortController();
    setGeocoding(true);

    const timer = setTimeout(() => {
      void reverseGeocodeCoordinate(center, controller.signal)
        .then((result) => {
          setResolvedAddress(result);
          setGeocoding(false);
        })
        .catch(() => {
          if (controller.signal.aborted) {
            return;
          }
          setResolvedAddress({
            displayName: `${center.latitude.toFixed(5)}, ${center.longitude.toFixed(5)}`,
            areaTitle: 'Pinned Location',
            street: '',
            landmark: '',
            city: '',
            state: '',
            postalCode: '',
            latitude: center.latitude,
            longitude: center.longitude,
          });
          setStatusMessage('Map pin updated. You can fine-tune flat/street details next.');
          setGeocoding(false);
        });
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [center, visible]);

  // Debounced forward place search
  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      setSearchResults([]);
      setSearching(false);
      return undefined;
    }

    const controller = new AbortController();
    setSearching(true);

    const timer = setTimeout(() => {
      void searchPlacesByQuery(trimmed, controller.signal)
        .then((results) => {
          setSearchResults(results);
          setSearching(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSearchResults([]);
            setSearching(false);
          }
        });
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, visible]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 2 || Math.abs(gesture.dy) > 2,
        onPanResponderGrant: () => {
          setIsDragging(true);
          setSearchResults([]);
          setStatusMessage(null);
        },
        onPanResponderMove: (_evt, gesture) => {
          setDragOffset({ x: gesture.dx, y: gesture.dy });
        },
        onPanResponderRelease: (_evt, gesture) => {
          setDragOffset({ x: 0, y: 0 });
          setIsDragging(false);
          if (Math.abs(gesture.dx) <= 1 && Math.abs(gesture.dy) <= 1) {
            return;
          }
          const nextCoord = panCoordinateByPixels(
            centerRef.current,
            gesture.dx,
            gesture.dy,
            zoomRef.current,
          );
          setCenter(nextCoord);
        },
        onPanResponderTerminate: () => {
          setDragOffset({ x: 0, y: 0 });
          setIsDragging(false);
        },
      }),
    [],
  );

  const handleViewportLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setViewport({ width, height });
    }
  };

  const handleSelectSearchResult = useCallback((item: PlaceSearchResult) => {
    skipNextReverseRef.current = true;
    setCenter({ latitude: item.latitude, longitude: item.longitude });
    setResolvedAddress({
      ...item.address,
      latitude: item.latitude,
      longitude: item.longitude,
    });
    setSearchQuery(item.title);
    setSearchResults([]);
    setStatusMessage(null);
    setZoom((prev) => Math.max(prev, 16));
  }, []);

  const handleLocateMe = useCallback(() => {
    void runLocateMe(false);
  }, [runLocateMe]);

  const handleConfirm = () => {
    const base: ResolvedAddress = resolvedAddress ?? {
      displayName: `${center.latitude.toFixed(5)}, ${center.longitude.toFixed(5)}`,
      areaTitle: 'Pinned Location',
      street: '',
      landmark: '',
      city: '',
      state: '',
      postalCode: '',
      latitude: center.latitude,
      longitude: center.longitude,
    };
    onConfirm({
      ...base,
      latitude: center.latitude,
      longitude: center.longitude,
    });
  };

  const tiles = useMemo(
    () => buildTileGrid(center, zoom, viewport.width, viewport.height, 2),
    [center, viewport.height, viewport.width, zoom],
  );

  const pinTranslateY = pinLiftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -14],
  });

  const shadowScale = pinLiftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.55],
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.modalScreen} testID="map-address-picker-modal">
        {/* Interactive Map Area */}
        <View style={styles.mapContainer} onLayout={handleViewportLayout}>
          <View style={styles.mapGestureLayer} {...panResponder.panHandlers}>
            <View
              style={[
                styles.tileLayer,
                {
                  transform: [{ translateX: dragOffset.x }, { translateY: dragOffset.y }],
                },
              ]}
            >
              {tiles.map((tile) => (
                <Image
                  key={tile.key}
                  source={{ uri: tile.url }}
                  fadeDuration={0}
                  style={[styles.tileImage, { left: tile.left, top: tile.top }]}
                />
              ))}
            </View>
          </View>

          {/* Center Fixed Pin — ground contact point mathematically anchored at exact (50%, 50%) */}
          <View pointerEvents="none" style={styles.centerPinAnchor}>
            <Animated.View
              style={[styles.pinGroundShadow, { transform: [{ scale: shadowScale }] }]}
            />
            <View style={styles.pinStackAboveGround}>
              <View style={styles.pinTooltip}>
                <Text style={styles.pinTooltipText}>
                  {isDragging ? 'Move map to adjust pin' : 'Order will be delivered here'}
                </Text>
                <View style={styles.pinTooltipArrow} />
              </View>

              <Animated.View
                style={[styles.pinBodyWrapper, { transform: [{ translateY: pinTranslateY }] }]}
              >
                <View style={styles.pinHead}>
                  <Icon name="pin" size={20} color="#ffffff" />
                </View>
                <View style={styles.pinStem} />
              </Animated.View>
            </View>
          </View>

          {/* Top Floating Search Bar */}
          <View
            style={[
              styles.topOverlay,
              { paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 48 : 16) },
            ]}
          >
            <View style={styles.searchRow}>
              <TouchableOpacity
                style={styles.backCircleBtn}
                onPress={onClose}
                testID="map-picker-close-button"
              >
                <Icon name="arrow-left" size={18} color={colors.neutral[900]} />
              </TouchableOpacity>

              <View style={styles.searchInputWrap}>
                <Icon name="search" size={16} color={colors.brand[600]} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search area, street, landmark..."
                  placeholderTextColor={colors.neutral[400]}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  returnKeyType="search"
                  testID="map-picker-search-input"
                />
                {searching ? (
                  <ActivityIndicator size="small" color={colors.brand[600]} />
                ) : searchQuery.length > 0 ? (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Text style={styles.clearText}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {searchResults.length > 0 ? (
              <ScrollView
                style={styles.resultsCard}
                keyboardShouldPersistTaps="handled"
                testID="map-picker-search-results"
              >
                {searchResults.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.resultRow}
                    onPress={() => handleSelectSearchResult(item)}
                  >
                    <View style={styles.resultIconWrap}>
                      <Icon name="pin" size={15} color={colors.brand[600]} />
                    </View>
                    <View style={styles.resultTextWrap}>
                      <Text style={styles.resultTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.resultSubtitle} numberOfLines={2}>
                        {item.subtitle}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
          </View>

          {/* Right Map Controls (Zoom + Locate Me) */}
          <View style={styles.mapControls}>
            <TouchableOpacity
              style={styles.controlBtn}
              onPress={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
              testID="map-picker-zoom-in"
            >
              <Text style={styles.controlBtnText}>+</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.controlBtn}
              onPress={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
              testID="map-picker-zoom-out"
            >
              <Text style={styles.controlBtnText}>−</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.controlBtn, styles.locateBtn]}
              onPress={handleLocateMe}
              disabled={locating}
              testID="map-picker-locate-me"
            >
              {locating ? (
                <ActivityIndicator size="small" color={colors.brand[600]} />
              ) : (
                <Icon name="navigation" size={17} color={colors.brand[600]} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Swiggy-Style Bottom Confirmation Sheet */}
        <View style={[styles.bottomSheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetEyebrow}>SELECT DELIVERY LOCATION</Text>

          <View style={styles.resolvedRow}>
            <View style={styles.resolvedPinBox}>
              <Icon name="pin" size={18} color={colors.brand[600]} />
            </View>
            <View style={styles.resolvedCopy}>
              <View style={styles.resolvedHeaderRow}>
                <Text style={styles.resolvedTitle} numberOfLines={1}>
                  {locating
                    ? 'Locating you...'
                    : geocoding
                      ? 'Fetching address...'
                      : resolvedAddress?.areaTitle || 'Pinned Location'}
                </Text>
                {locating || geocoding ? (
                  <ActivityIndicator size="small" color={colors.brand[600]} />
                ) : null}
              </View>
              <Text style={styles.resolvedSubtitle} numberOfLines={2}>
                {resolvedAddress?.displayName ||
                  `${center.latitude.toFixed(5)}, ${center.longitude.toFixed(5)}`}
              </Text>
              <Text style={styles.coordChip}>
                GPS: {center.latitude.toFixed(5)}, {center.longitude.toFixed(5)}
              </Text>
            </View>
          </View>

          {statusMessage ? <Text style={styles.statusHint}>{statusMessage}</Text> : null}

          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={handleConfirm}
            activeOpacity={0.9}
            testID="map-picker-confirm-button"
          >
            <Text style={styles.confirmBtnText}>Confirm Location</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Inline Preview Card
  previewCard: {
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: '#ffffff',
    overflow: 'hidden',
    ...theme.shadow.card,
  },
  previewMapViewport: {
    height: 148,
    backgroundColor: '#eceae4',
    overflow: 'hidden',
    position: 'relative',
  },
  tileLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  tileImage: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  previewPinAnchor: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginLeft: -15,
    marginTop: -38,
    alignItems: 'center',
  },
  miniPinHead: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  miniPinStem: {
    width: 3,
    height: 8,
    backgroundColor: colors.brand[700],
    marginTop: -2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  miniPinShadow: {
    width: 12,
    height: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(23, 26, 41, 0.28)',
    marginTop: 1,
  },
  previewChangePill: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.brand[200],
    ...theme.shadow.card,
  },
  previewChangeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[600],
  },
  previewFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.brand[50],
    gap: spacing.sm,
  },
  previewFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  previewPinBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.brand[200],
  },
  previewCopy: {
    flex: 1,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  previewSubtitle: {
    fontSize: 11,
    color: colors.neutral[600],
    marginTop: 1,
  },
  previewActionLink: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.brand[600],
  },

  // Fullscreen Modal Picker
  modalScreen: {
    flex: 1,
    backgroundColor: '#eceae4',
  },
  mapContainer: {
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  mapGestureLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  centerPinAnchor: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  pinStackAboveGround: {
    position: 'absolute',
    bottom: 0,
    width: 240,
    alignItems: 'center',
  },
  pinTooltip: {
    backgroundColor: colors.neutral[800],
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 8,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  pinTooltipText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  pinTooltipArrow: {
    position: 'absolute',
    bottom: -5,
    width: 10,
    height: 10,
    backgroundColor: colors.neutral[800],
    transform: [{ rotate: '45deg' }],
  },
  pinBodyWrapper: {
    alignItems: 'center',
  },
  pinHead: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#ffffff',
    shadowColor: colors.brand[900],
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  pinStem: {
    width: 4,
    height: 12,
    backgroundColor: colors.brand[700],
    marginTop: -2,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  pinGroundShadow: {
    width: 18,
    height: 6,
    borderRadius: 9,
    backgroundColor: 'rgba(23, 26, 41, 0.3)',
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    zIndex: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.card,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.card,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    padding: 0,
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand[600],
  },
  resultsCard: {
    marginTop: 8,
    maxHeight: 220,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.elevated,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  resultIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  resultTextWrap: {
    flex: 1,
  },
  resultTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  resultSubtitle: {
    fontSize: 11,
    color: colors.neutral[500],
    marginTop: 2,
    lineHeight: 16,
  },
  mapControls: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.lg,
    gap: 10,
    zIndex: 5,
  },
  controlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 5,
  },
  locateBtn: {
    borderColor: colors.brand[200],
  },
  controlBtnText: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.neutral[800],
    lineHeight: 24,
  },
  bottomSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: colors.neutral[200],
    shadowColor: colors.neutral[900],
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 16,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.neutral[300],
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.neutral[500],
    marginBottom: 10,
  },
  resolvedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  resolvedPinBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  resolvedCopy: {
    flex: 1,
    gap: 3,
  },
  resolvedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resolvedTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.neutral[900],
    flexShrink: 1,
  },
  resolvedSubtitle: {
    fontSize: 12,
    color: colors.neutral[600],
    lineHeight: 17,
  },
  coordChip: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.neutral[400],
    marginTop: 2,
  },
  statusHint: {
    fontSize: 11,
    color: colors.neutral[500],
    marginBottom: 10,
  },
  confirmBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
