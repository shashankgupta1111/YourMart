---
name: geolocation
description: Geospatial queries, PostGIS indexing, delivery radius calculations, service area polygons, and Google Maps integration for YourMart. Use when implementing shop discovery by location, customer address pin-dropping, delivery eligibility checks, or distance matrix queries.
---

# Geolocation & Spatial Services for YourMart

YourMart operates on a hyperlocal model where shops deliver within a defined radius (typically 3 to 10 km) or administrative service area polygon.

## 1. PostGIS Data Architecture

Coordinates are stored as geographic points in EPSG 4326 (WGS 84):

```sql
-- Spatial column on shops
ALTER TABLE shops ADD COLUMN location geometry(Point, 4326);

-- Populate point from lat/lng
UPDATE shops SET location = ST_SetSRID(ST_MakePoint(longitude::float, latitude::float), 4326);

-- Spatial GIST index for sub-millisecond proximity queries
CREATE INDEX idx_shops_location_gist ON shops USING GIST(location);
```

## 2. Customer Shop Discovery Query

When a customer opens the app, their device GPS coordinates (`lat`, `lng`) are sent to `GET /api/v1/shops/nearby?lat=...&lng=...`:

```sql
SELECT 
  s.id,
  s.name,
  s.slug,
  s.latitude,
  s.longitude,
  s.delivery_radius_km,
  s.min_order_amount,
  ROUND((ST_Distance(s.location::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0)::numeric, 2) AS distance_km
FROM shops s
WHERE 
  s.is_open = true
  AND s.is_verified = true
  AND ST_DWithin(
    s.location::geography,
    ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
    s.delivery_radius_km * 1000.0 -- Radius in meters
  )
ORDER BY distance_km ASC;
```

## 3. Fallback Haversine Formula (Application Layer)

For in-memory calculations or unit tests without active PostGIS:

```typescript
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}
```

## 4. Google Maps Platform Integration Standards
1. **Reverse Geocoding**: When a user drags the map pin, call Reverse Geocoding with debouncing (400ms) to resolve street, landmark, area, and city — always preserving the user's exact pinned `(latitude, longitude)` (`preserveCoordinate: true`) instead of snapping to the geocoder's polygon centroid.
2. **Restricted API Keys**: Restrict client-side Google Maps API keys to application bundle IDs (`com.yourmart.customer`, `com.yourmart.vendor`, `com.yourmart.delivery`) and SHA-1 certificate fingerprints.
3. **Backend Geocoding Cache**: Cache reverse-geocoded coordinates in Redis to save API quota.

## 5. React Native 0.74 Native GPS & Map Picker Standards
1. **Native `DeviceLocation` Bridge**: React Native 0.74 does not ship `navigator.geolocation`. Use `NativeModules.DeviceLocation.getCurrentPosition(timeoutMs)` backed by `DeviceLocationModule.kt` (Android `LocationManager` Fused/GPS/Network) and `DeviceLocationModule.m` (iOS `CoreLocation`), requesting both `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` on Android.
2. **Exact Pin Alignment & Stable Tiles**:
   - Anchor the map pin's ground tip/shadow at exact `(50%, 50%)` of the map viewport so the pin matches `buildTileGrid()` center coordinates.
   - Use stable tile keys (`${z}-${x}-${y}`) and `fadeDuration={0}` to avoid re-fetching or flashing tiles while panning.
   - Keep `PanResponder` on a dedicated gesture layer behind floating search/zoom controls, and memoize `initialCoordinate` in parent screens so re-renders never reset the map.
3. **Super Admin Discovery Radius**: `CustomerService` reads `shop_discovery_radius_km` (`0.5–20,000 km`, default `10 km`) from `FeatureFlagsService` to control shop visibility radius dynamically.
