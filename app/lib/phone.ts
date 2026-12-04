// Phone numbers, stored as +<country><number> (E.164). A plain 10-digit number is taken as US.

export function normalizePhone(input: unknown): string {
  const raw = typeof input === 'string' ? input.trim() : '';
  const digits = raw.replace(/\D/g, '');
  if (!raw.startsWith('+') || raw.startsWith('+1')) {
    if (digits.length === 10) return `+1${digits}`;
    if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  }
  if (raw.startsWith('+') && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  throw new Error('Enter a valid mobile number, like (555) 123-4567.');
}

// For showing: US numbers as (555) 123-4567, others as stored.
export function formatPhone(phone: string | null | undefined) {
  if (!phone) return '';
  const m = phone.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : phone;
}

// Formats a number as it's typed: "5551234" → "(555) 123-4".
export function formatPhoneInput(value: string) {
  if (value.trim().startsWith('+') && !value.trim().startsWith('+1')) return value;
  let d = value.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
