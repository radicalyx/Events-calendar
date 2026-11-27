/**
 * Live connector for Gardens by the Bay official public calendar JSON feed.
 * Source: https://www.gardensbythebay.com.sg/en/things-to-do/calendar-of-events.html
 * Robots policy: User-agent: * allowed.
 */

import { safeFetch, sanitiseText } from '../http.js';
import { normalizeEvent } from '../dedupe.js';
import {
  addDaysIso,
  getSingaporeParts,
  parseFlexibleSgDate,
  parseTimeTo24h,
  sgLocalToIsoString,
} from '../weekend.js';

const BASE_ORIGIN = 'https://www.gardensbythebay.com.sg';
const CALENDAR_JSON_BASE =
  'https://www.gardensbythebay.com.sg/en/things-to-do/calendar-of-events/_jcr_content/root/container/container_633597714/container/row_listing_multi.model.tag.all.all.all.page.p';

function extractSpanValue(html, className) {
  if (!html) return '';
  const re = new RegExp(`<span[^>]*class=["'][^"']*${className}[^"']*["'][^>]*>([\\s\\S]*?)<\\/span>`, 'i');
  const m = html.match(re);
  return m ? sanitiseText(m[1], 160) : '';
}

function parseGbtbSessions(dateText, hoursText, now) {
  const sgNow = getSingaporeParts(now);
  let startDate = null;
  let endDate = null;
  let isRecurring = false;

  const cleanDate = (dateText || '').replace(/\s+/g, ' ').trim();
  if (/^ongoing$/i.test(cleanDate)) {
    startDate = sgNow.isoDate;
    endDate = addDaysIso(sgNow.isoDate, 120);
    isRecurring = true;
  } else if (cleanDate.includes(' - ') || cleanDate.includes(' – ') || cleanDate.includes(' to ')) {
    const parts = cleanDate.split(/\s+(?:-|–|to)\s+/i);
    if (parts.length >= 2) {
      endDate = parseFlexibleSgDate(parts[1], now);
      const startHasYear = /\b\d{4}\b/.test(parts[0]);
      if (startHasYear) {
        startDate = parseFlexibleSgDate(parts[0], now);
      } else if (endDate) {
        const [eyStr, emStr] = endDate.split('-');
        const endYear = Number(eyStr);
        const endMonth = Number(emStr);
        // Try appending endYear first (e.g. "Thu, 23 Apr" + " 2027" for "23 Apr - 20 May 2027")
        let candidate = parseFlexibleSgDate(`${parts[0]} ${endYear}`, now);
        if (candidate && candidate > endDate) {
          // Cross-year range like "20 Nov - 3 Jan 2027"
          candidate = parseFlexibleSgDate(`${parts[0]} ${endYear - 1}`, now);
        }
        // Handle "5 - 6 Dec 2026" where startDate is day-only
        if (!candidate) {
          const dayOnly = parts[0].match(/(\d{1,2})\s*$/);
          if (dayOnly) {
            candidate = `${eyStr}-${emStr}-${String(Number(dayOnly[1])).padStart(2, '0')}`;
          }
        }
        startDate = candidate;
      } else {
        startDate = parseFlexibleSgDate(parts[0], now);
      }
    }
  } else if (cleanDate) {
    startDate = parseFlexibleSgDate(cleanDate, now);
    endDate = startDate;
  }

  if (!startDate) return [];
  if (!endDate || endDate < startDate) endDate = startDate;

  let startTime = null;
  let endTime = null;
  let isOvernight = false;
  let hoursNote = hoursText || null;

  if (hoursText) {
    const timeRange = hoursText.match(
      /(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))\s*(?:-|–|to)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))/i
    );
    if (timeRange) {
      startTime = parseTimeTo24h(timeRange[1]);
      endTime = parseTimeTo24h(timeRange[2]);
      if (startTime && endTime && endTime < startTime) {
        isOvernight = true;
      }
    } else {
      const singleTime = hoursText.match(/(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))/i);
      if (singleTime) {
        startTime = parseTimeTo24h(singleTime[1]);
      }
    }
  }

  const dateOnly = !startTime;
  const startDateTime = startTime ? sgLocalToIsoString(startDate, `${startTime}:00`) : null;
  const endDateTime = endTime
    ? sgLocalToIsoString(isOvernight ? addDaysIso(startDate, 1) : endDate, `${endTime}:00`)
    : null;

  return [
    {
      startDate,
      endDate,
      startTime,
      endTime,
      startDateTime,
      endDateTime,
      dateOnly,
      isOvernight,
      isRecurring: isRecurring || startDate !== endDate,
      hoursNote: hoursNote
        ? `Opening / event hours: ${hoursNote}`
        : 'Confirm daily timings on Gardens by the Bay',
      daysOfWeek: null,
    },
  ];
}

