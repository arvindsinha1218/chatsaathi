export type ConnectForm = { wabaId: string; phoneNumberId: string; accessToken: string };

/** Catches the usual mistakes (browser autofill, phone number instead of its ID) before anything is sent to Meta. */
export function checkConnectForm(f: ConnectForm): string | null {
  const ids: [string, string][] = [['WhatsApp Business Account ID', f.wabaId.trim()], ['Phone number ID', f.phoneNumberId.trim()]];
  for (const [label, v] of ids) {
    if (v.includes('@')) return `${label} contains an email address. Your browser may have autofilled it. Copy the numeric ID from WhatsApp Manager instead.`;
    if (!/^\d{12,20}$/.test(v)) return `${label} should be a numeric ID of 12 to 20 digits from WhatsApp Manager${label === 'Phone number ID' ? ', not the phone number itself' : ''}.`;
  }
  const t = f.accessToken.trim();
  if (t.length < 50 || /\s/.test(t)) return 'The access token looks too short. Meta system user tokens start with "EAA" and are usually more than 150 characters. Check your browser did not autofill a password here.';
  return null;
}
