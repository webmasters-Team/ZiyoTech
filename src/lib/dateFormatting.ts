export function toValidDateKey(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const key = text.slice(0, 10);
    const date = new Date(`${key}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? key : null;
  }
  const date = new Date(text);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

export function toUtcTimestamp(value: unknown): number | null {
  const key = toValidDateKey(value);
  if (!key) return null;
  const timestamp = Date.parse(`${key}T00:00:00.000Z`);
  return Number.isFinite(timestamp) ? timestamp : null;
}
