import { useEffect, useRef } from 'react';
import { X, Bookmark, ExternalLink, ArrowUpRight, AlertCircle } from 'lucide-react';
import { CATEGORY_META, type WeekendEvent } from '../types/events';
import {
  formatPriceLabel,
  formatSessionLine,
  formatSgTimestamp,
  isSafeHttpUrl,
} from '../utils/formatters';

interface EventDetailDrawerProps {
  event: WeekendEvent | null;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (event: WeekendEvent) => void;
}

export function EventDetailDrawer({
  event,
  isSaved,
  onClose,
  onToggleSave,
}: EventDetailDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!event) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [event, onClose]);

  if (!event) return null;

  const primaryCategory = event.categories[0] || 'Cultural';
  const meta = CATEGORY_META[primaryCategory];
  const hasPermittedEventPhoto = Boolean(event.imageUrl && isSafeHttpUrl(event.imageUrl));
  const artworkSrc = hasPermittedEventPhoto ? event.imageUrl! : meta.artworkUrl;
  const safeBookingUrl = isSafeHttpUrl(event.bookingUrl) ? event.bookingUrl : null;
  const sessionsToDisplay =
    event.matchingSessions && event.matchingSessions.length > 0
      ? event.matchingSessions
      : event.sessions;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-[#FAF8F4] text-[#171614] shadow-2xl">
        {/* Sticky drawer top header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#E7E3DC] bg-[#FAF8F4]/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-2 text-xs font-medium text-[#57534E]">
            {event.categories.map((cat, idx) => (
              <span key={cat} className="inline-flex items-center gap-2">
                {idx > 0 && <span aria-hidden="true" className="text-[#C7C1B7]">·</span>}
                <span className={CATEGORY_META[cat].textAccent}>{cat}</span>
              </span>
            ))}
            <span aria-hidden="true" className="text-[#C7C1B7]">·</span>
            <span>{event.dataMode === 'snapshot' ? 'Verified snapshot' : 'Live listing'}</span>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8D2C8] bg-white text-[#171614] transition-colors hover:border-[#171614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Visual header */}
        <div className="relative aspect-[16/9] w-full shrink-0 bg-[#EFECE6]">
          <img
            src={artworkSrc}
            alt={
              hasPermittedEventPhoto
                ? `${event.title} at ${event.venueName}`
                : `Editorial category artwork for ${primaryCategory}`
            }
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
            aria-hidden="true"
          />
          <p className="absolute bottom-2.5 left-6 right-6 text-xs text-white/95">
            {hasPermittedEventPhoto
              ? `Event image provided by ${event.sourceName}`
              : `Category illustration (${primaryCategory}) — does not depict the actual event`}
          </p>
        </div>

        {/* Main body */}
        <div className="flex-1 px-6 py-6 sm:px-8">
          <h2
            id="event-detail-title"
            className="font-display text-2xl font-semibold leading-tight text-[#171614] sm:text-3xl"
          >
            {event.title}
          </h2>

          <p className="mt-4 text-[15px] leading-relaxed text-[#3F3B36]">
            {event.description}
          </p>

          {/* Uncertainty or snapshot notice */}
          {(event.uncertaintyNote || event.dataMode === 'snapshot') && (
            <div className="mt-5 flex items-start gap-3 rounded-lg border border-[#E6D5B8] bg-[#FDF7EC] p-4 text-xs leading-relaxed text-[#6C4A15]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#5A3D10]">
                  {event.dataMode === 'snapshot'
                    ? `Verified snapshot (last checked ${formatSgTimestamp(event.lastVerifiedAt)})`
                    : 'Verification note'}
                </p>
                <p className="mt-0.5">
                  {event.uncertaintyNote ||
                    'This entry comes from a verified snapshot rather than a live API. Please confirm dates, timings, and availability directly with the organiser.'}
                </p>
              </div>
            </div>
          )}

          {/* Structured definition list (Museum / Editorial accession style) */}
          <dl className="mt-6 divide-y divide-[#E7E3DC] border-y border-[#E7E3DC] text-sm">
            <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-semibold text-[#6B655D]">Sessions (SGT)</dt>
              <dd className="mt-1.5 space-y-2 sm:col-span-2 sm:mt-0">
                {sessionsToDisplay.map((s, idx) => (
                  <div key={`${s.startDate}-${s.startTime || idx}`} className="tabular-nums">
                    <p className="font-medium text-[#171614]">{formatSessionLine(s)}</p>
                    {s.hoursNote && (
                      <p className="mt-0.5 text-xs text-[#57534E]">{s.hoursNote}</p>
                    )}
                  </div>
                ))}
              </dd>
            </div>

            <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-semibold text-[#6B655D]">Venue & area</dt>
              <dd className="mt-1.5 sm:col-span-2 sm:mt-0">
                <p className="font-medium text-[#171614]">{event.venueName}</p>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  {event.address ? `${event.address} · ${event.area}` : event.area}
                </p>
              </dd>
            </div>

            <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-semibold text-[#6B655D]">Admission (SGD)</dt>
              <dd className="mt-1.5 sm:col-span-2 sm:mt-0">
                <p
                  className={`font-semibold tabular-nums ${
                    event.isFree === true ? 'text-[#047857]' : 'text-[#171614]'
                  }`}
                >
                  {formatPriceLabel(event)}
                </p>
                {event.priceNotes && (
                  <p className="mt-0.5 text-xs text-[#57534E]">{event.priceNotes}</p>
                )}
              </dd>
            </div>

            {event.status !== 'unknown' && (
              <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-semibold text-[#6B655D]">Status</dt>
                <dd className="mt-1.5 capitalize font-medium text-[#171614] sm:col-span-2 sm:mt-0">
                  {event.status}
                </dd>
              </div>
            )}

            {event.ageSuitability && (
              <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-semibold text-[#6B655D]">Age suitability</dt>
                <dd className="mt-1.5 text-[#3F3B36] sm:col-span-2 sm:mt-0">
                  {event.ageSuitability}
                </dd>
              </div>
            )}

            {event.accessibilityNotes && (
              <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-semibold text-[#6B655D]">Accessibility</dt>
                <dd className="mt-1.5 text-[#3F3B36] sm:col-span-2 sm:mt-0">
                  {event.accessibilityNotes}
                </dd>
              </div>
            )}

            {event.socialMedia && (
              <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-semibold text-[#6B655D]">Social media posts</dt>
                <dd className="mt-1.5 space-y-3 sm:col-span-2 sm:mt-0">
                  {event.socialMedia.channels.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-[#57534E]">Official venue / organiser channels</p>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                        {event.socialMedia.channels.map((ch) =>
                          isSafeHttpUrl(ch.url) ? (
                            <a
                              key={`${ch.platform}-${ch.url}`}
                              href={ch.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] underline decoration-[#0F766E]/35 underline-offset-2 hover:decoration-[#0F766E]"
                            >
                              <span>
                                {ch.platform === 'facebook'
                                  ? 'Facebook'
                                  : ch.platform === 'instagram'
                                    ? 'Instagram'
                                    : 'TikTok'}
                                {ch.handle ? ` (${ch.handle})` : ''}
                              </span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          ) : null
                        )}
                      </div>
                    </div>
                  )}

                  {event.socialMedia.postSearches.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-[#57534E]">Find posts, reels & videos about this event</p>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                        {event.socialMedia.postSearches.map((ps) =>
                          isSafeHttpUrl(ps.url) ? (
                            <a
                              key={`${ps.platform}-search`}
                              href={ps.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#171614] underline decoration-[#D4CEC4] underline-offset-2 hover:text-[#0F766E] hover:decoration-[#0F766E]"
                            >
                              <span>{ps.label}</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          ) : null
                        )}
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] leading-relaxed text-[#78716C]">
                    Links open directly on Facebook, Instagram, and TikTok without requiring API keys or scraping behind platform logins.
                  </p>
                </dd>
              </div>
            )}

            <div className="py-4 sm:grid sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-semibold text-[#6B655D]">Source & provenance</dt>
              <dd className="mt-1.5 space-y-2 sm:col-span-2 sm:mt-0">
                {(event.provenance && event.provenance.length > 0
                  ? event.provenance
                  : [
                      {
                        providerId: 'primary',
                        sourceName: event.sourceName,
                        sourceUrl: event.sourceUrl,
                        dataMode: event.dataMode,
                        lastVerifiedAt: event.lastVerifiedAt,
                      },
                    ]
                ).map((prov, idx) => (
                  <div key={`${prov.providerId}-${idx}`} className="text-xs text-[#4B4640]">
                    {isSafeHttpUrl(prov.sourceUrl) ? (
                      <a
                        href={prov.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0F766E] underline decoration-[#0F766E]/40 underline-offset-2 hover:decoration-[#0F766E]"
                      >
                        <span>{prov.sourceName}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="font-semibold text-[#171614]">{prov.sourceName}</span>
                    )}
                    <p className="mt-0.5 text-[#6B655D] tabular-nums">
                      {prov.dataMode === 'snapshot' ? 'Snapshot verified: ' : 'Last checked: '}
                      {formatSgTimestamp(prov.lastVerifiedAt)}
                    </p>
                  </div>
                ))}
                <p className="text-xs text-[#78716C] tabular-nums">
                  Retrieved: {formatSgTimestamp(event.retrievedAt)}
                </p>
              </dd>
            </div>
          </dl>
        </div>

        {/* Sticky bottom CTA bar */}
        <div className="sticky bottom-0 flex items-center gap-3 border-t border-[#E7E3DC] bg-white px-6 py-4 sm:px-8">
          <button
            type="button"
            onClick={() => onToggleSave(event)}
            aria-pressed={isSaved}
            className={`inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              isSaved
                ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]'
                : 'border-[#D8D2C8] bg-white text-[#171614] hover:border-[#171614]'
            }`}
          >
            <Bookmark className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          {safeBookingUrl && (
            <a
              href={safeBookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#171614] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] whitespace-nowrap"
            >
              <span>Book or view official listing</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
