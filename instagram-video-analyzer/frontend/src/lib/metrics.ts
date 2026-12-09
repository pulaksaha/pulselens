import type { Comment } from '../types';

export function percent(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (typeof numerator !== 'number' || typeof denominator !== 'number' || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function averageCommentLikes(comments: Comment[]): number | null {
  const values = comments.map((comment) => comment.likes).filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function isEmojiOnly(text: string): boolean {
  const clean = text.replace(/[\s\p{P}\p{S}\u200d]/gu, '').split(String.fromCodePoint(0xfe0f)).join('');
  return clean.length === 0 && /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(text);
}

export function formatCount(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('en', { notation: value >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)
    : 'Unavailable';
}

export function formatPercent(value: number | null): string {
  return value === null ? 'Unavailable' : `${value.toFixed(2)}%`;
}

export function formatTime(seconds: number | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(secs % 1 ? 1 : 0).padStart(secs % 1 ? 4 : 2, '0')}`;
}
