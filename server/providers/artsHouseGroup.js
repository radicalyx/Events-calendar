/**
 * Live connector for Arts House Group official public calendar
 * (Victoria Theatre & Concert Hall, The Arts House at the Old Parliament,
 * Drama Centre, Goodman Arts Centre, Aliwal Arts Centre, Stamford Arts Centre).
 * Source: https://artshouselimited.sg/whats-on
 */

import { safeFetch, sanitiseText } from '../http.js';
import { normalizeEvent, inferSingaporeArea } from '../dedupe.js';
import {
  parseFlexibleSgDate,
  parseTimeTo24h,
  sgLocalToIsoString,
} from '../weekend.js';

const BASE_ORIGIN = 'https://artshouselimited.sg';
const WHATS_ON_URL = 'https://artshouselimited.sg/whats-on';

const VENUE_ADDRESSES = {
  'the arts house': {
    address: '1 Old Parliament Lane, Singapore 179429',
    area: 'Civic District',
    lat: 1.2886,
    lng: 103.8507,
  },
  'victoria theatre': {
    address: '9 Empress Place, Singapore 179556',
    area: 'Civic District',
    lat: 1.2884,
    lng: 103.8516,
  },
  'drama centre': {
    address: '100 Victoria Street, #03-01 National Library Building, Singapore 188064',
    area: 'Bugis & Bras Basah',
    lat: 1.2974,
    lng: 103.8543,
  },
  'goodman arts centre': {
    address: '90 Goodman Road, Singapore 439053',
    area: 'Mountbatten & Kallang',
    lat: 1.3037,
    lng: 103.8842,
  },
  'aliwal arts centre': {
    address: '28 Aliwal Street, Singapore 199918',
    area: 'Kampong Glam',
    lat: 1.3022,
    lng: 103.8606,
  },
  'stamford arts centre': {
    address: '155 Waterloo Street, Singapore 187962',
    area: 'Bugis & Bras Basah',
    lat: 1.3007,
    lng: 103.8518,
  },
};

function lookupVenueMeta(venueName) {
  const lower = (venueName || '').toLowerCase();
  for (const [key, meta] of Object.entries(VENUE_ADDRESSES)) {
    if (lower.includes(key)) return meta;
  }
  return {
    address: null,
    area: inferSingaporeArea(venueName, ''),
    lat: null,
    lng: null,
  };
}

/**
 * Parse one or more Arts House time entries such as:
 * "27 Nov, Fri | 7pm"
 * "27 Nov, Fri | 7.30pm" + "28 Nov, Sat | 7.30pm"
 * "12 Nov – 29 Nov" or "29 Nov, Sun | 2pm, 5pm"
 */
