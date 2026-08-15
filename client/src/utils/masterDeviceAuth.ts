const REAUTH_KEY = 'masterDeviceAuth';

export type MasterDeviceAuth = {
  masterId: number;
  name: string;
  avatarUrl?: string;
  qrIdentifier: string;
  hasPinHint?: boolean;
};

export function saveMasterDeviceAuth(data: MasterDeviceAuth): void {
  if (!data.qrIdentifier && !data.masterId) return;
  localStorage.setItem(REAUTH_KEY, JSON.stringify(data));
}

export function getMasterDeviceAuth(): MasterDeviceAuth | null {
  try {
    const raw = localStorage.getItem(REAUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MasterDeviceAuth;
    if (!parsed?.masterId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearMasterDeviceAuth(): void {
  localStorage.removeItem(REAUTH_KEY);
}

export function updateMasterDeviceAuth(patch: Partial<MasterDeviceAuth>): void {
  const current = getMasterDeviceAuth();
  if (!current) return;
  saveMasterDeviceAuth({ ...current, ...patch });
}
