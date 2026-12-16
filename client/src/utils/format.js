export function formatDate(value) {
  if (!value) return '–';
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const d = dateOnly ? new Date(+dateOnly[1], +dateOnly[2] - 1, +dateOnly[3]) : new Date(value);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function relativeDue(iso) {
  const day = (v) => new Date(v).setHours(0, 0, 0, 0);
  const diff = Math.round((day(iso) - day(Date.now())) / 86400000);
  if (new Date(iso) < new Date()) return diff < 0 ? `${-diff} day${diff === -1 ? '' : 's'} overdue` : 'overdue';
  if (diff === 0) return 'due today';
  if (diff === 1) return 'due tomorrow';
  return `${diff} days left`;
}

export const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
