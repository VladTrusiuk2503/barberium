import { api } from '../../api/interceptor';
export const useApi = () => {
    const get = async (url: string, options?: RequestInit) => {
        const response = await api.fetchWithAuth(url, {
            method: 'GET',
            ...options
        });
        return handleResponse(response);
    };
    const post = async (url: string, data?: any, options?: RequestInit) => {
        const response = await api.fetchWithAuth(url, {
            method: 'POST',
            body: data ? JSON.stringify(data) : undefined,
            ...options
        });
        return handleResponse(response);
    };
    const put = async (url: string, data?: any, options?: RequestInit) => {
        const response = await api.fetchWithAuth(url, {
            method: 'PUT',
            body: data ? JSON.stringify(data) : undefined,
            ...options
        });
        return handleResponse(response);
    };
    const del = async (url: string, options?: RequestInit) => {
        const response = await api.fetchWithAuth(url, {
            method: 'DELETE',
            ...options
        });
        return handleResponse(response);
    };
    const handleResponse = async (response: Response) => {
        if (!response.ok) {
            const error = await response.text();
            throw new Error(error || 'Network response was not ok');
        }
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
            return response.json();
        }
        return response.text();
    };
    return { get, post, put, delete: del };
};