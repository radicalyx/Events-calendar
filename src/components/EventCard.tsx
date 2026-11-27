import { useState } from 'react';
import { Bookmark, ExternalLink, ArrowUpRight } from 'lucide-react';
import { CATEGORY_META, type WeekendEvent } from '../types/events';
import {
  formatEventTimingHeadline,
  formatPriceLabel,
  formatSgTimestamp,
  isSafeHttpUrl,
} from '../utils/formatters';

interface EventCardProps {
  event: WeekendEvent;
  isSaved: boolean;
  onToggleSave: (event: WeekendEvent) => void;
  onOpenDetail: (event: WeekendEvent) => void;
}

export function EventCard({ event, isSaved, onToggleSave, onOpenDetail }: EventCardProps) {
  const primaryCategory = event.categories[0] || 'Cultural';
  const meta = CATEGORY_META[primaryCategory];
  const [imgFailed, setImgFailed] = useState(false);

  const hasPermittedEventPhoto = Boolean(event.imageUrl && isSafeHttpUrl(event.imageUrl) && !imgFailed);
  const displaySrc = hasPermittedEventPhoto ? event.imageUrl! : meta.artworkUrl;
  const isPlaceholder = !hasPermittedEventPhoto;

  const timingHeadline = formatEventTimingHeadline(event);
  const priceLabel = formatPriceLabel(event);
  const safeBookingUrl = isSafeHttpUrl(event.bookingUrl) ? event.bookingUrl : null;
  const safeSourceUrl = isSafeHttpUrl(event.sourceUrl) ? event.sourceUrl : null;

  return (
    <article className="group flex flex-col bg-white border border-[#E7E3DC] rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 focus-within:border-[#0F766E]">
      {/* Media frame: 4:3 category artwork or permitted photo with explicit caption */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F2EFE9]">
        {!imgFailed || isPlaceholder ? (
          <img
            src={displaySrc}
            alt={
              isPlaceholder
                ? `Editorial category illustration for ${primaryCategory} events in Singapore`
                : `${event.title} at ${event.venueName}`
            }
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${meta.fallbackBg} p-6 text-center text-white`}
          >
            <span className="font-display text-xl font-medium tracking-tight">{primaryCategory}</span>
            <span className="mt-1 text-xs text-white/80">Singapore Weekend</span>
          </div>
        )}

        {/* Measured scrim for crisp corner caption contrast */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/30 to-transparent"
          aria-hidden="true"
        />

        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-medium text-white/95">
          <span className="truncate">
            {isPlaceholder ? `Category artwork · ${primaryCategory}` : `Image via ${event.sourceName}`}
          </span>
          {event.status !== 'scheduled' && event.status !== 'unknown' && (
            <span className="shrink-0 bg-black/70 px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wide text-amber-200">
              {event.status}
            </span>
          )}
        </div>

        {/* Save toggle button (44px accessible hit target) */}
        <button
          type="button"
          onClick={() => onToggleSave(event)}
          aria-pressed={isSaved}
          aria-label={isSaved ? `Remove ${event.title} from saved events` : `Save ${event.title} to your weekend list`}
          className={`absolute top-2.5 right-2.5 flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
            isSaved
              ? 'border-[#0F766E] bg-[#0F766E] text-white'
              : 'border-black/15 bg-white/92 text-[#171614] hover:bg-white'
          }`}
        >
          <Bookmark className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Card content */}
      <div className="flex flex-1 flex-col p-5">
        {/* Clean unboxed category & data mode kicker (Zero-pill discipline) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#57534E]">
          {event.categories.map((cat, idx) => (
            <span key={cat} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true" className="text-[#C7C1B7]">·</span>}
              <span className={CATEGORY_META[cat].textAccent}>{cat}</span>
            </span>
          ))}
          <span aria-hidden="true" className="text-[#C7C1B7]">·</span>
          <span className="text-[#57534E]">
            {event.dataMode === 'snapshot' ? 'Verified snapshot' : 'Live listing'}
          </span>
        </div>

        {/* Title */}
        <h3 className="mt-2 font-display text-[1.2rem] font-semibold leading-snug text-[#171614]">
          <button
            type="button"
            onClick={() => onOpenDetail(event)}
            className="text-left transition-colors hover:text-[#0F766E] focus-visible:underline"
          >
            {event.title}
          </button>
        </h3>

        {/* Key operational facts: date/time, venue/area, price */}
        <dl className="mt-3 space-y-1.5 text-[13px] text-[#3F3B36]">
          <div className="flex items-baseline gap-2">
            <dt className="sr-only">When</dt>
            <dd className="font-medium text-[#171614] tabular-nums">{timingHeadline}</dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="sr-only">Where</dt>
            <dd className="text-[#4B4640]">
              {event.venueName}
              <span className="text-[#9E978D]" aria-hidden="true"> · </span>
              <span>{event.area}</span>
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-0.5">
            <dt className="sr-only">Admission</dt>
            <dd
              className={`font-semibold tabular-nums ${
                event.isFree === true ? 'text-[#047857]' : 'text-[#171614]'
              }`}
            >
              {priceLabel}
            </dd>
            {event.familyFriendly && (
              <>
                <span className="text-[#C7C1B7]" aria-hidden="true">·</span>
                <span className="text-xs text-[#57534E]">Family-friendly</span>
              </>
            )}
            {event.ageSuitability && (
              <>
                <span className="text-[#C7C1B7]" aria-hidden="true">·</span>
                <span className="text-xs text-[#57534E]">{event.ageSuitability}</span>
              </>
            )}
          </div>
        </dl>

        {/* Short factual description */}
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#57534E]">
          {event.description}
        </p>

        {/* Footer metadata, social post links & actions */}
        <div className="mt-auto pt-4">
          <div className="border-t border-[#EFECE6] pt-3.5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#6B655D]">
              <div className="min-w-0 truncate">
                {safeSourceUrl ? (
                  <a
                    href={safeSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 underline decoration-[#D4CEC4] underline-offset-2 hover:text-[#171614] hover:decoration-[#171614]"
                  >
                    <span className="truncate">{event.sourceName}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="truncate">{event.sourceName}</span>
                )}
              </div>
              <span className="shrink-0 tabular-nums" title={`Last checked: ${formatSgTimestamp(event.lastVerifiedAt)}`}>
                {event.dataMode === 'snapshot'
                  ? `Checked ${formatSgTimestamp(event.lastVerifiedAt).split(',')[0]}`
                  : 'Verified live'}
              </span>
            </div>

            {/* Social media post discovery links (Facebook, Instagram, TikTok — zero-pill inline links) */}
            {event.socialMedia && event.socialMedia.postSearches.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B655D]">
                <span className="font-medium text-[#57534E]">Social posts:</span>
                {(['facebook', 'instagram', 'tiktok'] as const).map((platform, idx) => {
                  const official = event.socialMedia?.channels.find((c) => c.platform === platform);
                  const search = event.socialMedia?.postSearches.find((s) => s.platform === platform);
                  const href = official?.url || search?.url;
                  if (!isSafeHttpUrl(href)) return null;
                  const label =
                    platform === 'facebook'
                      ? 'Facebook'
                      : platform === 'instagram'
                        ? 'Instagram'
                        : 'TikTok';
                  return (
                    <span key={platform} className="inline-flex items-center gap-2">
                      {idx > 0 && <span aria-hidden="true" className="text-[#D4CEC4]">·</span>}
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={
                          official
                            ? `Official ${label} (${official.handle})`
                            : `Search ${label} posts for ${event.title}`
                        }
                        className="font-medium text-[#3F3B36] underline decoration-[#D4CEC4] underline-offset-2 transition-colors hover:text-[#0F766E] hover:decoration-[#0F766E]"
                      >
                        {label}
                      </a>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="mt-3 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenDetail(event)}
                className="flex-1 rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-3.5 py-2 text-xs font-semibold text-[#171614] transition-colors hover:border-[#171614] hover:bg-white whitespace-nowrap"
              >
                View details
              </button>
              {safeBookingUrl && (
                <a
                  href={safeBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#171614] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] whitespace-nowrap"
                >
                  <span>Official details</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
