import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { colors, radius, statusStyle } from '../lib/theme';
import { initials } from '../lib/format';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style }: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const fg = variant === 'primary' ? '#fff' : variant === 'danger' ? colors.danger : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: colors.brand },
        variant === 'secondary' && { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
        variant === 'danger' && { backgroundColor: colors.card, borderWidth: 1, borderColor: '#fecaca' },
        (pressed || disabled) && { opacity: 0.7 },
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Badge({ status }: { status: string }) {
  const s = statusStyle[status] ?? { label: status.toLowerCase(), fg: colors.slate, bg: colors.slateSoft };
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <View style={[styles.dot, { backgroundColor: s.fg }]} />
      <Text style={[styles.badgeText, { color: s.fg }]}>{s.label}</Text>
    </View>
  );
}

const AVATAR = [
  ['#d4f4e5', '#0a4e3c'], ['#ffebc4', '#c47606'], ['#e0f2fe', '#075985'], ['#ede9fe', '#5b21b6'], ['#ffe4e6', '#9f1239'],
];

export function Avatar({ name, size = 40 }: { name: string | null | undefined; size?: number }) {
  const key = name ?? '';
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const [bg, fg] = AVATAR[h % AVATAR.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontWeight: '700', fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.error}>
      <Ionicons name="alert-circle" size={18} color={colors.danger} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={26} color={colors.brand} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress, count }: { label: string; active: boolean; onPress: () => void; count?: number }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
      <Text style={[styles.chipText, active && { color: '#fff' }]}>
        {label}{count !== undefined ? `  ${count}` : ''}
      </Text>
    </Pressable>
  );
}

export function SuccessNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.success}>
      <Ionicons name="checkmark-circle" size={18} color={colors.brand} />
      <Text style={styles.successText}>{message}</Text>
    </View>
  );
}

/** Label + text input + optional hint. */
export function Field({ label, hint, style, ...input }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#9aa9a4"
        {...input}
        style={[styles.input, input.multiline && { minHeight: 88, textAlignVertical: 'top' }, input.editable === false && { backgroundColor: colors.canvas, color: colors.inkMuted }, style]}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function SectionTitle({ title, text }: { title: string; text?: string }) {
  return (
    <View style={{ marginBottom: 4 }}>
      <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{title}</Text>
      {text ? <Text style={[styles.muted, { marginTop: 2, fontSize: 13 }]}>{text}</Text> : null}
    </View>
  );
}

/** Tappable list row with an icon, used on the More menu. */
export function MenuRow({ icon, title, subtitle, onPress, tint = colors.brand, right }: {
  icon: IconName; title: string; subtitle?: string; onPress: () => void; tint?: string; right?: ReactNode;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 }, pressed && { backgroundColor: colors.canvas }]}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={20} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 13, color: colors.inkMuted, marginTop: 1 }} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right}
      <Ionicons name="chevron-forward" size={18} color="#a3b3ad" />
    </Pressable>
  );
}

export function Loading() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 }}><ActivityIndicator color={colors.brand} size="large" /></View>;
}

export const styles = StyleSheet.create({
  success: { flexDirection: 'row', gap: 8, backgroundColor: colors.brandSoft, borderColor: colors.brandBorder, borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  successText: { color: colors.brandDark, flex: 1, fontSize: 14 },
  hint: { marginTop: 5, fontSize: 12, color: colors.inkMuted },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16 },
  button: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12 },
  buttonText: { fontSize: 15, fontWeight: '600' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  dot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  error: { flexDirection: 'row', gap: 8, backgroundColor: colors.dangerSoft, borderColor: '#fecaca', borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  errorText: { color: colors.danger, flex: 1, fontSize: 14 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  emptyText: { marginTop: 4, fontSize: 14, color: colors.inkMuted, textAlign: 'center' },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.inkMuted },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: colors.ink },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 6 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  muted: { fontSize: 14, color: colors.inkMuted },
});
