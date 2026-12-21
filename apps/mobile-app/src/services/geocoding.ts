import { NativeModules } from 'react-native';

export interface GeoCoordinate {
  latitude: number;
  longitude: number;
}

export interface ResolvedAddress {
  displayName: string;
  areaTitle: string;
  street: string;
  landmark: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
}

export interface PlaceSearchResult {
  id: string;
  title: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  address: ResolvedAddress;
}

export interface MapTileDescriptor {
  key: string;
  url: string;
  left: number;
  top: number;
}

const TILE_SIZE = 256;
const MIN_LAT = -85.05112878;
const MAX_LAT = 85.05112878;

export function clampLatitude(lat: number): number {
  return Math.max(MIN_LAT, Math.min(MAX_LAT, lat));
}

export function normalizeLongitude(lng: number): number {
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  return wrapped;
}

export function latLngToWorldPixel(
  latitude: number,
  longitude: number,
  zoom: number,
): { x: number; y: number } {
  const lat = clampLatitude(latitude);
  const lng = normalizeLongitude(longitude);
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function worldPixelToLatLng(x: number, y: number, zoom: number): GeoCoordinate {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const longitude = normalizeLongitude((x / scale) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const latitude = clampLatitude((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
  return {
    latitude: Number(latitude.toFixed(6)),
    longitude: Number(longitude.toFixed(6)),
  };
}

export function panCoordinateByPixels(
  center: GeoCoordinate,
  dx: number,
  dy: number,
  zoom: number,
): GeoCoordinate {
  const world = latLngToWorldPixel(center.latitude, center.longitude, zoom);
  return worldPixelToLatLng(world.x - dx, world.y - dy, zoom);
}

export function buildTileGrid(
  center: GeoCoordinate,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number,
  tileRadius = 2,
): MapTileDescriptor[] {
  const clampedZoom = Math.max(1, Math.min(19, Math.round(zoom)));
  const maxTileIndex = Math.pow(2, clampedZoom);
  const world = latLngToWorldPixel(center.latitude, center.longitude, clampedZoom);
  const centerTileX = Math.floor(world.x / TILE_SIZE);
  const centerTileY = Math.floor(world.y / TILE_SIZE);
  const offsetX = world.x - centerTileX * TILE_SIZE;
  const offsetY = world.y - centerTileY * TILE_SIZE;

  const tiles: MapTileDescriptor[] = [];
  const seenKeys = new Set<string>();

  for (let gx = -tileRadius; gx <= tileRadius; gx += 1) {
    for (let gy = -tileRadius; gy <= tileRadius; gy += 1) {
      const tileY = centerTileY + gy;
      if (tileY < 0 || tileY >= maxTileIndex) {
        continue;
      }
      const tileX = (((centerTileX + gx) % maxTileIndex) + maxTileIndex) % maxTileIndex;
      const key = `${clampedZoom}-${tileX}-${tileY}`;
      if (seenKeys.has(key)) {
        continue;
      }
      seenKeys.add(key);

      const left = viewportWidth / 2 - offsetX + gx * TILE_SIZE;
      const top = viewportHeight / 2 - offsetY + gy * TILE_SIZE;

      tiles.push({
        key,
        url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${clampedZoom}/${tileY}/${tileX}`,
        left,
        top,
      });
    }
  }

  return tiles;
}

interface NominatimAddressPayload {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  residential?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state?: string;
  postcode?: string;
  amenity?: string;
  building?: string;
  shop?: string;
}

interface NominatimPlacePayload {
  place_id?: number | string;
  display_name?: string;
  lat?: string;
  lon?: string;
  name?: string;
  address?: NominatimAddressPayload;
}

export function parseNominatimAddress(
  payload: NominatimPlacePayload,
  fallbackCoord: GeoCoordinate,
  options?: { preserveCoordinate?: boolean },
): ResolvedAddress {
  const addr = payload.address ?? {};
  const preserveCoordinate = options?.preserveCoordinate === true;
  const lat =
    preserveCoordinate || !payload.lat ? fallbackCoord.latitude : Number(payload.lat);
  const lng =
    preserveCoordinate || !payload.lon ? fallbackCoord.longitude : Number(payload.lon);

  const roadPart = [addr.house_number, addr.road ?? addr.pedestrian ?? addr.residential]
    .filter(Boolean)
    .join(' ')
    .trim();

  const areaTitle =
    payload.name ||
    addr.neighbourhood ||
    addr.suburb ||
    addr.quarter ||
    addr.road ||
    addr.city ||
    addr.town ||
    'Pinned Location';

  const street =
    roadPart ||
    [payload.name, addr.neighbourhood ?? addr.suburb].filter(Boolean).join(', ') ||
    payload.display_name?.split(',').slice(0, 2).join(',').trim() ||
    'Pinned Delivery Location';

  const landmark =
    addr.amenity || addr.building || addr.shop || addr.neighbourhood || addr.suburb || '';

  const city = addr.city || addr.town || addr.village || addr.city_district || addr.county || '';

  const state = addr.state || '';
  const postalCode = addr.postcode || '';
  const displayName =
    payload.display_name ||
    [street, city, state, postalCode].filter(Boolean).join(', ') ||
    `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  return {
    displayName,
    areaTitle,
    street,
    landmark,
    city,
    state,
    postalCode,
    latitude: Number.isFinite(lat) ? Number(lat.toFixed(6)) : fallbackCoord.latitude,
    longitude: Number.isFinite(lng) ? Number(lng.toFixed(6)) : fallbackCoord.longitude,
  };
}

const NOMINATIM_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'YourMartMobile/1.0 (hyperlocal-address-picker)',
};

export async function reverseGeocodeCoordinate(
  coord: GeoCoordinate,
  signal?: AbortSignal,
): Promise<ResolvedAddress> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    String(coord.latitude),
  )}&lon=${encodeURIComponent(String(coord.longitude))}&addressdetails=1`;

  const response = await fetch(url, {
    headers: NOMINATIM_HEADERS,
    signal,
  });

  if (!response.ok) {
    throw new Error(`Reverse geocoding failed (${response.status})`);
  }

  const data = (await response.json()) as NominatimPlacePayload;
  return parseNominatimAddress(data, coord, { preserveCoordinate: true });
}

export interface DetectedLocation {
  coordinate: GeoCoordinate;
  source: 'gps' | 'network';
}

interface GeolocationPositionLike {
  coords: {
    latitude: number;
    longitude: number;
  };
}

interface NavigatorGeolocationLike {
  getCurrentPosition: (
    success: (pos: GeolocationPositionLike) => void,
    error?: (err: { message?: string }) => void,
    options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
  ) => void;
}

function getNavigatorGeolocation(): NavigatorGeolocationLike | null {
  const nav = (globalThis as { navigator?: { geolocation?: NavigatorGeolocationLike } }).navigator;
  if (nav?.geolocation && typeof nav.geolocation.getCurrentPosition === 'function') {
    return nav.geolocation;
  }
  return null;
}

interface NativeDeviceLocationPosition {
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

interface NativeDeviceLocationModule {
  getCurrentPosition?: (timeoutMs: number) => Promise<NativeDeviceLocationPosition | null>;
}

function isValidCoordinate(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

async function requestNativeGpsPosition(timeoutMs: number): Promise<GeoCoordinate | null> {
  const nativeModule = (NativeModules as { DeviceLocation?: NativeDeviceLocationModule } | undefined)
    ?.DeviceLocation;
  if (!nativeModule || typeof nativeModule.getCurrentPosition !== 'function') {
    return null;
  }

  try {
    const pos = await nativeModule.getCurrentPosition(timeoutMs);
    if (pos && isValidCoordinate(pos.latitude, pos.longitude)) {
      return {
        latitude: Number(pos.latitude.toFixed(6)),
        longitude: Number((pos.longitude as number).toFixed(6)),
      };
    }
  } catch {
    // Fall through to navigator.geolocation / network fallback
  }

  return null;
}

async function requestGpsPosition(timeoutMs = 8000): Promise<GeoCoordinate | null> {
  const nativeCoord = await requestNativeGpsPosition(timeoutMs);
  if (nativeCoord) {
    return nativeCoord;
  }

  const geo = getNavigatorGeolocation();
  if (!geo) {
    return null;
  }
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      (pos) => {
        const lat = pos.coords?.latitude;
        const lng = pos.coords?.longitude;
        if (isValidCoordinate(lat, lng)) {
          resolve({
            latitude: Number(lat.toFixed(6)),
            longitude: Number((lng as number).toFixed(6)),
          });
          return;
        }
        resolve(null);
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 15000 },
    );
  });
}

async function fetchIpLocation(signal?: AbortSignal): Promise<GeoCoordinate | null> {
  const providers = [
    async (): Promise<GeoCoordinate | null> => {
      const res = await fetch('https://ipwho.is/', { signal });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
      };
      if (data.success === false) return null;
      if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        return {
          latitude: Number(data.latitude.toFixed(6)),
          longitude: Number(data.longitude.toFixed(6)),
        };
      }
      return null;
    },
    async (): Promise<GeoCoordinate | null> => {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        latitude?: string;
        longitude?: string;
      };
      const lat = Number(data.latitude);
      const lng = Number(data.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return {
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
        };
      }
      return null;
    },
  ];

  for (const provider of providers) {
    try {
      const coord = await provider();
      if (coord) {
        return coord;
      }
    } catch {
      if (signal?.aborted) {
        return null;
      }
    }
  }

  return null;
}

export async function detectCurrentLocation(
  signal?: AbortSignal,
): Promise<DetectedLocation | null> {
  const gpsCoord = await requestGpsPosition();
  if (signal?.aborted) {
    return null;
  }
  if (gpsCoord) {
    return { coordinate: gpsCoord, source: 'gps' };
  }

  const networkCoord = await fetchIpLocation(signal);
  if (signal?.aborted || !networkCoord) {
    return null;
  }

  return { coordinate: networkCoord, source: 'network' };
}

export async function searchPlacesByQuery(
  query: string,
  signal?: AbortSignal,
): Promise<PlaceSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) {
    return [];
  }

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=in&q=${encodeURIComponent(
    trimmed,
  )}`;

  const response = await fetch(url, {
    headers: NOMINATIM_HEADERS,
    signal,
  });

  if (!response.ok) {
    throw new Error(`Place search failed (${response.status})`);
  }

  const rows = (await response.json()) as NominatimPlacePayload[];
  return rows
    .filter((row) => row.lat && row.lon)
    .map((row, idx) => {
      const latitude = Number(row.lat);
      const longitude = Number(row.lon);
      const address = parseNominatimAddress(row, { latitude, longitude });
      return {
        id: String(row.place_id ?? `${latitude}-${longitude}-${idx}`),
        title: address.areaTitle,
        subtitle: address.displayName,
        latitude: address.latitude,
        longitude: address.longitude,
        address,
      };
    });
}
