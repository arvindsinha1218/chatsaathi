import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { colors } from '../lib/theme';
import type { IconName } from './ui';

export type Temperature = 'HOT' | 'WARM' | 'COLD';

export const TEMPERATURES: { key: Temperature; label: string; icon: IconName; fg: string; bg: string }[] = [
  { key: 'HOT', label: 'Hot', icon: 'flame', fg: '#be123c', bg: '#fff1f2' },
  { key: 'WARM', label: 'Warm', icon: 'sunny', fg: '#b45309', bg: colors.saffronSoft },
  { key: 'COLD', label: 'Cold', icon: 'snow', fg: colors.sky, bg: colors.skySoft },
];

export const temperatureStyle = (t: string | null | undefined) => TEMPERATURES.find((x) => x.key === t);

/** "Hot / Warm / Cold" pill for a lead, as judged by the AI or set by the team. */
export function TemperatureBadge({ value }: { value: string | null | undefined }) {
  const t = temperatureStyle(value);
  if (!t) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: t.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Ionicons name={t.icon} size={11} color={t.fg} />
      <Text style={{ fontSize: 11, fontWeight: '700', color: t.fg }}>{t.label}</Text>
    </View>
  );
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', mr: 'Marathi', gu: 'Gujarati', kn: 'Kannada',
  ml: 'Malayalam', pa: 'Punjabi', or: 'Odia', ur: 'Urdu', as: 'Assamese', ne: 'Nepali', ar: 'Arabic', fr: 'French',
  es: 'Spanish', de: 'German',
};

/** Human name for an ISO 639-1 code ("hi" → "Hindi"); unknown codes are shown upper-cased. */
export function languageName(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.toLowerCase().split(/[-_]/)[0];
  return LANGUAGE_NAMES[c] ?? c.toUpperCase();
}

export function LanguageBadge({ code }: { code: string | null | undefined }) {
  const name = languageName(code);
  if (!name) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.slateSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Ionicons name="language" size={11} color={colors.slate} />
      <Text style={{ fontSize: 11, fontWeight: '600', color: colors.slate }}>{name}</Text>
    </View>
  );
}

/** "PRICING_ENQUIRY" → "Pricing enquiry". */
export function intentLabel(intent: string | null | undefined): string | null {
  if (!intent || intent === 'OTHER' || intent === 'UNKNOWN') return null;
  const s = intent.replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
