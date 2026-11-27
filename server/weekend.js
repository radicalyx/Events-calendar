/**
 * Asia/Singapore (UTC+8, no DST) weekend & session calculation utilities.
 * Shared by both Vercel API handlers (/api/*) and Express preview routes (server.ts).
 */

export const SG_TIMEZONE = 'Asia/Singapore';
const SG_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Convert a UTC Date into Singapore wall-clock date components.
 * Because Singapore is fixed UTC+8 with no DST, shifting by +8h and reading UTC fields is exact.
 */
export function getSingaporeParts(date = new Date()) {
  const shifted = new Date(date.getTime() + SG_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const dayOfWeek = shifted.getUTCDay(); // 0=Sun .. 6=Sat
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const isoDate = formatIsoDate(year, month, day);
  return { year, month, day, dayOfWeek, hour, minute, second, isoDate };
}

export function formatIsoDate(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseIsoDate(isoDate) {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null;
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m, day: d, dayOfWeek: dt.getUTCDay() };
}

export function addDaysIso(isoDate, deltaDays) {
  const parts = parseIsoDate(isoDate);
  if (!parts) return null;
  const utc = Date.UTC(parts.year, parts.month - 1, parts.day) + deltaDays * DAY_MS;
  const d = new Date(utc);
  return formatIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Create a UTC timestamp (ms) for a Singapore local date + time (HH:MM:SS).
 */
export function sgLocalToUtcMs(isoDate, timeStr = '00:00:00') {
  const parts = parseIsoDate(isoDate);
  if (!parts) return NaN;
  const [hh = 0, mm = 0, ss = 0] = timeStr.split(':').map(Number);
  return Date.UTC(parts.year, parts.month - 1, parts.day, hh, mm, ss) - SG_OFFSET_MS;
}

export function sgLocalToIsoString(isoDate, timeStr = '00:00:00') {
  const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  return `${isoDate}T${normalizedTime}+08:00`;
}

/**
 * Determine the default Saturday ISO date for "This weekend" in Asia/Singapore:
 * - Mon(1)..Fri(5): upcoming Saturday
 * - Sat(6): today (Saturday)
 * - Sun(0): yesterday (Saturday of current weekend)
 */
export function getDefaultSaturdayIso(now = new Date()) {
  const sg = getSingaporeParts(now);
  let deltaToSaturday;
  if (sg.dayOfWeek === 0) {
    deltaToSaturday = -1; // Sunday -> current weekend's Saturday
  } else {
    deltaToSaturday = 6 - sg.dayOfWeek; // Mon(1)->+5 .. Sat(6)->0
  }
  return addDaysIso(sg.isoDate, deltaToSaturday);
}

/**
 * Generate selectable weekends: "This weekend" + next 8 weekends (9 total).
 */
export function getSelectableWeekends(now = new Date(), weeksAhead = 8) {
  const baseSat = getDefaultSaturdayIso(now);
  const weekends = [];
  for (let i = 0; i <= weeksAhead; i++) {
    const saturday = addDaysIso(baseSat, i * 7);
    const sunday = addDaysIso(saturday, 1);
    const friday = addDaysIso(saturday, -1);
    weekends.push({
      index: i,
      key: saturday,
      friday,
      saturday,
      sunday,
      label: formatWeekendLabel(saturday, sunday, false),
      labelWithFriday: formatWeekendLabel(friday, sunday, true),
      shortBadge: i === 0 ? 'This weekend' : i === 1 ? 'Next weekend' : null,
    });
  }
  return weekends;
}

export function formatHumanDate(isoDate, includeYear = true) {
  const p = parseIsoDate(isoDate);
  if (!p) return isoDate;
  const dow = DAYS_SHORT[p.dayOfWeek];
  const mon = MONTHS_SHORT[p.month - 1];
  return includeYear ? `${dow} ${p.day} ${mon} ${p.year}` : `${dow} ${p.day} ${mon}`;
}

export function formatWeekendLabel(startIso, endIso, includeFriday = false) {
  const s = parseIsoDate(startIso);
  const e = parseIsoDate(endIso);
  if (!s || !e) return `${startIso} – ${endIso}`;
  const sameYear = s.year === e.year;
  const sameMonth = sameYear && s.month === e.month;
  const friSuffix = includeFriday ? ' (from 6 pm)' : '';
  if (sameMonth) {
    return `${DAYS_SHORT[s.dayOfWeek]} ${s.day}${friSuffix} – ${DAYS_SHORT[e.dayOfWeek]} ${e.day} ${MONTHS_SHORT[e.month - 1]} ${e.year}`;
  }
  if (sameYear) {
    return `${DAYS_SHORT[s.dayOfWeek]} ${s.day} ${MONTHS_SHORT[s.month - 1]}${friSuffix} – ${DAYS_SHORT[e.dayOfWeek]} ${e.day} ${MONTHS_SHORT[e.month - 1]} ${e.year}`;
  }
  return `${DAYS_SHORT[s.dayOfWeek]} ${s.day} ${MONTHS_SHORT[s.month - 1]} ${s.year}${friSuffix} – ${DAYS_SHORT[e.dayOfWeek]} ${e.day} ${MONTHS_SHORT[e.month - 1]} ${e.year}`;
}

/**
 * Resolve requested weekend parameter ("this", "next", or YYYY-MM-DD within allowed 8-week range)
 * into exact Asia/Singapore window boundaries.
 */
export function resolveWeekendWindow({ weekendParam, includeFriday = false, now = new Date() } = {}) {
  const defaultSat = getDefaultSaturdayIso(now);
  const maxSat = addDaysIso(defaultSat, 8 * 7);
  let saturday = defaultSat;

  if (!weekendParam || weekendParam === 'this') {
    saturday = defaultSat;
  } else if (weekendParam === 'next') {
    saturday = addDaysIso(defaultSat, 7);
  } else {
    const parsed = parseIsoDate(String(weekendParam).trim());
    if (parsed) {
      // Snap any date in the weekend (Fri/Sat/Sun) or weekday to that week's Saturday
      let snapDelta;
      if (parsed.dayOfWeek === 0) snapDelta = -1;
      else snapDelta = 6 - parsed.dayOfWeek;
      const candidateSat = addDaysIso(String(weekendParam).trim(), snapDelta);
      if (candidateSat >= defaultSat && candidateSat <= maxSat) {
        saturday = candidateSat;
      } else if (candidateSat < defaultSat) {
        saturday = defaultSat;
      } else {
        saturday = maxSat;
      }
    }
  }

  const friday = addDaysIso(saturday, -1);
  const sunday = addDaysIso(saturday, 1);

  const windowStartIso = includeFriday
    ? sgLocalToIsoString(friday, '18:00:00')
    : sgLocalToIsoString(saturday, '00:00:00');
  const windowEndIso = sgLocalToIsoString(sunday, '23:59:59');

  const windowStartMs = Date.parse(windowStartIso);
  const windowEndMs = Date.parse(windowEndIso);

  const activeDates = includeFriday ? [friday, saturday, sunday] : [saturday, sunday];

  return {
    timezone: SG_TIMEZONE,
    friday,
    saturday,
    sunday,
    includeFriday: Boolean(includeFriday),
    startDate: includeFriday ? friday : saturday,
    endDate: sunday,
    startDateTime: windowStartIso,
    endDateTime: windowEndIso,
    windowStartMs,
    windowEndMs,
    activeDates,
    label: includeFriday
      ? formatWeekendLabel(friday, sunday, true)
      : formatWeekendLabel(saturday, sunday, false),
  };
}

/**
 * Evaluate whether a single normalized session overlaps a weekend window (and optional day filter).
 * Explicitly handles:
 * - Timed sessions (including overnight sessions crossing midnight into Saturday/Sunday)
 * - Date-only sessions (no invented times)
 * - Multi-day exhibitions/festivals with optional explicit daysOfWeek restrictions
 * - Recurring sessions with daysOfWeek
 */
export function sessionOverlapsWindow(session, window, dayFilter = 'all') {
  if (!session || !session.startDate) return false;

  // Determine effective target sub-window based on dayFilter ("all" | "friday" | "saturday" | "sunday")
  let targetStartMs = window.windowStartMs;
  let targetEndMs = window.windowEndMs;
  let targetDates = window.activeDates;

  if (dayFilter === 'friday') {
    if (!window.includeFriday) return false;
    targetStartMs = Date.parse(sgLocalToIsoString(window.friday, '18:00:00'));
    targetEndMs = Date.parse(sgLocalToIsoString(window.friday, '23:59:59'));
    targetDates = [window.friday];
  } else if (dayFilter === 'saturday') {
    targetStartMs = Date.parse(sgLocalToIsoString(window.saturday, '00:00:00'));
    targetEndMs = Date.parse(sgLocalToIsoString(window.saturday, '23:59:59'));
    targetDates = [window.saturday];
  } else if (dayFilter === 'sunday') {
    targetStartMs = Date.parse(sgLocalToIsoString(window.sunday, '00:00:00'));
    targetEndMs = Date.parse(sgLocalToIsoString(window.sunday, '23:59:59'));
    targetDates = [window.sunday];
  }

  const sessStartDate = session.startDate;
  const sessEndDate = session.endDate || session.startDate;

  // Multi-day exhibition / recurring schedule with explicit allowed daysOfWeek
  const allowedDays = Array.isArray(session.daysOfWeek) && session.daysOfWeek.length > 0
    ? new Set(session.daysOfWeek)
    : null;

  // If session is a single timed occurrence (including overnight spanning startDate -> startDate+1)
  if (!session.dateOnly && session.startDateTime) {
    const startMs = Date.parse(session.startDateTime);
    let endMs;
    if (session.endDateTime) {
      endMs = Date.parse(session.endDateTime);
    } else {
      // If only start time is known on a single date, treat as point-in-time (+1 min) so we don't invent duration
      endMs = startMs + 60 * 1000;
    }

    if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
      // Check if this is a multi-day span with daily hours vs a single continuous/overnight occurrence
      const isSingleOrOvernight =
        sessStartDate === sessEndDate ||
        (session.isOvernight && addDaysIso(sessStartDate, 1) === sessEndDate);

      if (isSingleOrOvernight) {
        return startMs <= targetEndMs && endMs >= targetStartMs;
      }

      // Multi-day span with daily opening hours (e.g., 09:00–21:00 each day between startDate and endDate)
      for (const dateIso of targetDates) {
        if (dateIso < sessStartDate || dateIso > sessEndDate) continue;
        const p = parseIsoDate(dateIso);
        if (allowedDays && p && !allowedDays.has(p.dayOfWeek)) continue;

        if (session.startTime && session.endTime) {
          const dayStartMs = sgLocalToUtcMs(dateIso, `${session.startTime}:00`);
          const crossesMidnight = session.endTime < session.startTime;
          const endDateForDay = crossesMidnight ? addDaysIso(dateIso, 1) : dateIso;
          const dayEndMs = sgLocalToUtcMs(endDateForDay, `${session.endTime}:00`);
          if (dayStartMs <= targetEndMs && dayEndMs >= targetStartMs) {
            return true;
          }
        } else {
          return true;
        }
      }
      return false;
    }
  }

  // Date-only listing or multi-day run without exact showtimes
  for (const dateIso of targetDates) {
    if (dateIso < sessStartDate || dateIso > sessEndDate) continue;
    const p = parseIsoDate(dateIso);
    if (allowedDays && p && !allowedDays.has(p.dayOfWeek)) continue;
    // Note: if Friday evening is filtered specifically on a date-only listing with no known time,
    // we still include it if the event covers Friday, and the UI clearly labels "Time TBC / check organiser".
    return true;
  }
  return false;
}

/**
 * Compute sortable epoch ms for an event's earliest matching session within the selected window.
 */
export function getEventSortTimestamp(event, window) {
  const matching = (event.sessions || []).filter((s) => sessionOverlapsWindow(s, window, 'all'));
  const candidates = matching.length > 0 ? matching : (event.sessions || []);
  let earliest = Number.MAX_SAFE_INTEGER;

  for (const s of candidates) {
    if (!s.dateOnly && s.startDateTime) {
      const startMs = Date.parse(s.startDateTime);
      if (!Number.isNaN(startMs)) {
        // For multi-day events that started earlier, sort by their opening time on the first active weekend day
        if (startMs < window.windowStartMs && s.endDate && s.endDate >= window.startDate) {
          const effectiveDate = window.activeDates.find((d) => d >= s.startDate && d <= s.endDate) || window.startDate;
          const t = s.startTime ? `${s.startTime}:00` : '09:00:00';
          const clampedMs = sgLocalToUtcMs(effectiveDate, t);
          if (clampedMs < earliest) earliest = clampedMs;
        } else if (startMs < earliest) {
          earliest = startMs;
        }
        continue;
      }
    }
    const effectiveDate =
      window.activeDates.find((d) => d >= s.startDate && d <= (s.endDate || s.startDate)) ||
      s.startDate;
    const fallbackMs = sgLocalToUtcMs(effectiveDate, '23:59:00');
    if (!Number.isNaN(fallbackMs) && fallbackMs < earliest) {
      earliest = fallbackMs;
    }
  }

  return earliest;
}

/**
 * Parse a 12h or 24h time string such as "7pm", "7.30pm", "9.00am", "19:30", "10:00 AM" into "HH:MM".
 */
export function parseTimeTo24h(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  const m12 = cleaned.match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm)$/);
  if (m12) {
    let hour = Number(m12[1]);
    const min = m12[2] ? Number(m12[2]) : 0;
    const meridiem = m12[3];
    if (hour < 1 || hour > 12 || min < 0 || min > 59) return null;
    if (meridiem === 'pm' && hour !== 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  const m24 = cleaned.match(/^(\d{1,2})[:.](\d{2})$/);
  if (m24) {
    const hour = Number(m24[1]);
    const min = Number(m24[2]);
    if (hour < 0 || hour > 23 || min < 0 || min > 59) return null;
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return null;
}

const MONTH_NAME_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

/**
 * Parse common Singapore date strings:
 * - "20 Nov 2026", "Fri, 20 Nov 2026", "Nov 02, 2026", "29 November 2026", "27 Nov" (inferred year)
 */
export function parseFlexibleSgDate(raw, referenceNow = new Date()) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw
    .replace(/^(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*,?\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return parseIsoDate(s) ? s : null;
  }

  // DD MMM YYYY (e.g., 20 Nov 2026)
  let m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = MONTH_NAME_MAP[m[2].toLowerCase()];
    const year = Number(m[3]);
    if (month && day >= 1 && day <= 31) {
      const iso = formatIsoDate(year, month, day);
      return parseIsoDate(iso) ? iso : null;
    }
  }

  // MMM DD, YYYY (e.g., Nov 02, 2026)
  m = s.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const month = MONTH_NAME_MAP[m[1].toLowerCase()];
    const day = Number(m[2]);
    const year = Number(m[3]);
    if (month && day >= 1 && day <= 31) {
      const iso = formatIsoDate(year, month, day);
      return parseIsoDate(iso) ? iso : null;
    }
  }

  // DD MMM without year (e.g., "27 Nov" -> infer nearest upcoming year relative to referenceNow)
  m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\.?$/);
  if (m) {
    const day = Number(m[1]);
    const month = MONTH_NAME_MAP[m[2].toLowerCase()];
    if (month && day >= 1 && day <= 31) {
      const sg = getSingaporeParts(referenceNow);
      let year = sg.year;
      // Handle Dec -> Jan year rollover (e.g., in Nov/Dec, "3 Jan" means next year)
      if (sg.month >= 10 && month <= 3) {
        year += 1;
      } else if (sg.month <= 2 && month >= 11) {
        year -= 1;
      }
      const iso = formatIsoDate(year, month, day);
      return parseIsoDate(iso) ? iso : null;
    }
  }

  return null;
}
