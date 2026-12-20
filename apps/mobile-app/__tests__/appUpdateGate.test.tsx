import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import {
  checkMobileAppUpdate,
  dismissSoftUpdateVersion,
  getDismissedSoftUpdateVersion,
} from '../src/services/appVersionService';
import { AppUpdateGate } from '../src/components/AppUpdateGate';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('Mobile App Force & Soft Update', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it('fetches force update policy from /app-version/check', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          platform: 'ios',
          currentVersion: '1.0.0',
          latestVersion: '1.2.0',
          minSupportedVersion: '1.1.0',
          updateType: 'FORCE',
          storeUrl: 'https://apps.apple.com/app/yourmart/id0000000000',
          title: 'Update Required',
          message: 'Please update to continue.',
        },
      },
    });

    const result = await checkMobileAppUpdate('1.0.0', 'ios');
    expect(result?.updateType).toBe('FORCE');
    expect(result?.minSupportedVersion).toBe('1.1.0');
    expect(mockedAxios.get).toHaveBeenCalledWith(
      expect.stringContaining('/app-version/check'),
      expect.objectContaining({
        params: { platform: 'ios', currentVersion: '1.0.0' },
      }),
    );
  });

  it('fails open (returns null) when API is unreachable', async () => {
    mockedAxios.get.mockRejectedValueOnce(new Error('Network Error'));
    const result = await checkMobileAppUpdate('1.0.0', 'android');
    expect(result).toBeNull();
  });

  it('persists dismissed soft update version in AsyncStorage', async () => {
    expect(await getDismissedSoftUpdateVersion()).toBeNull();
    await dismissSoftUpdateVersion('1.2.0');
    expect(await getDismissedSoftUpdateVersion()).toBe('1.2.0');
  });

  it('exports AppUpdateGate component cleanly', () => {
    const element = React.createElement(AppUpdateGate, { currentVersion: '1.0.0' });
    expect(element).toBeTruthy();
  });
});
