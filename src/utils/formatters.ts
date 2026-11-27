import type { EventCategory, EventSession, FilterState, WeekendEvent } from '../types/events';
import { ALL_CATEGORIES } from '../types/events';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatIsoDateShort(isoDate: string, includeYear = false): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const dow = DAYS_SHORT[dt.getUTCDay()];
  const mon = MONTHS_SHORT[mo - 1];
  return includeYear ? `${dow}, ${d} ${mon} ${y}` : `${dow}, ${d} ${mon}`;
}

export function formatTime12h(hhmm: string | null): string | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}:00 ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Render an accurate, honest Singapore time summary for a session without ever inventing missing times.
 */
export function formatSessionLine(session: EventSession): string {
  const sameDay = !session.endDate || session.startDate === session.endDate;
  const startLabel = formatIsoDateShort(session.startDate, false);
  const endLabel = formatIsoDateShort(session.endDate, session.endDate.slice(0, 4) !== session.startDate.slice(0, 4));

  const startT = formatTime12h(session.startTime);
  const endT = formatTime12h(session.endTime);

  if (sameDay) {
    if (session.dateOnly || !startT) {
      return `${startLabel} · Time TBC (SGT)`;
    }
    if (endT) {
      return `${startLabel} · ${startT} – ${endT} SGT${session.isOvernight ? ' (overnight)' : ''}`;
    }
    return `${startLabel} · ${startT} SGT`;
  }

  // Multi-day or overnight session
  if (session.isOvernight && startT && endT) {
    return `${startLabel} ${startT} – ${endLabel} ${endT} SGT (overnight)`;
  }

  if (startT && endT) {
    return `${startLabel} – ${endLabel} · ${startT} – ${endT} SGT`;
  }

  return `${startLabel} – ${endLabel} · Hours vary (check organiser)`;
}

export function formatEventTimingHeadline(event: WeekendEvent): string {
  const sessions = event.matchingSessions && event.matchingSessions.length > 0
    ? event.matchingSessions
    : event.sessions;

  if (!sessions || sessions.length === 0) {
    return 'Date & time TBC — confirm with organiser';
  }

  if (sessions.length === 1) {
    return formatSessionLine(sessions[0]);
  }

  const first = formatSessionLine(sessions[0]);
  return `${first} (+${sessions.length - 1} more session${sessions.length > 2 ? 's' : ''})`;
}

/**
 * Format SGD price honestly. Missing prices are NEVER shown as "Free".
 */
export function formatPriceLabel(event: WeekendEvent): string {
  if (event.isFree === true) {
    return 'Free';
  }
  if (event.priceMin !== null && event.priceMax !== null) {
    if (event.priceMin === event.priceMax) {
      return `S$${formatMoney(event.priceMin)}`;
    }
    return `S$${formatMoney(event.priceMin)} – S$${formatMoney(event.priceMax)}`;
  }
  if (event.priceMin !== null) {
    return `From S$${formatMoney(event.priceMin)}`;
  }
  if (event.isFree === false) {
    return 'Ticketed · Price unavailable';
  }
  return 'Price unavailable';
}

function formatMoney(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

/**
 * Format an ISO timestamp in Asia/Singapore local time for "Last checked" / "Retrieved" displays.
 */
export function formatSgTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Unavailable';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Unavailable';
  try {
    return new Intl.DateTimeFormat('en-SG', {
      timeZone: 'Asia/Singapore',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt) + ' SGT';
  } catch {
    return iso;
  }
}

export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export const DEFAULT_FILTERS: FilterState = {
  weekend: 'this',
  includeFriday: false,
  day: 'all',
  category: 'All',
  q: '',
  free: 'all',
  priceMax: '',
  area: 'all',
  familyFriendly: false,
  sort: 'date',
};

export function readFiltersFromUrl(search: string): FilterState {
  const params = new URLSearchParams(search);
  const rawCat = params.get('category') || 'All';
  const category = (ALL_CATEGORIES as string[]).includes(rawCat)
    ? (rawCat as EventCategory)
    : 'All';

  const rawDay = params.get('day') || 'all';
  const day = ['all', 'friday', 'saturday', 'sunday'].includes(rawDay)
    ? (rawDay as FilterState['day'])
    : 'all';

  const rawFree = params.get('free') || 'all';
  const free = ['all', 'free', 'paid'].includes(rawFree)
    ? (rawFree as FilterState['free'])
    : 'all';

  const rawSort = params.get('sort') || 'date';
  const sort = ['date', 'price', 'recent'].includes(rawSort)
    ? (rawSort as FilterState['sort'])
    : 'date';

  return {
    weekend: params.get('weekend') || 'this',
    includeFriday: params.get('includeFriday') === '1' || params.get('includeFriday') === 'true',
    day,
    category,
    q: params.get('q') || '',
    free,
    priceMax: params.get('priceMax') || '',
    area: params.get('area') || 'all',
    familyFriendly: params.get('familyFriendly') === '1' || params.get('familyFriendly') === 'true',
    sort,
  };
}

export function writeFiltersToSearchParams(filters: FilterState): string {
  const params = new URLSearchParams();
  if (filters.weekend && filters.weekend !== 'this') params.set('weekend', filters.weekend);
  if (filters.includeFriday) params.set('includeFriday', '1');
  if (filters.day !== 'all') params.set('day', filters.day);
  if (filters.category !== 'All') params.set('category', filters.category);
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.free !== 'all') params.set('free', filters.free);
  if (filters.priceMax.trim()) params.set('priceMax', filters.priceMax.trim());
  if (filters.area !== 'all') params.set('area', filters.area);
  if (filters.familyFriendly) params.set('familyFriendly', '1');
  if (filters.sort !== 'date') params.set('sort', filters.sort);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

const SAVED_STORAGE_KEY = 'sg_weekend_saved_events_v1';

export function loadSavedEvents(): Record<string, WeekendEvent> {
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, WeekendEvent>;
    }
    return {};
  } catch {
    return {};
  }
}

export function persistSavedEvents(map: Record<string, WeekendEvent>): void {
  try {
    window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