export const gardensByTheBayProvider = {
  id: 'gardens-by-the-bay',
  name: 'Gardens by the Bay',
  accessMethod: 'Public official calendar JSON feed',
  requiresConfig: false,
  requiredEnvVars: [],
  dataMode: 'live',
  sourcePriority: 1,
  attributionUrl: 'https://www.gardensbythebay.com.sg/en/things-to-do/calendar-of-events.html',
  cacheSeconds: 1800,

  isConfigured() {
    return true;
  },

  async fetchEvents({ now = new Date() } = {}) {
    const retrievedAt = new Date().toISOString();
    const collected = [];
    const maxPages = 3;

    for (let page = 1; page <= maxPages; page++) {
      const url = `${CALENDAR_JSON_BASE}${page}.op.and.json?limit=12`;
      const res = await safeFetch(url, { expectJson: true, timeoutMs: 6500 });
      const items = Array.isArray(res.json?.items) ? res.json.items : [];
      if (items.length === 0) break;

      for (const item of items) {
        const title = sanitiseText(item.title, 180);
        if (!title) continue;

        const dateText = extractSpanValue(item.info, 'gbb-event');
        const hoursText = extractSpanValue(item.info, 'gbb-hours');
        const locationText = extractSpanValue(item.info, 'gbb-location');
        const sessions = parseGbtbSessions(dateText, hoursText, now);
        if (sessions.length === 0) continue;

        const detail = sanitiseText(item.detail || item.note || '', 400);
        const subVenue = locationText ? `${locationText}, Gardens by the Bay` : 'Gardens by the Bay';
        const fullUrl = item.url ? new URL(item.url, BASE_ORIGIN).toString() : this.attributionUrl;

        // Only mark free if explicitly stated in official listing text
        const mentionsFree = /\bfree admission\b|\bfree entry\b|\badmission is free\b/i.test(`${detail} ${item.note || ''}`);
        const mentionsPaidConservatory = /flower dome|cloud forest|floral fantasy|christmas wonderland/i.test(
          `${subVenue} ${title}`
        );

        let isFree = 'unknown';
        let priceNotes = 'Check Gardens by the Bay for admission or ticket details.';
        if (mentionsFree && !mentionsPaidConservatory) {
          isFree = true;
          priceNotes = 'Free admission stated in official listing.';
        } else if (mentionsPaidConservatory) {
          isFree = false;
          priceNotes = 'Conservatory or event ticket required; check official site for resident/standard SGD rates.';
        }

        collected.push(
          normalizeEvent(
            {
              externalId: item.id || item.url,
              title,
              description: detail,
              rawGenres: [item.categoryLabel || '', 'Lifestyle'],
              defaultCategory: 'Lifestyle',
              sessions,
              venueName: subVenue,
              address: '18 Marina Gardens Drive, Singapore 018953',
              area: 'Marina Bay',
              latitude: 1.2816,
              longitude: 103.8636,
              isFree,
              priceNotes,
              sourceUrl: fullUrl,
              bookingUrl: fullUrl,
              status: 'scheduled',
              addedAt: item.publishDate || retrievedAt,
              lastVerifiedAt: retrievedAt,
            },
            {
              providerId: this.id,
              sourceName: this.name,
              sourcePriority: this.sourcePriority,
              dataMode: 'live',
              retrievedAt,
            }
          )
        );
      }

      const totalPages = Number(res.json?.totalPages || 1);
      if (page >= totalPages) break;
    }

    return collected;
  },

  async checkHealth() {
    const url = `${CALENDAR_JSON_BASE}1.op.and.json?limit=1`;
    const start = Date.now();
    const res = await safeFetch(url, { expectJson: true, timeoutMs: 4500, maxRetries: 0 });
    return {
      ok: Array.isArray(res.json?.items),
      statusCode: res.status,
      latencyMs: Date.now() - start,
    };
  },
};
