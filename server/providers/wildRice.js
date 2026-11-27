/**
 * Live connector for Wild Rice Singapore official theatre calendar.
 * Source: https://www.wildrice.com.sg/whats-on/
 */

import { safeFetch, sanitiseText } from '../http.js';
import { normalizeEvent } from '../dedupe.js';
import { parseFlexibleSgDate } from '../weekend.js';

const WHATS_ON_URL = 'https://www.wildrice.com.sg/whats-on/';

function parseWildRiceDateRange(text, now) {
  const clean = sanitiseText(text, 120);
  if (!clean) return null;

  // Pattern: "12 Nov – 27 Dec 2026" or "6 Mar – 14 Mar 2027" or "27 Dec 2026"
  const rangeParts = clean.split(/\s*(?:–|-|—|to)\s+/i);
  if (rangeParts.length >= 2) {
    const endIso = parseFlexibleSgDate(rangeParts[1], now);
    if (!endIso) return null;
    const endYear = endIso.slice(0, 4);
    let startIso = parseFlexibleSgDate(rangeParts[0], now);
    if (!startIso) {
      startIso = parseFlexibleSgDate(`${rangeParts[0]} ${endYear}`, now);
    }
    if (!startIso) return null;
    return { startDate: startIso, endDate: endIso >= startIso ? endIso : startIso };
  }

  const single = parseFlexibleSgDate(clean, now);
  if (single) return { startDate: single, endDate: single };
  return null;
}

export const wildRiceProvider = {
  id: 'wild-rice',
  name: 'Wild Rice Singapore',
  accessMethod: 'Public official theatre season listing',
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
    const events = [];
    const seenUrls = new Set();

    // Match heading links to /event/... followed by date heading & description block
    const pattern =
      /<h[23][^>]*class="[^"]*elementor-heading-title[^"]*"[^>]*>\s*<a[^>]+href="(https:\/\/www\.wildrice\.com\.sg\/event\/[^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h[23]>([\s\S]{0,2200})/gi;

    let m;
    while ((m = pattern.exec(html)) !== null) {
      const eventUrl = m[1];
      if (seenUrls.has(eventUrl)) continue;
      seenUrls.add(eventUrl);

      const rawTitle = sanitiseText(m[2], 160);
      if (!rawTitle) continue;
      // Convert ALL CAPS titles into natural Title Case
      const title =
        rawTitle === rawTitle.toUpperCase() && rawTitle.length > 4
          ? rawTitle
              .toLowerCase()
              .replace(/(^|\s|[-–(])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`)
          : rawTitle;

      const tail = m[3];
      const dateMatch = tail.match(/<h4[^>]*class="[^"]*elementor-heading-title[^"]*"[^>]*>([\s\S]*?)<\/h4>/i);
      const parsedRange = dateMatch ? parseWildRiceDateRange(dateMatch[1], now) : null;
      if (!parsedRange) continue;

      const descMatch = tail.match(/elementor-widget-text-editor[\s\S]*?<div class="elementor-widget-container">([\s\S]*?)<\/div>/i);
      const description = descMatch ? sanitiseText(descMatch[1], 380) : '';

      const isMultiDay = parsedRange.endDate > parsedRange.startDate;

      events.push(
        normalizeEvent(
          {
            externalId: eventUrl.replace(/^https:\/\/www\.wildrice\.com\.sg\/event\//, '').replace(/\/$/, ''),
            title,
            description,
            rawGenres: ['Theatre', 'Performances'],
            defaultCategory: 'Performances',
            sessions: [
              {
                startDate: parsedRange.startDate,
                endDate: parsedRange.endDate,
                startTime: null,
                endTime: null,
                startDateTime: null,
                endDateTime: null,
                dateOnly: true,
                isOvernight: false,
                isRecurring: isMultiDay,
                hoursNote: isMultiDay
                  ? 'Season run — showtimes vary by day (typically matinees & evenings); check Wild Rice for specific weekend seats'
                  : 'Confirm showtime on Wild Rice official page',
              },
            ],
            venueName: 'Wild Rice @ Funan (The Ngee Ann Kongsi Theatre)',
            address: '107 North Bridge Road, #04-08 Funan, Singapore 179105',
            area: 'Civic District',
            latitude: 1.2913,
            longitude: 103.8499,
            isFree: false,
            priceNotes: 'Ticketed theatre production; confirm SGD seat tiers on Wild Rice / SISTIC.',
            sourceUrl: eventUrl,
            bookingUrl: eventUrl,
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
