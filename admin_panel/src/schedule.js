const INDIA_TIMEZONE = 'Asia/Kolkata';

export function scheduleFromIST(value) {
  const invalid = 'Enter a valid publish date and time in IST.';
  if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error(invalid);

  const clock = new Date(value + ':00Z');
  if (!Number.isFinite(clock.getTime()) || clock.toISOString().slice(0, 16) !== value) {
    throw new Error(invalid);
  }
  return new Date(value + ':00+05:30').toISOString();
}

export function formatScheduleIST(value) {
  if (!value) return '—';
  const local = new Date(value).toLocaleString('en-IN', {
    timeZone: INDIA_TIMEZONE, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
  return `${local} IST`;
}
