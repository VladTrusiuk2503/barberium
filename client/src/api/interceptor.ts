import { getApiBaseUrl } from '../config/apiBaseUrl';
import { refreshAccessToken } from './authApi';
import { clearAuthTokens, getAuthToken } from '../utils/auth';
import { guardedFetch } from '../utils/networkError';
import { isUnauthenticatedFriendlyRoute, shouldUseAnonymousApi } from '../utils/publicRoutes';

class ApiInterceptor {
    private static instance: ApiInterceptor;
    private baseURL: string;

    private constructor() {
        this.baseURL = getApiBaseUrl();
    }

    public static getInstance(): ApiInterceptor {
        if (!ApiInterceptor.instance) {
            ApiInterceptor.instance = new ApiInterceptor();
        }
        return ApiInterceptor.instance;
    }

    public async fetchWithAuth(
        url: string,
        options: RequestInit = {}
    ): Promise<Response> {
        const omitAuth = shouldUseAnonymousApi();
        let token = omitAuth ? null : getAuthToken();
        const fullUrl = url.startsWith('http') ? url : `${getApiBaseUrl()}${url}`;
        const isFormData = options.body instanceof FormData;

        const requestOptions: RequestInit = {
            ...options,
            headers: {
                ...options.headers,
                'Authorization': token ? `Bearer ${token}` : '',
                ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
            },
            credentials: 'include' as RequestCredentials,
        };

        let response = await guardedFetch(fullUrl, requestOptions);

        if (response.status === 401 && !url.includes('/auth/refresh')) {
            if (isUnauthenticatedFriendlyRoute()) {
                if (token) {
                    const headers = { ...requestOptions.headers } as Record<string, string>;
                    delete headers['Authorization'];
                    const retryResponse = await guardedFetch(fullUrl, { ...requestOptions, headers });
                    if (retryResponse.status !== 401) {
                        return retryResponse;
                    }
                }
                return response;
            }

            try {
                const refreshData = await refreshAccessToken();
                const newToken = refreshData.token || refreshData.Token;
                if (newToken) {
                    localStorage.setItem('accessToken', newToken);
                    localStorage.setItem('lastActivity', Date.now().toString());
                    requestOptions.headers = {
                        ...requestOptions.headers,
                        'Authorization': `Bearer ${newToken}`,
                    };
                    return guardedFetch(fullUrl, requestOptions);
                }
            } catch {
                // refresh failed, fall through to redirect
            }
            clearAuthTokens();
            window.location.href = '/login';
            throw new Error('Session expired');
        }

        return response;
    }

    public getBaseURL(): string {
        return getApiBaseUrl();
    }
}

export const api = ApiInterceptor.getInstance();
