import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { ApiResponseEnvelope, ApiErrorEnvelope } from '@yourmart/shared-types';

export interface ApiClientConfig {
  baseURL: string;
  getAccessToken?: () => Promise<string | null> | string | null;
  onUnauthorized?: () => void;
}

export class YourMartApiClient {
  private client: AxiosInstance;

  constructor(config: ApiClientConfig) {
    this.client = axios.create({
      baseURL: config.baseURL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.client.interceptors.request.use(async (reqConfig) => {
      if (config.getAccessToken) {
        const token = await config.getAccessToken();
        if (token) {
          reqConfig.headers.Authorization = `Bearer ${token}`;
        }
      }
      return reqConfig;
    });

    this.client.interceptors.response.use(
      (response: AxiosResponse) => response,
      (error) => {
        if (error.response?.status === 401 && config.onUnauthorized) {
          config.onUnauthorized();
        }
        return Promise.reject(error);
      },
    );
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.get<ApiResponseEnvelope<T>>(url, config);
    return response.data;
  }

  async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.post<ApiResponseEnvelope<T>>(url, data, config);
    return response.data;
  }

  async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.put<ApiResponseEnvelope<T>>(url, data, config);
    return response.data;
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponseEnvelope<T>> {
    const response = await this.client.delete<ApiResponseEnvelope<T>>(url, config);
    return response.data;
  }

  get rawInstance(): AxiosInstance {
    return this.client;
  }
}

export function createApiClient(config: ApiClientConfig): YourMartApiClient {
  return new YourMartApiClient(config);
}
