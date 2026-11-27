/**
 * Live connector for Singapore Art Museum (SAM) official public exhibitions listing.
 * Source: https://www.singaporeartmuseum.sg/art-events
 */

import { safeFetch, sanitiseText } from '../http.js';
import { normalizeEvent } from '../dedupe.js';
import { getSingaporeParts, parseFlexibleSgDate, sgLocalToIsoString } from '../weekend.js';

const BASE_ORIGIN = 'https://www.singaporeartmuseum.sg';
const ART_EVENTS_URL = 'https://www.singaporeartmuseum.sg/art-events';

export const singaporeArtMuseumProvider = {
  id: 'singapore-art-museum',
  name: 'Singapore Art Museum',
  accessMethod: 'Public official exhibitions listing',
  requiresConfig: false,
  requiredEnvVars: [],
  dataMode: 'live',
  sourcePriority: 1,
  attributionUrl: ART_EVENTS_URL,
  cacheSeconds: 1800,

  isConfigured() {
    return true;
  },

  async fetchEvents({ now = new Date() } = {}) {
    const retrievedAt = new Date().toISOString();
    const sgNow = getSingaporeParts(now);
    const res = await safeFetch(ART_EVENTS_URL, { expectJson: false, timeoutMs: 6500 });
    const html = res.text;
    const events = [];
    const seen = new Set();

    // Parse exhibition links with explicit "Ongoing until DD MMM YYYY" or date spans
    const linkPattern =
      /<a[^>]+href="((?:https:\/\/www\.singaporeartmuseum\.sg)?\/art-events\/(?:exhibitions|events)\/[^"]+)"[^>]*>([\s\S]{0,650}?)<\/a>/gi;

    let m;
    while ((m = linkPattern.exec(html)) !== null) {
      const fullUrl = new URL(m[1], BASE_ORIGIN).toString();
      const canonical = fullUrl.toLowerCase();
      if (seen.has(canonical)) continue;

      const inner = m[2];
      const text = sanitiseText(inner, 300);
      if (!text || /past exhibitions/i.test(text)) continue;

      const untilMatch = text.match(/ongoing\s+until\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
      const rangeMatch = text.match(
        /(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s*(?:-|–|to)\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i
      );

      let startDate = null;
      let endDate = null;
      if (rangeMatch) {
        startDate = parseFlexibleSgDate(rangeMatch[1], now);
        endDate = parseFlexibleSgDate(rangeMatch[2], now);
      } else if (untilMatch) {
        startDate = sgNow.isoDate;
        endDate = parseFlexibleSgDate(untilMatch[1], now);
      } else {
        // Skip entries without verifiable dates
        continue;
      }

      if (!startDate || !endDate || endDate < sgNow.isoDate) continue;
      seen.add(canonical);

      // Extract clean exhibition title
      const strongMatch = inner.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
      let title = strongMatch ? sanitiseText(strongMatch[1], 160) : text;
      title = title
        .replace(/^EXHIBITION\s*/i, '')
        .replace(/Ongoing\s+until[\s\S]*$/i, '')
        .trim();
      if (!title) continue;

      const isLearning = /learning gallery|primary school|contemporary primary/i.test(title);

      events.push(
        normalizeEvent(
          {
            externalId: new URL(fullUrl).pathname,
            title,
            description: isLearning
              ? 'Family-friendly contemporary art exhibition presented by Singapore Art Museum at Tanjong Pagar Distripark.'
              : 'Contemporary art exhibition presented by Singapore Art Museum at Tanjong Pagar Distripark. Confirm gallery hours and admission on the official exhibition page.',
            rawGenres: isLearning ? ['Cultural', 'Lifestyle'] : ['Cultural'],
            defaultCategory: 'Cultural',
            sessions: [
              {
                startDate,
                endDate,
                startTime: '10:00',
                endTime: '19:00',
                startDateTime: sgLocalToIsoString(startDate, '10:00:00'),
                endDateTime: sgLocalToIsoString(endDate, '19:00:00'),
                dateOnly: false,
                isOvernight: false,
                isRecurring: true,
                hoursNote: 'Standard SAM gallery hours: Daily 10:00 am – 7:00 pm (confirm special holiday hours)',
              },
            ],
            venueName: 'Singapore Art Museum at Tanjong Pagar Distripark',
            address: '39 Keppel Road, #01-02 Tanjong Pagar Distripark, Singapore 089065',
            area: 'Tanjong Pagar',
            latitude: 1.2725,
            longitude: 103.8375,
            isFree: 'unknown',
            priceNotes: 'Free general admission for Singapore Citizens & PRs on standard exhibitions; confirm special exhibition admission on SAM website.',
            sourceUrl: fullUrl,
            bookingUrl: fullUrl,
            familyFriendly: isLearning ? true : undefined,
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
    const res = await safeFetch(ART_EVENTS_URL, { method: 'HEAD', timeoutMs: 4500, maxRetries: 0 });
    return {
      ok: res.status >= 200 && res.status < 400,
      statusCode: res.status,
      latencyMs: Date.now() - start,
    };
  },
};
