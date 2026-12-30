const HAS_TIMEZONE_SUFFIX = /(Z|[+-]\d{2}:\d{2})$/i;

/**
 * Parse a date/time value, treating timezone-less strings (e.g. HTML datetime-local)
 * as Vietnam time (+07:00) so behavior is identical on local and UTC servers.
 */
export const parseVietnamDateTime = (value) => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const raw = String(value).trim();
  if (!raw) return null;

  let iso = raw;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    iso = `${raw}T00:00:00.000+07:00`;
  } else if (raw.includes('T') && !HAS_TIMEZONE_SUFFIX.test(raw)) {
    iso = `${raw}+07:00`;
  }

  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Build a MongoDB date range filter in +07:00 timezone (00:00:00.000 to 23:59:59.999).
 */
export const buildDateRangeFilter = (fromDate, toDate) => {
  const range = {};

  if (fromDate && String(fromDate).trim()) {
    const rawFrom = String(fromDate).trim();
    const start = rawFrom.includes('T')
      ? new Date(rawFrom.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(rawFrom) ? rawFrom : `${rawFrom}+07:00`)
      : new Date(`${rawFrom}T00:00:00.000+07:00`);
    if (!Number.isNaN(start.getTime())) {
      range.$gte = start;
    }
  }

  if (toDate && String(toDate).trim()) {
    const rawTo = String(toDate).trim();
    const end = rawTo.includes('T')
      ? new Date(rawTo.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(rawTo) ? rawTo : `${rawTo}+07:00`)
      : new Date(`${rawTo}T23:59:59.999+07:00`);
    if (!Number.isNaN(end.getTime())) {
      range.$lte = end;
    }
  }

  return Object.keys(range).length > 0 ? range : null;
};

export const formatVietnamDate = (date = new Date()) => {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
};

export const formatVietnamTime = (date) => {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};
