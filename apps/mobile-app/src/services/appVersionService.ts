import axios from 'axios';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiResponseEnvelope } from '@yourmart/shared-types';
import { getApiBaseUrl } from './apiClientFactory';

export type MobileUpdateType = 'NONE' | 'SOFT' | 'FORCE';

export interface MobileUpdateCheckResponse {
  platform: 'android' | 'ios';
  currentVersion: string;
  latestVersion: string;
  minSupportedVersion: string;
  updateType: MobileUpdateType;
  storeUrl: string | null;
  title: string;
  message: string;
}

export const CURRENT_APP_VERSION = '1.0.0';
const DISMISSED_SOFT_UPDATE_KEY = '@yourmart/dismissed-soft-update-version';

export function getCurrentMobilePlatform(): 'android' | 'ios' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

export async function checkMobileAppUpdate(
  currentVersion: string = CURRENT_APP_VERSION,
  platform: 'android' | 'ios' = getCurrentMobilePlatform(),
): Promise<MobileUpdateCheckResponse | null> {
  try {
    const baseUrl = getApiBaseUrl();
    const response = await axios.get<ApiResponseEnvelope<MobileUpdateCheckResponse>>(
      `${baseUrl}/app-version/check`,
      {
        params: {
          platform,
          currentVersion,
        },
        timeout: 10_000,
      },
    );
    return response.data?.data ?? null;
  } catch {
    // Fail open when offline or API is unreachable so users are not locked out.
    return null;
  }
}

export async function getDismissedSoftUpdateVersion(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(DISMISSED_SOFT_UPDATE_KEY);
  } catch {
    return null;
  }
}

export async function dismissSoftUpdateVersion(latestVersion: string): Promise<void> {
  try {
    await AsyncStorage.setItem(DISMISSED_SOFT_UPDATE_KEY, latestVersion);
  } catch {
    // Non-fatal if storage write fails
  }
}
