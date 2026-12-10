import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { computeCommentStats, percent } from '../lib/metrics';
import { useInView } from '../lib/motion';
import type { AnalysisResponse, Comment } from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { RevealSection, SectionHeader } from './SectionPrimitives';

function RateCard({
  title,
  value,
  format,
  formula,
  available,
  staggerIndex,
}: {
  title: string;
  value: number | null;
  format: 'percent' | 'decimal';
  formula: string;
  available: boolean;
  staggerIndex: number;
}) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref);

  return (
    <article
      ref={ref}
      className={`panel rate-card stagger-card ${inView ? 'is-visible' : ''}`}
      style={{ '--stagger': staggerIndex } as CSSProperties}
    >
      <span className="eyebrow">{title}</span>
      <strong className={available ? '' : 'is-unavailable'}>
        <AnimatedNumber value={value} format={format} decimals={1} active={inView} />
      </strong>
      <code>{formula}</code>
      <span className={available ? 'derived-label' : 'muted'}>
        {available ? 'DERIVED FROM RETURNED DATA' : 'Required metrics unavailable'}
      </span>
    </article>
  );
}

export function EngagementSection({ result, comments }: { result: AnalysisResponse; comments: Comment[] }) {
  const metrics = result.instagram ?? {};
  const likesRate = percent(metrics.likes, metrics.views);
  const commentRate = percent(metrics.comments, metrics.views);
  const totalRate = percent(
    typeof metrics.likes === 'number' && typeof metrics.comments === 'number'
      ? metrics.likes + metrics.comments
      : null,
    metrics.views,
  );
  // Uses the complete retrieved comment dataset
  const commentStats = computeCommentStats(comments);

  return (
    <RevealSection id="engagement">
      <SectionHeader
        eyebrow="ENGAGEMENT ANALYTICS"
        title="Descriptive rates & formulas"
        description="Derived strictly from returned snapshot metrics. These ratios do not measure reach quality, retention, or historical growth."
      />

      <div className="engagement-grid">
        <RateCard
          title="Like rate by views"
          value={likesRate}
          format="percent"
          formula="likes ÷ views × 100"
          available={likesRate !== null}
          staggerIndex={0}
        />
        <RateCard
          title="Comment rate by views"
          value={commentRate}
          format="percent"
          formula="comments ÷ views × 100"
          available={commentRate !== null}
          staggerIndex={1}
        />
        <RateCard
          title="Engagement by views"
          value={totalRate}
          format="percent"
          formula="(likes + comments) ÷ views × 100"
          available={totalRate !== null}
          staggerIndex={2}
        />
        <RateCard
          title="Avg. likes per retrieved comment"
          value={commentStats.averageLikes}
          format="decimal"
          formula="valid comment likes ÷ comments with likes"
          available={commentStats.averageLikes !== null}
          staggerIndex={3}
        />
      </div>
    </RevealSection>
  );
}
