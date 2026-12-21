import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { OrderStatus } from '@yourmart/shared-types';
import { Icon } from '../../../components';
import {
  buildTileGrid,
  GeoCoordinate,
  latLngToWorldPixel,
} from '../../../services/geocoding';
import { colors, radii, spacing, theme, typography } from '../../../theme';

export interface LiveRiderCoordinate extends GeoCoordinate {
  heading?: number | null;
  updatedAt?: string;
}

export interface LiveTrackingMapProps {
  orderStatus: OrderStatus;
  shopName?: string;
  shopCoordinate: GeoCoordinate | null;
  customerCoordinate: GeoCoordinate | null;
  riderCoordinate: LiveRiderCoordinate | null;
  trailCoordinates?: GeoCoordinate[];
  etaMinutes?: number | null;
  distanceRemainingKm?: number | null;
  riderName?: string | null;
  riderVehicle?: string | null;
  riderRating?: number | null;
}

const DEFAULT_WIDTH = 330;
const DEFAULT_HEIGHT = 210;
const AVERAGE_URBAN_SPEED_KMH = 20;

export function haversineDistanceKm(a: GeoCoordinate, b: GeoCoordinate): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * sinDLng * sinDLng;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 100) / 100;
}

export function computeLiveEtaMinutes(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return 1;
  }
  return Math.max(1, Math.round((distanceKm / AVERAGE_URBAN_SPEED_KMH) * 60 + 2));
}

function computeAutoViewport(
  points: GeoCoordinate[],
  viewportWidth: number,
  viewportHeight: number,
): { center: GeoCoordinate; zoom: number } {
  const firstPoint = points[0];
  if (!firstPoint) {
    return { center: { latitude: 12.9716, longitude: 77.5946 }, zoom: 14 };
  }
  if (points.length === 1) {
    return { center: firstPoint, zoom: 15 };
  }

  let minLat = firstPoint.latitude;
  let maxLat = firstPoint.latitude;
  let minLng = firstPoint.longitude;
  let maxLng = firstPoint.longitude;
  for (const pt of points) {
    minLat = Math.min(minLat, pt.latitude);
    maxLat = Math.max(maxLat, pt.latitude);
    minLng = Math.min(minLng, pt.longitude);
    maxLng = Math.max(maxLng, pt.longitude);
  }

  const center: GeoCoordinate = {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
  };

  for (let z = 16; z >= 11; z -= 1) {
    const tl = latLngToWorldPixel(maxLat, minLng, z);
    const br = latLngToWorldPixel(minLat, maxLng, z);
    const spanX = Math.abs(br.x - tl.x);
    const spanY = Math.abs(br.y - tl.y);
    if (spanX <= viewportWidth * 0.68 && spanY <= viewportHeight * 0.62) {
      return { center, zoom: z };
    }
  }

  return { center, zoom: 11 };
}

function projectToViewport(
  coord: GeoCoordinate,
  center: GeoCoordinate,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number,
): { x: number; y: number } {
  const centerWorld = latLngToWorldPixel(center.latitude, center.longitude, zoom);
  const ptWorld = latLngToWorldPixel(coord.latitude, coord.longitude, zoom);
  return {
    x: viewportWidth / 2 + (ptWorld.x - centerWorld.x),
    y: viewportHeight / 2 + (ptWorld.y - centerWorld.y),
  };
}

function PolylineSegment({
  from,
  to,
  color,
  thickness = 3,
  opacity = 0.9,
}: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  color: string;
  thickness?: number;
  opacity?: number;
}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length < 1) {
    return null;
  }
  const angleRad = Math.atan2(dy, dx);
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: midX - length / 2,
        top: midY - thickness / 2,
        width: length,
        height: thickness,
        borderRadius: thickness / 2,
        backgroundColor: color,
        opacity,
        transform: [{ rotate: `${angleRad}rad` }],
      }}
    />
  );
}

