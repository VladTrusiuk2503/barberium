import { type ReportDashboard, ReportPeriod } from '../components/types';
import { api } from './interceptor';
import { handleResponse } from './errorHandler';

const BASE_URL = '/api/reports';

export const fetchDashboardData = async (
  period: ReportPeriod,
  startDate?: string,
  endDate?: string,
  masterId?: number | null
): Promise<ReportDashboard> => {
  const params = new URLSearchParams({ period });
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  if (masterId != null) params.append('masterId', masterId.toString());

  const response = await api.fetchWithAuth(`${BASE_URL}/Dashboard?${params.toString()}`);
  return handleResponse<ReportDashboard>(response);
};
