import { useEffect, useRef, useState } from 'react';
import type { FocusEvent } from 'react';
import {
  computeCommentStats,
  formatCount,
  safeDate,
  selectTopRelevantComments,
} from '../lib/metrics';
import { usePrefersReducedMotion } from '../lib/motion';
import type { AnalysisResponse, Comment } from '../types';
import { EmptyState, MetricCard, PanelTitle, RevealSection, SectionHeader } from './SectionPrimitives';

const ROTATION_INTERVAL_MS = 2000;

function DemographicCard({ label, value, reason }: { label: string; value?: string; reason?: string }) {
  const unavailable = !value || value === 'unavailable';
  return (
    <article className="demographic-card">
      <span className="eyebrow">{label}</span>
      <strong>{unavailable ? 'Not available from public Reel data' : value}</strong>
      <p>{reason || 'Actual viewer demographics require authorized Instagram Insights data.'}</p>
    </article>
  );
}

function CommentCard({
  comment,
  rank,
  isMeaningfulText,
  variant = 'list',
}: {
  comment: Comment;
  rank: number;
  isMeaningfulText: boolean;
  variant?: 'carousel' | 'list';
}) {
  const author = comment.author?.trim() || 'unknown';
  const hasLikes = typeof comment.likes === 'number' && Number.isFinite(comment.likes);
  return (
    <article className={`comment-card ${variant === 'carousel' ? 'comment-card-carousel' : ''}`}>
      <div className="comment-rank-badge" aria-label={`Rank ${rank}`}>
        {String(rank).padStart(2, '0')}
      </div>
      <div className="comment-avatar" aria-hidden="true">
        {author.slice(0, 1).toUpperCase()}
      </div>
      <div className="comment-body">
        <div className="comment-head">
          <div className="comment-author-wrap">
            <strong>@{author}</strong>
            {!isMeaningfulText && <span className="comment-kind-pill">Emoji / short</span>}
          </div>
          <span>{safeDate(comment.timestamp)}</span>
        </div>
        <p className={variant === 'carousel' ? 'comment-text-clamped' : ''}>{comment.text}</p>
        <div className="comment-meta">
          <span>♡ {hasLikes ? `${formatCount(comment.likes)} likes` : 'Likes unavailable'}</span>
          {typeof comment.reply_count === 'number' && Number.isFinite(comment.reply_count) && (
            <span>↳ {formatCount(comment.reply_count)} replies</span>
          )}
        </div>
      </div>
    </article>
  );
}