export function LiveTrackingMap({
  orderStatus,
  shopName,
  shopCoordinate,
  customerCoordinate,
  riderCoordinate,
  trailCoordinates = [],
  etaMinutes,
  distanceRemainingKm,
  riderName,
  riderVehicle,
  riderRating,
}: LiveTrackingMapProps) {
  const [size, setSize] = useState({ width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT });
  const [zoomOffset, setZoomOffset] = useState(0);
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!riderCoordinate) {
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulseAnim, riderCoordinate]);

  const points = useMemo(() => {
    const list: GeoCoordinate[] = [];
    if (shopCoordinate) list.push(shopCoordinate);
    if (customerCoordinate) list.push(customerCoordinate);
    if (riderCoordinate) list.push(riderCoordinate);
    return list;
  }, [shopCoordinate, customerCoordinate, riderCoordinate]);

  const viewport = useMemo(() => {
    const base = computeAutoViewport(points, size.width, size.height);
    const zoom = Math.max(11, Math.min(18, base.zoom + zoomOffset));
    return { center: base.center, zoom };
  }, [points, size.height, size.width, zoomOffset]);

  const tiles = useMemo(
    () => buildTileGrid(viewport.center, viewport.zoom, size.width, size.height, 2),
    [viewport.center, viewport.zoom, size.width, size.height],
  );

  const shopPx = useMemo(
    () =>
      shopCoordinate
        ? projectToViewport(shopCoordinate, viewport.center, viewport.zoom, size.width, size.height)
        : null,
    [shopCoordinate, viewport.center, viewport.zoom, size.width, size.height],
  );

  const customerPx = useMemo(
    () =>
      customerCoordinate
        ? projectToViewport(
            customerCoordinate,
            viewport.center,
            viewport.zoom,
            size.width,
            size.height,
          )
        : null,
    [customerCoordinate, viewport.center, viewport.zoom, size.width, size.height],
  );

  const riderPx = useMemo(
    () =>
      riderCoordinate
        ? projectToViewport(riderCoordinate, viewport.center, viewport.zoom, size.width, size.height)
        : null,
    [riderCoordinate, viewport.center, viewport.zoom, size.width, size.height],
  );

  const trailPx = useMemo(
    () =>
      trailCoordinates.map((pt) =>
        projectToViewport(pt, viewport.center, viewport.zoom, size.width, size.height),
      ),
    [trailCoordinates, viewport.center, viewport.zoom, size.width, size.height],
  );

  const isOutForDelivery =
    orderStatus === OrderStatus.PICKED_UP || orderStatus === OrderStatus.OUT_FOR_DELIVERY;

  const computedDistanceKm = useMemo(() => {
    if (typeof distanceRemainingKm === 'number' && Number.isFinite(distanceRemainingKm)) {
      return distanceRemainingKm;
    }
    const target = isOutForDelivery ? customerCoordinate : shopCoordinate;
    if (riderCoordinate && target) {
      return haversineDistanceKm(riderCoordinate, target);
    }
    if (shopCoordinate && customerCoordinate) {
      return haversineDistanceKm(shopCoordinate, customerCoordinate);
    }
    return null;
  }, [distanceRemainingKm, isOutForDelivery, customerCoordinate, shopCoordinate, riderCoordinate]);

  const computedEtaMinutes = useMemo(() => {
    if (typeof etaMinutes === 'number' && Number.isFinite(etaMinutes)) {
      return etaMinutes;
    }
    if (computedDistanceKm !== null) {
      return computeLiveEtaMinutes(computedDistanceKm);
    }
    return null;
  }, [etaMinutes, computedDistanceKm]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setSize({ width, height });
    }
  };

  if (points.length === 0) {
    return null;
  }

  const activeTargetPx = isOutForDelivery ? customerPx : shopPx;

  return (
    <View style={styles.card} testID="live-tracking-map-card">
      <View style={styles.headerRow}>
        <View style={styles.liveBadge}>
          <View style={[styles.liveDot, !riderCoordinate && styles.liveDotMuted]} />
          <Text style={styles.liveBadgeText}>
            {riderCoordinate ? 'LIVE TRACKING' : 'ROUTE PREVIEW'}
          </Text>
        </View>
        {computedEtaMinutes !== null ? (
          <View style={styles.etaPill} testID="live-tracking-eta-pill">
            <Icon name="clock" size={12} color={colors.brand[700]} />
            <Text style={styles.etaPillText}>
              ~{computedEtaMinutes} min
              {computedDistanceKm !== null ? ` • ${computedDistanceKm.toFixed(1)} km` : ''}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.mapViewport} onLayout={handleLayout} testID="live-tracking-map-viewport">
        {tiles.map((tile) => (
          <Image
            key={tile.key}
            source={{ uri: tile.url }}
            fadeDuration={0}
            style={[styles.tileImage, { left: tile.left, top: tile.top }]}
          />
        ))}

        {/* Base Shop -> Customer route line */}
        {shopPx && customerPx ? (
          <PolylineSegment
            from={shopPx}
            to={customerPx}
            color={colors.neutral[500]}
            thickness={2.5}
            opacity={0.55}
          />
        ) : null}

        {/* Recent rider breadcrumb trail */}
        {trailPx.length >= 2
          ? trailPx.slice(0, -1).map((pt, idx) => {
              const nextPt = trailPx[idx + 1];
              if (!nextPt) return null;
              return (
                <PolylineSegment
                  key={`trail-${idx}`}
                  from={pt}
                  to={nextPt}
                  color={colors.brand[400]}
                  thickness={3}
                  opacity={0.7}
                />
              );
            })
          : null}

        {/* Active Rider -> Destination highlighted route */}
        {riderPx && activeTargetPx ? (
          <PolylineSegment
            from={riderPx}
            to={activeTargetPx}
            color={colors.brand[600]}
            thickness={3.5}
            opacity={0.95}
          />
        ) : null}

        {/* Shop Marker */}
        {shopPx ? (
          <View
            pointerEvents="none"
            style={[styles.markerWrap, { left: shopPx.x - 16, top: shopPx.y - 16 }]}
            testID="map-marker-shop"
          >
            <View style={[styles.markerCircle, styles.shopMarker]}>
              <Icon name="store" size={14} color="#ffffff" />
            </View>
            <Text style={styles.markerLabel} numberOfLines={1}>
              {shopName || 'Shop'}
            </Text>
          </View>
        ) : null}

        {/* Customer Marker */}
        {customerPx ? (
          <View
            pointerEvents="none"
            style={[styles.markerWrap, { left: customerPx.x - 16, top: customerPx.y - 16 }]}
            testID="map-marker-customer"
          >
            <View style={[styles.markerCircle, styles.customerMarker]}>
              <Icon name="pin" size={14} color="#ffffff" />
            </View>
            <Text style={styles.markerLabel}>You</Text>
          </View>
        ) : null}

        {/* Animated Rider Marker */}
        {riderPx ? (
          <View
            pointerEvents="none"
            style={[styles.riderAnchor, { left: riderPx.x - 20, top: riderPx.y - 20 }]}
            testID="map-marker-rider"
          >
            <Animated.View
              style={[
                styles.riderPulse,
                {
                  transform: [
                    {
                      scale: pulseAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, 1.65],
                      }),
                    },
                  ],
                  opacity: pulseAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.45, 0],
                  }),
                },
              ]}
            />
            <View style={styles.riderBadge}>
              <Icon name="bike" size={16} color="#ffffff" />
            </View>
          </View>
        ) : null}

        {/* Zoom Controls */}
        <View style={styles.zoomControls}>
          <TouchableOpacity
            style={styles.zoomBtn}
            onPress={() => setZoomOffset((z) => Math.min(3, z + 1))}
            accessibilityLabel="Zoom in"
          >
            <Text style={styles.zoomBtnText}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.zoomBtn}
            onPress={() => setZoomOffset((z) => Math.max(-2, z - 1))}
            accessibilityLabel="Zoom out"
          >
            <Text style={styles.zoomBtnText}>−</Text>
          </TouchableOpacity>
          {zoomOffset !== 0 ? (
            <TouchableOpacity
              style={styles.zoomBtn}
              onPress={() => setZoomOffset(0)}
              accessibilityLabel="Recenter map"
            >
              <Icon name="navigation" size={12} color={colors.neutral[700]} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Rider Info Footer */}
      {riderName || riderVehicle ? (
        <View style={styles.riderFooter} testID="live-tracking-rider-info">
          <View style={styles.riderAvatar}>
            <Icon name="bike" size={16} color={colors.brand[700]} />
          </View>
          <View style={styles.riderMeta}>
            <Text style={styles.riderName}>{riderName || 'Delivery Partner'}</Text>
            <Text style={styles.riderSub}>
              {riderVehicle ? `${riderVehicle} • ` : ''}
              {isOutForDelivery ? 'Heading to your doorstep' : 'Heading to shop for pickup'}
            </Text>
          </View>
          {typeof riderRating === 'number' && riderRating > 0 ? (
            <View style={styles.ratingBadge}>
              <Text style={styles.ratingText}>★ {riderRating.toFixed(1)}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.surface.card,
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brand[600],
  },
  liveDotMuted: {
    backgroundColor: colors.neutral[400],
  },
  liveBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.neutral[700],
    letterSpacing: 0.5,
  },
  etaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  etaPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[700],
  },
  mapViewport: {
    width: '100%',
    height: DEFAULT_HEIGHT,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.neutral[100],
    position: 'relative',
  },
  tileImage: {
    position: 'absolute',
    width: 256,
    height: 256,
  },
  markerWrap: {
    position: 'absolute',
    alignItems: 'center',
  },
  markerCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  shopMarker: {
    backgroundColor: colors.brand[600],
  },
  customerMarker: {
    backgroundColor: colors.accent.amberDark,
  },
  markerLabel: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: '800',
    color: colors.neutral[900],
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radii.sm,
    maxWidth: 90,
  },
  riderAnchor: {
    position: 'absolute',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderPulse: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand[500],
  },
  riderBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.brand[700],
    borderWidth: 2.5,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomControls: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    gap: 6,
  },
  zoomBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  zoomBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.neutral[800],
    lineHeight: 18,
  },
  riderFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
  },
  riderAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderMeta: {
    flex: 1,
  },
  riderName: {
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    color: theme.text.primary,
  },
  riderSub: {
    fontSize: 11,
    color: theme.text.secondary,
    marginTop: 2,
  },
  ratingBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accent.amberDark,
  },
});
