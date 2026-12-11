import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios';
import { ApiResponseEnvelope } from '@yourmart/shared-types';

export interface ApiClientConfig {
  baseURL: string;
  timeoutMs?: number;
  getAccessToken?: () => Promise<string | null> | string | null;
  refreshTokens?: () => Promise<string | null>;
  onUnauthorized?: () => void;
}

interface RetryableAxiosRequestConfig extends InternalAxiosRequestConfig {
  _retriedAfterRefresh?: boolean;
}

export class YourMartApiClient {
  private readonly client: AxiosInstance;
  private readonly config: ApiClientConfig;
  private accessTokenOverride: string | null = null;
  private refreshPromise: Promise<string | null> | null = null;

  constructor(config: ApiClientConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.baseURL,
      timeout: config.timeoutMs ?? 30_000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.client.interceptors.request.use(async (reqConfig) => {
      const token =
        this.accessTokenOverride ??
        (this.config.getAccessToken ? await this.config.getAccessToken() : null);

      if (token) {
        reqConfig.headers.Authorization = `Bearer ${token}`;
      }
      return reqConfig;
    });

    this.client.interceptors.response.use(
      (response: AxiosResponse) => response,
      async (error: unknown) => {
        if (!axios.isAxiosError(error)) {
          return Promise.reject(error);
        }

        const axiosError: AxiosError = error;
        const originalRequest = axiosError.config as RetryableAxiosRequestConfig | undefined;

        if (
          axiosError.response?.status === 401 &&
          originalRequest &&
          !originalRequest._retriedAfterRefresh &&
          this.config.refreshTokens
        ) {
          originalRequest._retriedAfterRefresh = true;
          try {
            const newToken = await this.runSingleFlightRefresh();
            if (newToken) {
              this.accessTokenOverride = newToken;
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              return await this.client.request(originalRequest);
            }
          } catch {
            // Fall through to unauthorized handler
          }
        }

        if (axiosError.response?.status === 401 && this.config.onUnauthorized) {
          this.config.onUnauthorized();
        }

        return Promise.reject(axiosError);
      },
    );
  }

  private async runSingleFlightRefresh(): Promise<string | null> {
    if (!this.config.refreshTokens) {
      return null;
    }

    if (!this.refreshPromise) {
      this.refreshPromise = this.config.refreshTokens().finally(() => {
        this.refreshPromise = null;
      });
    }

    return await this.refreshPromise;
  }

  setTokens(accessToken: string | null): void {
    this.accessTokenOverride = accessToken;
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.get<ApiResponseEnvelope<T>>(url, config);
    return response.data;
  }

  async post<T>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.post<ApiResponseEnvelope<T>>(url, data, config);
    return response.data;
  }

  async put<T>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.put<ApiResponseEnvelope<T>>(url, data, config);
    return response.data;
  }

  async patch<T>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.patch<ApiResponseEnvelope<T>>(url, data, config);
    return response.data;
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.delete<ApiResponseEnvelope<T>>(url, config);
    return response.data;
  }

  /**
   * Upload binary or text payload directly to an S3/MinIO SigV4 presigned PUT URL.
   * Uses a bare axios call so API Bearer Authorization headers are NOT attached.
   */
  async uploadToPresignedUrl(
    uploadUrl: string,
    body: Blob | ArrayBuffer | Uint8Array | string,
    contentType: string,
    extraHeaders?: Record<string, string>,
  ): Promise<void> {
    await axios.put(uploadUrl, body, {
      headers: {
        'Content-Type': contentType,
        ...extraHeaders,
      },
      timeout: this.config.timeoutMs ?? 60_000,
    });
  }

  get rawInstance(): AxiosInstance {
    return this.client;
  }
}

export function createApiClient(config: ApiClientConfig): YourMartApiClient {
  return new YourMartApiClient(config);
}