export function AudienceSection({ result, comments }: { result: AnalysisResponse; comments: Comment[] }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isManuallyPaused, setIsManuallyPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocusWithin, setHasFocusWithin] = useState(false);
  const [manualAnnouncement, setManualAnnouncement] = useState('');
  const carouselCardRef = useRef<HTMLElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  const requested = result.comments_data?.requested;
  const extracted = result.comments_data?.extracted ?? comments.length;
  const demographics = result.audience_demographics;
  const coverage = typeof requested === 'number' && requested > 0 && typeof result.comments_data?.extracted === 'number'
    ? Math.min(100, (result.comments_data.extracted / requested) * 100)
    : null;

  // Calculations always use the complete retrieved dataset
  const stats = computeCommentStats(comments);
  // Ranked non-empty retrieved comments; top 10 cycle in carousel, all N shown when expanded
  const allRankedComments = selectTopRelevantComments(comments, Number.POSITIVE_INFINITY);
  const carouselComments = allRankedComments.slice(0, 10);
  const remainingCount = Math.max(0, allRankedComments.length - 10);
  const canExpand = remainingCount > 0;

  const slideCount = carouselComments.length;
  const safeIndex = slideCount > 0 ? activeIndex % slideCount : 0;
  const shouldAutoRotate =
    !isExpanded &&
    !isManuallyPaused &&
    !isHovered &&
    !hasFocusWithin &&
    !reducedMotion &&
    slideCount >= 2;

  useEffect(() => {
    if (!shouldAutoRotate) return;
    const intervalId = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, ROTATION_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [shouldAutoRotate, slideCount]);

  function announceSlide(targetIndex: number) {
    const entry = carouselComments[targetIndex];
    if (!entry) return;
    const author = entry.comment.author?.trim() || 'unknown';
    const text = (entry.comment.text ?? '').trim();
    const snippet = text.length > 90 ? `${text.slice(0, 90)}…` : text;
    setManualAnnouncement(`Comment ${targetIndex + 1} of ${slideCount} by @${author}: ${snippet}`);
  }

  function handlePrev() {
    if (slideCount < 2) return;
    const nextIdx = (safeIndex - 1 + slideCount) % slideCount;
    setActiveIndex(nextIdx);
    announceSlide(nextIdx);
  }

  function handleNext() {
    if (slideCount < 2) return;
    const nextIdx = (safeIndex + 1) % slideCount;
    setActiveIndex(nextIdx);
    announceSlide(nextIdx);
  }

  function handleSelectSlide(targetIndex: number) {
    if (targetIndex < 0 || targetIndex >= slideCount) return;
    setActiveIndex(targetIndex);
    announceSlide(targetIndex);
  }

  function handleTogglePause() {
    setIsManuallyPaused((prev) => {
      const next = !prev;
      setManualAnnouncement(next ? 'Comment auto-rotation paused.' : 'Comment auto-rotation resumed.');
      return next;
    });
  }

  function handleToggleExpand() {
    setIsExpanded((prev) => {
      const next = !prev;
      if (next) {
        setManualAnnouncement(`Expanded to show all ${allRankedComments.length} non-empty retrieved comments.`);
      } else {
        setActiveIndex(0);
        setManualAnnouncement('Collapsed to compact top 10 comment carousel.');
      }
      return next;
    });
  }

  function handleCardFocus() {
    setHasFocusWithin(true);
  }

  function handleCardBlur(event: FocusEvent<HTMLElement>) {
    const nextFocused = event.relatedTarget as Node | null;
    if (!nextFocused || !carouselCardRef.current?.contains(nextFocused)) {
      setHasFocusWithin(false);
    }
  }

  const language = result.audience_demographics?.comment_language_distribution;
  const errors = result.comments_data?.diagnostics?.errors ?? [];

  return (
    <RevealSection id="audience">
      <SectionHeader
        eyebrow="AUDIENCE SIGNALS"
        title="Audience intelligence & comments"
        description="Public comment signals and relevance-ranked comments from the retrieved sample, not a census of all audience opinions."
      />

      <div className="demographic-grid">
        <DemographicCard label="AGE DISTRIBUTION" value={demographics?.age_distribution?.status} reason={demographics?.age_distribution?.reason} />
        <DemographicCard label="GENDER DISTRIBUTION" value={demographics?.gender_distribution?.status} reason={demographics?.gender_distribution?.reason} />
        <DemographicCard label="GEOGRAPHIC DISTRIBUTION" value={demographics?.geographic_distribution?.status} reason={demographics?.geographic_distribution?.reason} />
      </div>

      <div className="audience-kpis">
        <MetricCard
          label="Comments requested"
          value={requested}
          detail="Configured collection limit"
          glyph="⌁"
          staggerIndex={0}
        />
        <MetricCard
          label="Comments retrieved"
          value={extracted}
          detail="Full retrieved comment sample"
          glyph="▤"
          staggerIndex={1}
        />
        <MetricCard
          label="Sample coverage"
          value={coverage}
          detail="Retrieved ÷ requested"
          glyph="◌"
          format="percent"
          staggerIndex={2}
        />
      </div>

      {errors.some((item) => item.error === 'replies_need_login') && (
        <div className="sample-note">
          The Actor reports that some of Instagram’s displayed count may be replies. Replies were not collected in this run.
        </div>
      )}

      <div className={`audience-grid ${isExpanded ? 'is-expanded' : ''}`}>
        <article
          ref={carouselCardRef}
          className="panel comments-unified-card"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onFocus={handleCardFocus}
          onBlur={handleCardBlur}
        >
          <PanelTitle
            eyebrow="RETRIEVED COMMENTS · SAMPLE-BASED"
            title="Audience Comments"
            action={
              <span className="sample-tag">
                {allRankedComments.length} NON-EMPTY AVAILABLE
              </span>
            }
          />

          <div className="comments-meta-bar">
            <p className="comments-card-subtitle">
              Ranked by engagement &amp; textual relevance across {stats.total} retrieved comments.
            </p>
            <div className="comment-groups compact-groups" aria-label="Full dataset breakdown">
              <span>{stats.textCount} text</span>
              <span>{stats.emojiOnlyCount} emoji-only</span>
              <span>{stats.blankCount} blank</span>
            </div>
          </div>

          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {manualAnnouncement}
          </div>

          {slideCount === 0 ? (
            <EmptyState
              text={comments.length ? 'Only blank comments were returned in this sample.' : 'No comments were returned.'}
            />
          ) : !isExpanded ? (
            <div className="comments-carousel-shell" id="comments-feed-list">
              <div
                className="carousel-viewport"
                role="region"
                aria-roledescription="carousel"
                aria-label="Top relevant audience comments"
              >
                <div
                  className="carousel-track"
                  style={{ transform: `translateX(-${safeIndex * 100}%)` }}
                >
                  {carouselComments.map((entry, index) => {
                    const isActive = index === safeIndex;
                    return (
                      <div
                        key={entry.comment.id ?? `${entry.comment.author ?? 'user'}-${entry.originalIndex}`}
                        className={`carousel-slide ${isActive ? 'is-active' : ''}`}
                        aria-hidden={!isActive}
                      >
                        <CommentCard
                          comment={entry.comment}
                          rank={index + 1}
                          isMeaningfulText={entry.isMeaningfulText}
                          variant="carousel"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="carousel-footer">
                {slideCount >= 2 ? (
                  <div className="carousel-controls">
                    <span className="carousel-counter" aria-label={`Comment ${safeIndex + 1} of ${slideCount}`}>
                      {safeIndex + 1} of {slideCount}
                    </span>

                    <div className="carousel-dots" role="tablist" aria-label="Select top comment">
                      {carouselComments.map((entry, index) => {
                        const isActive = index === safeIndex;
                        return (
                          <button
                            key={`dot-${entry.comment.id ?? entry.originalIndex}`}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={`Show comment ${index + 1} of ${slideCount}`}
                            className={`carousel-dot ${isActive ? 'is-active' : ''}`}
                            onClick={() => handleSelectSlide(index)}
                          />
                        );
                      })}
                    </div>

                    <div className="carousel-actions">
                      <button
                        type="button"
                        className="carousel-icon-btn"
                        aria-label="Previous comment"
                        onClick={handlePrev}
                      >
                        ‹
                      </button>
                      {!reducedMotion && (
                        <button
                          type="button"
                          className={`carousel-icon-btn is-pause-toggle ${isManuallyPaused ? 'is-paused' : ''}`}
                          aria-label={isManuallyPaused ? 'Resume auto-rotation' : 'Pause auto-rotation'}
                          aria-pressed={isManuallyPaused}
                          title={isManuallyPaused ? 'Resume auto-rotation' : 'Pause auto-rotation'}
                          onClick={handleTogglePause}
                        >
                          {isManuallyPaused ? '▶' : '❚❚'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="carousel-icon-btn"
                        aria-label="Next comment"
                        onClick={handleNext}
                      >
                        ›
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="carousel-controls">
                    <span className="carousel-counter">1 of 1</span>
                  </div>
                )}

                {canExpand && (
                  <div className="comments-expand-bar">
                    <button
                      type="button"
                      className="comments-toggle-btn"
                      aria-expanded={isExpanded}
                      aria-controls="comments-feed-list"
                      aria-label={`Show more (${remainingCount} additional comments)`}
                      onClick={handleToggleExpand}
                    >
                      <span>Show more ({remainingCount} more)</span>
                      <svg
                        className="chevron-icon"
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M4 6L8 10L12 6"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div id="comments-feed-list" className="comment-list comments-expanded-list">
                {allRankedComments.map((entry, index) => (
                  <CommentCard
                    key={entry.comment.id ?? `${entry.comment.author ?? 'user'}-${entry.originalIndex}`}
                    comment={entry.comment}
                    rank={index + 1}
                    isMeaningfulText={entry.isMeaningfulText}
                    variant="list"
                  />
                ))}
              </div>

              {canExpand && (
                <footer className="comments-expand-bar">
                  <button
                    type="button"
                    className="comments-toggle-btn"
                    aria-expanded={isExpanded}
                    aria-controls="comments-feed-list"
                    aria-label="Show less and return to compact comment carousel"
                    onClick={handleToggleExpand}
                  >
                    <span>Show less</span>
                    <svg
                      className="chevron-icon is-rotated"
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M4 6L8 10L12 6"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </footer>
              )}
            </>
          )}
        </article>

        <div className="audience-side">
          <article className="panel language-signal-card">
            <PanelTitle eyebrow="LANGUAGE SIGNAL" title="Comment language / script" />
            <p className="source-note">
              Computed across all {language?.sample_size ?? stats.total} retrieved comments. This is Unicode script classification, not viewer or follower demographics.
            </p>
            {language?.data?.length ? (
              <div className="language-bars">
                {language.data.map((row) => (
                  <div className="language-row" key={row.language_or_script}>
                    <div>
                      <span>{row.language_or_script}</span>
                      <b>{row.count}</b>
                    </div>
                    <div className="bar-track">
                      <span style={{ width: `${Math.max(3, Math.min(100, (row.share ?? 0) * 100))}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="No language signal was returned." />
            )}
            <span className="sample-tag language-sample-tag">{language?.sample_size ?? stats.total} comments sampled</span>
          </article>
        </div>
      </div>
    </RevealSection>
  );
}
