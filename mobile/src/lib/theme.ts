// Same palette as the web apps.
export const colors = {
  brand: '#0e7c5d',
  brandDark: '#0b634b',
  brandSoft: '#edfaf4',
  brandBorder: '#a9e7cc',
  saffron: '#e9930e',
  saffronSoft: '#fff7e8',
  ink: '#111f1a',
  inkMuted: '#5d7870',
  inkDark: '#0a1411',
  canvas: '#f4f7f5',
  card: '#ffffff',
  border: '#e3e9e6',
  chat: '#eef1ec',
  bubbleOut: '#dcf8e8',
  danger: '#b91c1c',
  dangerSoft: '#fef2f2',
  sky: '#0369a1',
  skySoft: '#f0f9ff',
  violet: '#6d28d9',
  violetSoft: '#f5f3ff',
  slate: '#475569',
  slateSoft: '#f1f5f9',
};

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const statusStyle: Record<string, { label: string; fg: string; bg: string }> = {
  OPEN: { label: 'AI handling', fg: colors.brand, bg: colors.brandSoft },
  HUMAN_HANDOVER: { label: 'Needs team', fg: '#b45309', bg: colors.saffronSoft },
  CLOSED: { label: 'Closed', fg: colors.slate, bg: colors.slateSoft },
  NEW: { label: 'New', fg: colors.sky, bg: colors.skySoft },
  CONTACTED: { label: 'Contacted', fg: colors.violet, bg: colors.violetSoft },
  QUALIFIED: { label: 'Qualified', fg: '#b45309', bg: colors.saffronSoft },
  CONVERTED: { label: 'Converted', fg: colors.brand, bg: colors.brandSoft },
  LOST: { label: 'Lost', fg: colors.slate, bg: colors.slateSoft },
};
