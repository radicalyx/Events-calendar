/**
 * Live connector for Singapore Chinese Cultural Centre (SCCC) official public events calendar.
 * Source: https://singaporeccc.org.sg/events/
 */

import { safeFetch, sanitiseText } from '../http.js';
import { normalizeEvent } from '../dedupe.js';
import { parseFlexibleSgDate } from '../weekend.js';

const EVENTS_URL = 'https://singaporeccc.org.sg/events/';

export const singaporeCccProvider = {
  id: 'singapore-ccc',
  name: 'Singapore Chinese Cultural Centre',
  accessMethod: 'Public official calendar listing',
  requiresConfig: false,
  requiredEnvVars: [],
  dataMode: 'live',
  sourcePriority: 1,
  attributionUrl: EVENTS_URL,
  cacheSeconds: 1800,

  isConfigured() {
    return true;
  },

  async fetchEvents({ now = new Date() } = {}) {
    const retrievedAt = new Date().toISOString();
    const res = await safeFetch(EVENTS_URL, { expectJson: false, timeoutMs: 6500 });
    const html = res.text;
    const chunks = html.split('item-card-happening__img').slice(1);
    const events = [];

    for (const chunk of chunks) {
      const linkMatch = chunk.match(/<a[^>]+href="(https:\/\/singaporeccc\.org\.sg\/events\/[^"]+)"/i);
      const titleMatch = chunk.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (!linkMatch || !titleMatch) continue;

      const title = sanitiseText(titleMatch[1], 180);
      if (!title) continue;

      // Skip programmes exclusively for schools/preschools travelling trunks when clearly institutional
      if (/preschool\s+travelling\s+trunk|programme\s+for\s+schools/i.test(title)) {
        continue;
      }

      const startWrap = chunk.match(/<span class="date-start-wrapper">([\s\S]*?)<\/span>/i);
      const endWrap = chunk.match(/<span class="date-end-wrapper">([\s\S]*?)<\/span>/i);

      const startDate = startWrap ? parseFlexibleSgDate(sanitiseText(startWrap[1], 40), now) : null;
      const endDate = endWrap ? parseFlexibleSgDate(sanitiseText(endWrap[1], 40), now) : startDate;
      if (!startDate) continue;

      const locMatch = chunk.match(/<div class="location-event[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i);
      const rawLoc = locMatch ? sanitiseText(locMatch[1], 100) : '';
      const venueName = rawLoc
        ? rawLoc.toUpperCase().includes('SCCC')
          ? rawLoc.replace(/\bSCCC\b/g, 'Singapore Chinese Cultural Centre')
          : `${rawLoc}, Singapore Chinese Cultural Centre`
        : 'Singapore Chinese Cultural Centre';

      const descMatch = chunk.match(/<\/h3>\s*<\/a>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
      const description = descMatch ? sanitiseText(descMatch[1], 360) : '';

      const isMultiDay = Boolean(endDate && endDate > startDate);
      const mentionsFree = /\bfree admission\b|\bfree entry\b|\bfree\b/i.test(description);

      events.push(
        normalizeEvent(
          {
            externalId: linkMatch[1].replace(/^https:\/\/singaporeccc\.org\.sg\/events\//, '').replace(/\/$/, ''),
            title,
            description,
            rawGenres: ['Cultural'],
            defaultCategory: 'Cultural',
            sessions: [
              {
                startDate,
                endDate: endDate && endDate >= startDate ? endDate : startDate,
                startTime: null,
                endTime: null,
                startDateTime: null,
                endDateTime: null,
                dateOnly: true,
                isOvernight: false,
                isRecurring: isMultiDay,
                hoursNote: isMultiDay
                  ? 'Multi-day programme — confirm daily opening hours or session times on SCCC website'
                  : 'Time TBC — confirm on SCCC event page',
              },
            ],
            venueName,
            address: '1 Straits Boulevard, Singapore 018906',
            area: 'Downtown Core',
            latitude: 1.2757,
            longitude: 103.8495,
            isFree: mentionsFree ? true : 'unknown',
            priceNotes: mentionsFree
              ? 'Free admission indicated; confirm if pre-registration is required.'
              : 'Check SCCC event page for admission details.',
            sourceUrl: linkMatch[1],
            bookingUrl: linkMatch[1],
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
    const res = await safeFetch(EVENTS_URL, { method: 'HEAD', timeoutMs: 4500, maxRetries: 0 });
    return {
      ok: res.status >= 200 && res.status < 400,
      statusCode: res.status,
      latencyMs: Date.now() - start,
    };
  },
};
