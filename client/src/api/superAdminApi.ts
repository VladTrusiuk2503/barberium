import { getApiBaseUrl } from '../config/apiBaseUrl';
import type { AuthResponse } from '../components/types';

const BASE_URL = `${getApiBaseUrl()}/api/superadmin`;

export interface SuperAdminUserListItem {
  id: string;
  username: string;
  email: string;
  role: string;
  subscriptionStatus: string;
  trialEndDate?: string;
  locationCount: number;
  lastActivityDate?: string;
}

const authHeaders = (): HeadersInit => {
  const token = localStorage.getItem('accessToken');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const listUsers = async (search?: string): Promise<SuperAdminUserListItem[]> => {
  const params = new URLSearchParams();
  if (search?.trim()) params.set('search', search.trim());
  const response = await fetch(`${BASE_URL}/users?${params}`, {
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error((err as { message?: string }).message || 'Failed to load users');
  }
  return response.json();
};

export const impersonateUser = async (userId: string): Promise<AuthResponse> => {
  const response = await fetch(`${BASE_URL}/impersonate`, {
    method: 'POST',
    headers: authHeaders(),
    credentials: 'include',
    body: JSON.stringify({ userId }),
  });
  const text = await response.text();
  if (!response.ok) {
    let message = 'Impersonation failed';
    try {
      const body = JSON.parse(text);
      if (body?.message) message = body.message;
    } catch { /* ignore */ }
    throw new Error(message);
  }
  const data = JSON.parse(text);
  return {
    Token: data.Token || data.token,
    Username: data.Username || data.username,
    Role: data.Role || data.role,
  };
};

export const isImpersonating = (): boolean =>
  localStorage.getItem('isImpersonating') === 'true';

export const saveSuperAdminSessionBackup = (): void => {
  const token = localStorage.getItem('accessToken');
  const username = localStorage.getItem('username');
  const role = localStorage.getItem('role');
  if (token && role === 'SuperAdmin') {
    localStorage.setItem('superAdminBackupToken', token);
    localStorage.setItem('superAdminBackupUsername', username || '');
    localStorage.setItem('superAdminBackupRole', role);
  }
};

export const restoreSuperAdminSession = (): AuthResponse | null => {
  const token = localStorage.getItem('superAdminBackupToken');
  const username = localStorage.getItem('superAdminBackupUsername');
  const role = localStorage.getItem('superAdminBackupRole');
  if (!token || !role) return null;

  localStorage.removeItem('superAdminBackupToken');
  localStorage.removeItem('superAdminBackupUsername');
  localStorage.removeItem('superAdminBackupRole');
  localStorage.removeItem('isImpersonating');

  return { Token: token, Username: username || '', Role: role };
};

export interface LeadInviteListItem {
  id: string;
  shopName: string;
  address: string;
  timeZone: string;
  discountPercent: number;
  status: string;
  claimUrl: string;
  expiresAt: string;
  createdAt: string;
  claimedAt?: string;
}

export interface LeadInviteImportResult {
  created: number;
  skipped: number;
  errors: string[];
  invites: LeadInviteListItem[];
}

export const listLeadInvites = async (
  status?: string,
  search?: string,
): Promise<LeadInviteListItem[]> => {
  const params = new URLSearchParams();
  if (status?.trim()) params.set('status', status.trim());
  if (search?.trim()) params.set('search', search.trim());
  const response = await fetch(`${BASE_URL}/lead-invites?${params}`, {
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error((err as { message?: string }).message || 'Failed to load lead invites');
  }
  return response.json();
};

export const deleteLeadInvite = async (id: string): Promise<void> => {
  const response = await fetch(`${BASE_URL}/lead-invites/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error((err as { message?: string }).message || 'Failed to delete invite');
  }
};

export const importLeadInvites = async (file: File): Promise<LeadInviteImportResult> => {
  const token = localStorage.getItem('accessToken');
  const form = new FormData();
  form.append('file', file);

  const response = await fetch(`${BASE_URL}/lead-invites/import`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
    body: form,
  });

  const text = await response.text();
  let body: LeadInviteImportResult & { message?: string };
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(response.ok ? 'Invalid server response' : 'Import failed');
  }

  if (!response.ok) {
    throw new Error(body.message || 'Import failed');
  }
  return body;
};

export const downloadLeadInvitesCsv = async (status = 'Pending'): Promise<void> => {
  const params = new URLSearchParams({ status });
  const response = await fetch(`${BASE_URL}/lead-invites/export?${params}`, {
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error((err as { message?: string }).message || 'Export failed');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lead-invites-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const cleanupLeadInvites = async (): Promise<number> => {
  const response = await fetch(`${BASE_URL}/lead-invites/cleanup`, {
    method: 'DELETE',
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error((err as { message?: string }).message || 'Cleanup failed');
  }
  const body = (await response.json()) as { deleted: number };
  return body.deleted;
};