function parseAhlTimeEntries(timeChunks, now) {
  const sessions = [];

  for (const rawChunk of timeChunks) {
    const clean = sanitiseText(rawChunk, 200);
    if (!clean) continue;

    // Pattern A: "27 Nov, Fri | 7.30pm" or "27 Nov 2026, Fri | 7pm - 9pm" or multiple times "3pm, 7.30pm"
    const pipeMatch = clean.match(/^(.+?)\s*\|\s*(.+)$/);
    if (pipeMatch) {
      const datePart = pipeMatch[1].replace(/,\s*(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*/gi, '').trim();
      const timePart = pipeMatch[2].trim();

      // Check if datePart is a range (e.g. "27 Nov - 29 Nov")
      let startDate = null;
      let endDate = null;
      if (/\s+(?:-|–|to)\s+/i.test(datePart)) {
        const [d1, d2] = datePart.split(/\s+(?:-|–|to)\s+/i);
        startDate = parseFlexibleSgDate(d1, now);
        endDate = parseFlexibleSgDate(d2, now);
      } else {
        startDate = parseFlexibleSgDate(datePart, now);
        endDate = startDate;
      }

      if (!startDate) continue;
      if (!endDate || endDate < startDate) endDate = startDate;

      // Check for time range "7pm - 9.30pm" vs comma-separated start times "2pm, 5pm"
      const rangeMatch = timePart.match(
        /(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))\s*(?:-|–|to)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))/i
      );
      if (rangeMatch) {
        const st = parseTimeTo24h(rangeMatch[1]);
        const et = parseTimeTo24h(rangeMatch[2]);
        if (st) {
          const isOvernight = Boolean(et && et < st);
          sessions.push({
            startDate,
            endDate,
            startTime: st,
            endTime: et,
            startDateTime: sgLocalToIsoString(startDate, `${st}:00`),
            endDateTime: et ? sgLocalToIsoString(endDate, `${et}:00`) : null,
            dateOnly: false,
            isOvernight,
            isRecurring: startDate !== endDate,
            hoursNote: startDate !== endDate ? `${timePart} across listed dates` : null,
          });
          continue;
        }
      }

      // Otherwise extract all individual start times on that date
      const times = [...timePart.matchAll(/(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))/gi)]
        .map((m) => parseTimeTo24h(m[1]))
        .filter(Boolean);

      if (times.length > 0) {
        for (const st of times) {
          sessions.push({
            startDate,
            endDate,
            startTime: st,
            endTime: null,
            startDateTime: sgLocalToIsoString(startDate, `${st}:00`),
            endDateTime: null,
            dateOnly: false,
            isOvernight: false,
            isRecurring: startDate !== endDate,
            hoursNote: null,
          });
        }
      } else {
        sessions.push({
          startDate,
          endDate,
          startTime: null,
          endTime: null,
          startDateTime: null,
          endDateTime: null,
          dateOnly: true,
          isOvernight: false,
          isRecurring: startDate !== endDate,
          hoursNote: timePart ? `Listed timing: ${timePart}` : 'Time TBC — confirm with organiser',
        });
      }
      continue;
    }

    // Pattern B: Date range without pipe
    const rangeParts = clean.split(/\s+(?:-|–|to)\s+/i);
    if (rangeParts.length >= 2) {
      const sDate = parseFlexibleSgDate(
        rangeParts[0].replace(/,\s*(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*/gi, ''),
        now
      );
      const eDate = parseFlexibleSgDate(
        rangeParts[1].replace(/,\s*(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*/gi, ''),
        now
      );
      if (sDate) {
        sessions.push({
          startDate: sDate,
          endDate: eDate && eDate >= sDate ? eDate : sDate,
          startTime: null,
          endTime: null,
          startDateTime: null,
          endDateTime: null,
          dateOnly: true,
          isOvernight: false,
          isRecurring: Boolean(eDate && eDate > sDate),
          hoursNote: 'Check official listing for specific session times',
        });
        continue;
      }
    }

    // Pattern C: Single date
    const singleDate = parseFlexibleSgDate(
      clean.replace(/,\s*(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*/gi, ''),
      now
    );
    if (singleDate) {
      sessions.push({
        startDate: singleDate,
        endDate: singleDate,
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: false,
        hoursNote: 'Time TBC — confirm with organiser',
      });
    }
  }

  return sessions;
}

export const artsHouseGroupProvider = {
  id: 'arts-house-group',
  name: 'Arts House Group',
  accessMethod: 'Public official venue calendar (Victoria Theatre, Arts House, Drama Centre & partner spaces)',
  requiresConfig: false,
  requiredEnvVars: [],
  dataMode: 'live',
  sourcePriority: 1,
  attributionUrl: WHATS_ON_URL,
  cacheSeconds: 1800,

  isConfigured() {
    return true;
  },

  async fetchEvents({ now = new Date() } = {}) {
    const retrievedAt = new Date().toISOString();
    const res = await safeFetch(WHATS_ON_URL, { expectJson: false, timeoutMs: 6500 });
    const html = res.text;
    const cards = html.split('<div class="articleLink-wrapper">').slice(1);
    const events = [];

    for (const card of cards) {
      const hrefMatch = card.match(/<a[^>]+class="articleLink"[^>]+href="([^"]+)"/i);
      const titleMatch = card.match(/<div class="article-title">[\s\S]*?<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
      if (!hrefMatch || !titleMatch) continue;

      const title = sanitiseText(titleMatch[1], 180);
      if (!title) continue;

      const excerptMatch = card.match(/<div class="article-excerpt">([\s\S]*?)<\/div>/i);
      const description = excerptMatch ? sanitiseText(excerptMatch[1], 400) : '';

      const genreMatches = [...card.matchAll(/<span class="genre-item[^"]*">([\s\S]*?)<\/span>/gi)];
      const rawGenres = genreMatches.map((m) => sanitiseText(m[1], 60)).filter(Boolean);

      const timeMatches = [...card.matchAll(/<div class="timelist[^"]*">([\s\S]*?)<\/div>/gi)];
      const timeStrings = timeMatches.map((m) => m[1]);
      const sessions = parseAhlTimeEntries(timeStrings, now);
      if (sessions.length === 0) continue;

      const locBlock = card.match(/<div class="event-location">([\s\S]*?)<\/div>\s*<\/div>/i);
      const venueName = locBlock
        ? sanitiseText(locBlock[1], 140) || 'Arts House Group Venue'
        : 'Arts House Group Venue';

      const venueMeta = lookupVenueMeta(venueName);
      const fullUrl = new URL(hrefMatch[1], BASE_ORIGIN).toString();
      const mentionsFree = /\bfree admission\b|\bfree entry\b|\bfree\b/i.test(description);

      events.push(
        normalizeEvent(
          {
            externalId: hrefMatch[1],
            title,
            description,
            rawGenres,
            defaultCategory: 'Performances',
            sessions,
            venueName,
            address: venueMeta.address,
            area: venueMeta.area,
            latitude: venueMeta.lat,
            longitude: venueMeta.lng,
            isFree: mentionsFree ? true : 'unknown',
            priceNotes: mentionsFree
              ? 'Free admission mentioned in summary; verify registration on official page.'
              : 'Ticket pricing listed on official Arts House Group / ticketing page.',
            sourceUrl: fullUrl,
            bookingUrl: fullUrl,
            status: 'scheduled',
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

    return events;
  },

  async checkHealth() {
    const start = Date.now();
    const res = await safeFetch(WHATS_ON_URL, { method: 'HEAD', timeoutMs: 4500, maxRetries: 0 });
    return {
      ok: res.status >= 200 && res.status < 400,
      statusCode: res.status,
      latencyMs: Date.now() - start,
    };
  },
};
