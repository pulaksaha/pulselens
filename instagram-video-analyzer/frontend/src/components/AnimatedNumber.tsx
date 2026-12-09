import { formatCount, formatFullCount, formatPercent } from '../lib/metrics';
import { useAnimatedNumber } from '../lib/motion';

export type NumberFormatKind = 'compact' | 'standard' | 'percent' | 'decimal';

interface AnimatedNumberProps {
  value: number | null | undefined;
  format?: NumberFormatKind;
  decimals?: number;
  durationMs?: number;
  active?: boolean;
  suffix?: string;
}

export function AnimatedNumber({
  value,
  format = 'compact',
  decimals = 1,
  durationMs = 750,
  active = true,
  suffix = '',
}: AnimatedNumberProps) {
  const animated = useAnimatedNumber(value, durationMs, active);

  if (animated === null || typeof value !== 'number' || !Number.isFinite(value)) {
    return <>Unavailable</>;
  }

  let formatted: string;
  if (format === 'percent') {
    formatted = formatPercent(animated);
  } else if (format === 'decimal') {
    formatted = animated.toFixed(decimals);
  } else if (format === 'standard') {
    formatted = formatFullCount(Math.round(animated));
  } else {
    formatted = formatCount(value < 10_000 ? Math.round(animated) : animated);
  }

  return (
    <>
      {formatted}
      {suffix}
    </>
  );
}
