import { getApiBaseUrl } from '../services/apiClientFactory';

/**
 * Resolves a backend-relative asset path (e.g. "/assets/products/mango.png")
 * into a full HTTP URL using the configured API origin so both iOS Simulator
 * (localhost:4000) and Android Emulator (10.0.2.2:4000) load images seamlessly.
 */
export function resolveAssetUrl(pathOrUrl?: string | null): string | null {
  if (!pathOrUrl) {
    return null;
  }
  const trimmed = pathOrUrl.trim();
  if (!trimmed) {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const apiBase = getApiBaseUrl();
  const origin = apiBase.replace(/\/api\/v\d+\/?$/i, '').replace(/\/+$/, '');
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${origin}${normalizedPath}`;
}
