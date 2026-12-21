import { NativeModules } from 'react-native';
import {
  buildTileGrid,
  detectCurrentLocation,
  latLngToWorldPixel,
  panCoordinateByPixels,
  parseNominatimAddress,
  worldPixelToLatLng,
} from '../../src/services/geocoding';

describe('Map Address Picker geocoding & tile math', () => {
  afterEach(() => {
    delete (NativeModules as Record<string, unknown>).DeviceLocation;
  });

  it('round-trips Web Mercator coordinates accurately', () => {
    const start = { latitude: 12.971599, longitude: 77.594566 };
    const pixel = latLngToWorldPixel(start.latitude, start.longitude, 16);
    const restored = worldPixelToLatLng(pixel.x, pixel.y, 16);

    expect(restored.latitude).toBeCloseTo(start.latitude, 5);
    expect(restored.longitude).toBeCloseTo(start.longitude, 5);
  });

  it('pans coordinates in the opposite direction of finger drag', () => {
    const center = { latitude: 12.9716, longitude: 77.5946 };

    // Dragging map right (+dx) moves center west (smaller longitude)
    const pannedWest = panCoordinateByPixels(center, 120, 0, 16);
    expect(pannedWest.longitude).toBeLessThan(center.longitude);
    expect(pannedWest.latitude).toBeCloseTo(center.latitude, 5);

    // Dragging map down (+dy) moves center north (larger latitude)
    const pannedNorth = panCoordinateByPixels(center, 0, 120, 16);
    expect(pannedNorth.latitude).toBeGreaterThan(center.latitude);
    expect(pannedNorth.longitude).toBeCloseTo(center.longitude, 5);
  });

  it('builds a valid keyless street map tile grid with stable tile keys', () => {
    const tiles = buildTileGrid({ latitude: 12.9716, longitude: 77.5946 }, 16, 390, 520, 1);

    expect(tiles).toHaveLength(9);
    for (const tile of tiles) {
      expect(tile.key).toMatch(/^16-\d+-\d+$/);
      expect(tile.url).toMatch(
        /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Street_Map\/MapServer\/tile\/16\/\d+\/\d+$/,
      );
      expect(Number.isFinite(tile.left)).toBe(true);
      expect(Number.isFinite(tile.top)).toBe(true);
    }
  });

  it('parses structured Indian address fields from Nominatim reverse payload', () => {
    const parsed = parseNominatimAddress(
      {
        lat: '12.9784',
        lon: '77.6408',
        display_name: '100 Feet Road, Indiranagar, Bengaluru, Karnataka, 560038, India',
        address: {
          house_number: '42',
          road: '100 Feet Road',
          suburb: 'Indiranagar',
          city: 'Bengaluru',
          state: 'Karnataka',
          postcode: '560038',
        },
      },
      { latitude: 12.9784, longitude: 77.6408 },
    );

    expect(parsed.areaTitle).toBe('Indiranagar');
    expect(parsed.street).toBe('42 100 Feet Road');
    expect(parsed.landmark).toBe('Indiranagar');
    expect(parsed.city).toBe('Bengaluru');
    expect(parsed.state).toBe('Karnataka');
    expect(parsed.postalCode).toBe('560038');
  });

  it('preserves the exact pinned coordinate during reverse geocoding instead of Nominatim centroid', () => {
    const pinned = { latitude: 28.459512, longitude: 77.026634 };
    const parsed = parseNominatimAddress(
      {
        lat: '28.461900',
        lon: '77.031200',
        display_name: 'DLF Cyber City, Gurugram, Haryana, 122002, India',
        address: {
          suburb: 'DLF Cyber City',
          city: 'Gurugram',
          state: 'Haryana',
          postcode: '122002',
        },
      },
      pinned,
      { preserveCoordinate: true },
    );

    expect(parsed.latitude).toBe(pinned.latitude);
    expect(parsed.longitude).toBe(pinned.longitude);
    expect(parsed.city).toBe('Gurugram');
  });

  it('uses native DeviceLocation GPS bridge when available', async () => {
    (NativeModules as Record<string, unknown>).DeviceLocation = {
      getCurrentPosition: jest.fn(async () => ({
        latitude: 28.4951234,
        longitude: 77.0891234,
        accuracy: 12,
      })),
    };

    const detected = await detectCurrentLocation();
    expect(detected).toEqual({
      source: 'gps',
      coordinate: {
        latitude: 28.495123,
        longitude: 77.089123,
      },
    });
  });
});
