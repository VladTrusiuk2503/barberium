/** Canonical US IANA timezone IDs supported by the server (TimeZoneHelper). */
export const AMERICAN_TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'America/Phoenix',
  'America/Detroit',
  'America/Indiana/Indianapolis',
  'America/Juneau',
  'America/Boise',
].sort();

export const AMERICAN_TIMEZONE_LABELS: Record<string, string> = {
  'America/New_York': 'Eastern Time (New York)',
  'America/Chicago': 'Central Time (Chicago)',
  'America/Denver': 'Mountain Time (Denver)',
  'America/Los_Angeles': 'Pacific Time (Los Angeles)',
  'America/Anchorage': 'Alaska Time (Anchorage)',
  'Pacific/Honolulu': 'Hawaii-Aleutian Time (Honolulu)',
  'America/Honolulu': 'Hawaii-Aleutian Time (Honolulu)',
  'America/Phoenix': 'Mountain Time (Phoenix)',
  'America/Detroit': 'Eastern Time (Detroit)',
  'America/Indiana/Indianapolis': 'Eastern Time (Indianapolis)',
  'America/Indianapolis': 'Eastern Time (Indianapolis)',
  'America/Juneau': 'Alaska Time (Juneau)',
  'America/Boise': 'Mountain Time (Boise)',
};
