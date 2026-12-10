import { useRef } from 'react';
import {
  computeCommentStats,
  extractHashtagList,
  formatCategoryLabel,
  formatCount,
  formatPercent,
  formatTime,
  percent,
  selectTopEngagementComments,
} from '../lib/metrics';
import { useInView } from '../lib/motion';
import type { AnalysisResponse, Comment } from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { DonutChart, HorizontalBarChart } from './Charts';
import type { BarChartItem, DonutSegment } from './Charts';
import { MetricCard, PanelTitle, RevealSection, SectionHeader } from './SectionPrimitives';

const SCRIPT_COLORS = ['#E43D12', '#D6536D', '#EFB11D', '#292D3A', '#FFA2B6'];

export function AnalyticsSection({ result, comments }: { result: AnalysisResponse; comments: Comment[] }) {
  const avgCardRef = useRef<HTMLDivElement>(null);
  const avgInView = useInView(avgCardRef);

  const instagram = result.instagram ?? {};
  const profile = result.creator_profile;
  const commentStats = computeCommentStats(comments);
  const topEngagementComments = selectTopEngagementComments(comments, 5);

  // 4A. Performance Overview indicators
  const likeRate = percent(instagram.likes, instagram.views);
  const commentRate = percent(instagram.comments, instagram.views);
  const totalRate = percent(
    typeof instagram.likes === 'number' && typeof instagram.comments === 'number'
      ? instagram.likes + instagram.comments
      : null,
    instagram.views,
  );
  const retrievedShare = percent(
    result.comments_data?.extracted ?? comments.length,
    instagram.comments,
  );
  const viewsPerFollower = typeof instagram.views === 'number' && typeof profile?.followers_count === 'number' && profile.followers_count > 0
    ? instagram.views / profile.followers_count
    : null;

  // 4B. Engagement Analytics bar chart
  const engagementBars: BarChartItem[] = [];
  if (totalRate !== null) {
    engagementBars.push({
      id: 'total-engagement',
      label: 'Overall engagement by views',
      value: totalRate,
      formattedValue: formatPercent(totalRate),
      sublabel: '(likes + comments) ÷ views × 100',
      color: '#E43D12',
    });
  }
  if (likeRate !== null) {
    engagementBars.push({
      id: 'like-rate',
      label: 'Like rate by views',
      value: likeRate,
      formattedValue: formatPercent(likeRate),
      sublabel: 'likes ÷ views × 100',
      color: '#D6536D',
    });
  }
  if (commentRate !== null) {
    engagementBars.push({
      id: 'comment-rate',
      label: 'Comment rate by views',
      value: commentRate,
      formattedValue: formatPercent(commentRate),
      sublabel: 'comments ÷ views × 100',
      color: '#EFB11D',
    });
  }

  // 4C. Comment Intelligence
  const compositionSegments: DonutSegment[] = [
    {
      id: 'text',
      label: 'Text comments',
      value: commentStats.textCount,
      color: '#E43D12',
      hint: 'Meaningful or textual replies',
    },
    {
      id: 'emoji',
      label: 'Emoji-only',
      value: commentStats.emojiOnlyCount,
      color: '#D6536D',
      hint: 'Pure emoji reactions',
    },
    {
      id: 'blank',
      label: 'Blank / whitespace',
      value: commentStats.blankCount,
      color: '#EFB11D',
      hint: 'Empty retrieved rows',
    },
  ];

  const languageData = result.audience_demographics?.comment_language_distribution?.data ?? [];
  const languageBars: BarChartItem[] = languageData
    .filter((row) => typeof row.count === 'number' && row.count > 0)
    .map((row, index) => ({
      id: row.language_or_script || `lang-${index}`,
      label: row.language_or_script || 'Unknown script',
      value: row.count ?? 0,
      formattedValue: `${row.count ?? 0} (${((row.share ?? 0) * 100).toFixed(1)}%)`,
      color: SCRIPT_COLORS[index % SCRIPT_COLORS.length],
    }));

  const topCommentBars: BarChartItem[] = topEngagementComments.map((entry, index) => {
    const rawText = (entry.comment.text ?? '').trim();
    const author = entry.comment.author?.trim() || 'unknown';
    const preview = rawText.length > 68 ? `${rawText.slice(0, 68)}…` : rawText;
    return {
      id: String(entry.comment.id ?? `top-${entry.originalIndex}`),
      label: `@${author} — ${preview}`,
      value: entry.likes ?? 0,
      formattedValue: `${formatCount(entry.likes)} likes`,
      sublabel: entry.replyCount > 0 ? `${formatCount(entry.replyCount)} replies` : undefined,
      color: index === 0 ? '#E43D12' : '#D6536D',
    };
  });

  // 4D. Hashtag Intelligence
  const extractedTags = extractHashtagList(result);
  const suggestedTags = result.hashtag_intelligence?.suggested_hashtags ?? [];
  const categoryEntries = Object.entries(result.hashtag_intelligence?.categories ?? {})
    .filter(([, values]) => Array.isArray(values) && values.length > 0)
    .sort((a, b) => b[1].length - a[1].length);

  const hashtagCategoryBars: BarChartItem[] = categoryEntries.map(([category, values], index) => ({
    id: category,
    label: formatCategoryLabel(category),
    value: values.length,
    formattedValue: `${values.length} ${values.length === 1 ? 'tag' : 'tags'}`,
    sublabel: values.slice(0, 4).join(' · ') + (values.length > 4 ? ` +${values.length - 4}` : ''),
    color: SCRIPT_COLORS[index % SCRIPT_COLORS.length],
  }));

  return (
    <RevealSection id="analytics">
      <SectionHeader
        eyebrow="ANALYTICS VISUALIZATIONS"
        title="Snapshot performance & audience intelligence"
        description="Visual breakdown derived strictly from returned Reel, profile, comment, and hashtag snapshot fields."
        badge={<span className="data-tag">SNAPSHOT DATA · NO SYNTHETIC TRENDS</span>}
      />

      {/* A. Performance overview */}
      <div className="kpi-grid" aria-label="Performance overview metrics">
        <MetricCard
          label="Views"
          value={instagram.views}
          detail={typeof instagram.duration_seconds === 'number' ? `Duration ${formatTime(instagram.duration_seconds)}` : 'Reel plays'}
          glyph="◉"
          staggerIndex={0}
          indicatorPercent={typeof instagram.views === 'number' && instagram.views > 0 ? 100 : null}
          indicatorLabel={typeof instagram.views === 'number' ? 'Public play count' : undefined}
        />
        <MetricCard
          label="Likes"
          value={instagram.likes}
          detail="Reel likes"
          glyph="♡"
          staggerIndex={1}
          indicatorPercent={likeRate !== null ? Math.min(100, likeRate * 8) : null}
          indicatorLabel={likeRate !== null ? `${likeRate.toFixed(2)}% of views` : undefined}
        />
        <MetricCard
          label="Comments"
          value={instagram.comments}
          detail={`${formatCount(result.comments_data?.extracted ?? comments.length)} retrieved sample`}
          glyph="▤"
          staggerIndex={2}
          indicatorPercent={retrievedShare}
          indicatorLabel={retrievedShare !== null ? `${Math.min(100, retrievedShare).toFixed(0)}% retrieved` : undefined}
        />
        <MetricCard
          label="Followers"
          value={profile?.followers_count}
          detail={profile?.username ? `@${profile.username}` : 'Creator profile'}
          glyph="◎"
          staggerIndex={3}
          indicatorPercent={viewsPerFollower !== null ? Math.min(100, viewsPerFollower * 50) : null}
          indicatorLabel={viewsPerFollower !== null ? `${viewsPerFollower.toFixed(2)}× views / follower` : undefined}
        />
      </div>

      {/* B. Engagement Analytics + C. Comment Composition */}
      <div className="analytics-grid-2">
        <article className="panel analytics-card">
          <PanelTitle
            eyebrow="ENGAGEMENT ANALYTICS"
            title="View-normalized engagement rates"
            action={<span className="derived-pill">DERIVED RATIOS</span>}
          />
          <HorizontalBarChart
            items={engagementBars}
            emptyText="Engagement rate ratios are unavailable because Reel view counts were not returned."
            scaleNote={engagementBars.length ? 'Bars scaled relative to the highest returned rate in this snapshot.' : undefined}
          />

          <div className="avg-likes-strip" ref={avgCardRef}>
            <div>
              <span className="eyebrow">AVG LIKES PER RETRIEVED COMMENT</span>
              <p className="avg-likes-sub">
                {commentStats.withLikesCount > 0
                  ? `Across ${commentStats.withLikesCount} retrieved comments with like counts`
                  : 'Comment like counts were unavailable'}
              </p>
            </div>
            <strong className={commentStats.averageLikes === null ? 'is-unavailable' : ''}>
              <AnimatedNumber value={commentStats.averageLikes} format="decimal" decimals={1} active={avgInView} />
            </strong>
          </div>
        </article>

        <article className="panel analytics-card">
          <PanelTitle
            eyebrow="COMMENT INTELLIGENCE"
            title="Comment composition (full sample)"
            action={<span className="sample-tag">{commentStats.total} RETRIEVED</span>}
          />
          <DonutChart
            segments={compositionSegments}
            centerLabel="Retrieved comments"
            emptyText="No retrieved comments available to classify."
          />
          <p className="chart-footnote">
            Computed across the complete {commentStats.total} retrieved comment dataset, before filtering for the top 10 display.
          </p>
        </article>
      </div>

      {/* C (cont.). Top 5 Comment Engagement & Language Distribution + D. Hashtag Intelligence */}
      <div className="analytics-lower">
        <article className="panel analytics-card analytics-top-comments">
          <PanelTitle
            eyebrow="TOP 5 COMMENT ENGAGEMENT"
            title="Likes across top relevant comments"
            action={<span className="sample-tag">TOP 5 SAMPLE</span>}
          />
          <HorizontalBarChart
            items={topCommentBars}
            compact
            fillHeight
            emptyText="No numeric comment like counts were returned for the retrieved sample."
            scaleNote={topCommentBars.length ? 'Ranked from non-empty retrieved comments; excludes blank entries.' : undefined}
          />
        </article>

        <article className="panel analytics-card analytics-language">
          <PanelTitle
            eyebrow="LANGUAGE / SCRIPT SIGNAL"
            title="Comment script distribution"
            action={<span className="sample-tag">{result.audience_demographics?.comment_language_distribution?.sample_size ?? comments.length} SAMPLED</span>}
          />
          <HorizontalBarChart
            items={languageBars}
            maxScale={comments.length || undefined}
            compact
            emptyText="No comment language/script signal was returned."
            scaleNote={languageBars.length ? 'Unicode script classification of sampled comments; not viewer demographics.' : undefined}
          />
        </article>

        <article className="panel analytics-card analytics-hashtags">
          <PanelTitle
            eyebrow="HASHTAG INTELLIGENCE"
            title="Tag classification & coverage"
            action={<span className="data-tag">{extractedTags.length} EXTRACTED · {suggestedTags.length} SUGGESTED</span>}
          />
          <HorizontalBarChart
            items={hashtagCategoryBars}
            compact
            emptyText="No categorized caption hashtags were returned."
            scaleNote={`Main niche: ${result.hashtag_intelligence?.main_content_niche || result.analysis?.category || 'Unavailable'}. Trend status not checked.`}
          />
        </article>
      </div>
    </RevealSection>
  );
}
