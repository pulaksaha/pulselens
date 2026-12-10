import { useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useInView } from '../lib/motion';
import { AnimatedNumber } from './AnimatedNumber';
import type { NumberFormatKind } from './AnimatedNumber';

export function PanelTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return (
    <div className="panel-title">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h3>{title}</h3>
      </div>
      {action}
    </div>
  );
}

export function SectionHeader({ eyebrow, title, description, badge }: {
  eyebrow: string;
  title: string;
  description: string;
  badge?: ReactNode;
}) {
  return (
    <div className="section-header">
      <div className="section-header-top">
        <div className="eyebrow">{eyebrow}</div>
        {badge}
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}

export function EmptyState({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className="empty-state">
      <span>—</span>
      <p>{text}</p>
      {hint && <small>{hint}</small>}
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: number | null | undefined;
  detail: string;
  glyph: string;
  format?: NumberFormatKind;
  staggerIndex?: number;
  indicatorPercent?: number | null;
  indicatorLabel?: string;
}

export function MetricCard({
  label,
  value,
  detail,
  glyph,
  format = 'compact',
  staggerIndex = 0,
  indicatorPercent,
  indicatorLabel,
}: MetricCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const inView = useInView(cardRef);
  const hasValue = typeof value === 'number' && Number.isFinite(value);
  const clampedBar = typeof indicatorPercent === 'number' && Number.isFinite(indicatorPercent)
    ? Math.max(4, Math.min(100, indicatorPercent))
    : null;

  return (
    <article
      ref={cardRef}
      className={`metric-card stagger-card ${inView ? 'is-visible' : ''}`}
      style={{ '--stagger': staggerIndex } as CSSProperties}
    >
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-glyph" aria-hidden="true">{glyph}</span>
      </div>
      <strong className={hasValue ? '' : 'is-unavailable'}>
        <AnimatedNumber value={value} format={format} active={inView} />
      </strong>
      <span className="metric-detail">{detail}</span>
      {clampedBar !== null && (
        <div className="metric-mini-bar" aria-label={indicatorLabel}>
          <div className="metric-mini-track">
            <span className="metric-mini-fill" style={{ width: inView ? `${clampedBar}%` : '0%' }} />
          </div>
          {indicatorLabel && <small>{indicatorLabel}</small>}
        </div>
      )}
    </article>
  );
}

export function RevealSection({ id, className = '', children }: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, 0.04);

  return (
    <section
      id={id}
      ref={ref}
      className={`report-section reveal-section ${inView ? 'is-visible' : ''} ${className}`.trim()}
    >
      {children}
    </section>
  );
}
