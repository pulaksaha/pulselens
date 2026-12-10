import { useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useInView, usePrefersReducedMotion } from '../lib/motion';
import { AnimatedNumber } from './AnimatedNumber';
import { EmptyState } from './SectionPrimitives';

export interface DonutSegment {
  id: string;
  label: string;
  value: number;
  color: string;
  hint?: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerLabel: string;
  emptyText: string;
  size?: number;
}

export function DonutChart({ segments, centerLabel, emptyText, size = 164 }: DonutChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef);
  const reducedMotion = usePrefersReducedMotion();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const nonZeroSegments = segments.filter((segment) => Number.isFinite(segment.value) && segment.value > 0);
  const total = nonZeroSegments.reduce((sum, segment) => sum + segment.value, 0);

  if (total <= 0) {
    return <EmptyState text={emptyText} />;
  }

  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gap = nonZeroSegments.length > 1 ? 3 : 0;

  const computed = nonZeroSegments.reduce<Array<DonutSegment & {
    fraction: number;
    percentage: number;
    arcLength: number;
    offset: number;
  }>>((acc, segment) => {
    const fraction = segment.value / total;
    const rawArc = fraction * circumference;
    const arcLength = Math.max(2, rawArc - gap);
    const prev = acc[acc.length - 1];
    const offset = prev ? prev.offset + (prev.fraction * circumference) : 0;
    acc.push({
      ...segment,
      fraction,
      percentage: fraction * 100,
      arcLength,
      offset,
    });
    return acc;
  }, []);

  const activeSegment = computed.find((item) => item.id === hoveredId) ?? null;

  return (
    <div className="donut-layout" ref={containerRef}>
      <div className="donut-ring-wrap" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="donut-svg"
          role="img"
          aria-label={`${centerLabel}: ${total} total`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EBE9E1"
            strokeWidth={strokeWidth}
          />
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {computed.map((segment, index) => {
              const isDimmed = hoveredId !== null && hoveredId !== segment.id;
              const visibleLength = inView ? segment.arcLength : 0;
              return (
                <circle
                  key={segment.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={hoveredId === segment.id ? strokeWidth + 3 : strokeWidth}
                  strokeLinecap="butt"
                  strokeDasharray={`${visibleLength} ${circumference}`}
                  strokeDashoffset={-segment.offset}
                  className="donut-segment"
                  style={{
                    opacity: isDimmed ? 0.35 : 1,
                    transitionDelay: reducedMotion ? '0ms' : `${index * 90}ms`,
                  }}
                  onMouseEnter={() => setHoveredId(segment.id)}
                  onMouseLeave={() => setHoveredId(null)}
                />
              );
            })}
          </g>
        </svg>
        <div className="donut-center">
          <strong>
            {activeSegment ? (
              <AnimatedNumber value={activeSegment.value} format="compact" durationMs={320} active={inView} />
            ) : (
              <AnimatedNumber value={total} format="compact" active={inView} />
            )}
          </strong>
          <span>{activeSegment ? `${activeSegment.percentage.toFixed(1)}% · ${activeSegment.label}` : centerLabel}</span>
        </div>
      </div>

      <ul className="donut-legend" aria-label="Chart breakdown">
        {segments.map((segment) => {
          const share = total > 0 ? (segment.value / total) * 100 : 0;
          const isActive = hoveredId === segment.id;
          return (
            <li key={segment.id}>
              <button
                type="button"
                className={`donut-legend-item ${isActive ? 'is-active' : ''}`}
                onMouseEnter={() => setHoveredId(segment.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(segment.id)}
                onBlur={() => setHoveredId(null)}
              >
                <span className="legend-dot" style={{ background: segment.color }} aria-hidden="true" />
                <span className="legend-label">
                  <span>{segment.label}</span>
                  {segment.hint && <small>{segment.hint}</small>}
                </span>
                <span className="legend-values">
                  <b>{segment.value}</b>
                  <small>{share.toFixed(1)}%</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface BarChartItem {
  id: string;
  label: string;
  value: number;
  formattedValue: string;
  sublabel?: string;
  color?: string;
}

interface HorizontalBarChartProps {
  items: BarChartItem[];
  maxScale?: number;
  emptyText: string;
  scaleNote?: string;
  compact?: boolean;
  fillHeight?: boolean;
}

export function HorizontalBarChart({
  items,
  maxScale,
  emptyText,
  scaleNote,
  compact = false,
  fillHeight = false,
}: HorizontalBarChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const [activeId, setActiveId] = useState<string | null>(null);

  if (!items.length) {
    return <EmptyState text={emptyText} />;
  }

  const maxValue = maxScale ?? Math.max(...items.map((item) => item.value), 0);

  return (
    <div className={`hbar-list ${compact ? 'is-compact' : ''} ${fillHeight ? 'is-fill' : ''}`.trim()} ref={ref}>
      {items.map((item, index) => {
        const widthPct = maxValue > 0 && item.value > 0
          ? Math.max(3, Math.min(100, (item.value / maxValue) * 100))
          : 0;
        const isActive = activeId === item.id;
        return (
          <div
            key={item.id}
            className={`hbar-row ${isActive ? 'is-active' : ''}`}
            style={{ '--stagger': index } as CSSProperties}
            onMouseEnter={() => setActiveId(item.id)}
            onMouseLeave={() => setActiveId(null)}
          >
            <div className="hbar-head">
              <span className="hbar-label" title={item.label}>{item.label}</span>
              <span className="hbar-value">{item.formattedValue}</span>
            </div>
            <div className="hbar-track" role="presentation">
              <span
                className="hbar-fill"
                style={{
                  width: inView ? `${widthPct}%` : '0%',
                  background: item.color,
                  transitionDelay: `${index * 45}ms`,
                }}
              />
            </div>
            {item.sublabel && <div className="hbar-sub">{item.sublabel}</div>}
          </div>
        );
      })}
      {scaleNote && <p className="chart-footnote">{scaleNote}</p>}
    </div>
  );
}
