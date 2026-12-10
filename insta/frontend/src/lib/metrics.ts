import type { AnalysisResponse, Comment } from '../types';

export function percent(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (typeof numerator !== 'number' || typeof denominator !== 'number' || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function averageCommentLikes(comments: Comment[]): number | null {
  const values = comments
    .map((comment) => comment.likes)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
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

export function formatFullCount(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('en').format(value)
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

export function safeDate(value?: string | null): string {
  if (!value) return 'Time unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Time unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function safeHttpUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export interface CommentDatasetStats {
  total: number;
  textCount: number;
  emojiOnlyCount: number;
  blankCount: number;
  averageLikes: number | null;
  withLikesCount: number;
}

/**
 * Computes audience comment statistics across the complete retrieved dataset.
 */
export function computeCommentStats(comments: Comment[]): CommentDatasetStats {
  let textCount = 0;
  let emojiOnlyCount = 0;
  let blankCount = 0;
  let likesSum = 0;
  let withLikesCount = 0;

  for (const comment of comments) {
    const raw = comment.text ?? '';
    if (!raw.trim()) {
      blankCount += 1;
    } else if (isEmojiOnly(raw)) {
      emojiOnlyCount += 1;
    } else {
      textCount += 1;
    }

    if (typeof comment.likes === 'number' && Number.isFinite(comment.likes)) {
      likesSum += comment.likes;
      withLikesCount += 1;
    }
  }

  return {
    total: comments.length,
    textCount,
    emojiOnlyCount,
    blankCount,
    averageLikes: withLikesCount > 0 ? likesSum / withLikesCount : null,
    withLikesCount,
  };
}

export interface RankedComment {
  comment: Comment;
  isMeaningfulText: boolean;
  likes: number | null;
  replyCount: number;
  originalIndex: number;
}

function commentRelevanceTier(trimmedText: string): number {
  if (isEmojiOnly(trimmedText)) return 0;
  if (/[\p{L}\p{N}]/u.test(trimmedText)) return 2;
  return 1;
}

/**
 * Selects up to `limit` (default 10) most relevant retrieved comments without
 * mutating the source dataset. Excludes empty/whitespace-only comments,
 * deduplicates repeated comment entries, prioritizes meaningful textual comments
 * over emoji-only entries, and ranks by available engagement (likes first, then
 * reply count and text length).
 */
export function selectTopRelevantComments(comments: Comment[], limit = 10): RankedComment[] {
  const candidates: RankedComment[] = [];
  const seenKeys = new Set<string>();

  comments.forEach((comment, originalIndex) => {
    const trimmed = (comment.text ?? '').trim();
    if (!trimmed) return;

    const dedupeKey = comment.id !== null && comment.id !== undefined && String(comment.id).trim() !== ''
      ? `id:${String(comment.id)}`
      : `body:${(comment.author ?? '').trim().toLowerCase()}|${trimmed}|${comment.timestamp ?? ''}`;

    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    const tier = commentRelevanceTier(trimmed);
    const likes = typeof comment.likes === 'number' && Number.isFinite(comment.likes) ? comment.likes : null;
    const replyCount = typeof comment.reply_count === 'number' && Number.isFinite(comment.reply_count) ? comment.reply_count : 0;

    candidates.push({
      comment,
      isMeaningfulText: tier === 2,
      likes,
      replyCount,
      originalIndex,
    });
  });

  candidates.sort((a, b) => {
    const tierA = commentRelevanceTier((a.comment.text ?? '').trim());
    const tierB = commentRelevanceTier((b.comment.text ?? '').trim());
    if (tierB !== tierA) return tierB - tierA;

    const hasLikesA = a.likes !== null ? 1 : 0;
    const hasLikesB = b.likes !== null ? 1 : 0;
    if (hasLikesB !== hasLikesA) return hasLikesB - hasLikesA;

    if ((b.likes ?? 0) !== (a.likes ?? 0)) return (b.likes ?? 0) - (a.likes ?? 0);
    if (b.replyCount !== a.replyCount) return b.replyCount - a.replyCount;

    const lenA = (a.comment.text ?? '').trim().length;
    const lenB = (b.comment.text ?? '').trim().length;
    if (lenB !== lenA) return lenB - lenA;

    return a.originalIndex - b.originalIndex;
  });

  return Number.isFinite(limit) ? candidates.slice(0, Math.max(0, limit)) : candidates;
}

/**
 * Selects up to `limit` (default 5) highest-engagement non-empty comments
 * ranked by actual numeric likes descending, using the existing relevance
 * ordering as a stable tie-breaker. Excludes comments without numeric likes
 * rather than inventing values.
 */
export function selectTopEngagementComments(comments: Comment[], limit = 5): RankedComment[] {
  const relevant = selectTopRelevantComments(comments, Number.POSITIVE_INFINITY);
  const withLikes = relevant
    .map((entry, relevanceRank) => ({ entry, relevanceRank }))
    .filter((item) => item.entry.likes !== null);

  withLikes.sort((a, b) => {
    const likesDiff = (b.entry.likes ?? 0) - (a.entry.likes ?? 0);
    if (likesDiff !== 0) return likesDiff;
    return a.relevanceRank - b.relevanceRank;
  });

  return withLikes.slice(0, Math.max(0, limit)).map((item) => item.entry);
}

export function extractHashtagList(result: AnalysisResponse): string[] {
  const rawTags = result.hashtag_intelligence?.extracted_hashtags ?? result.instagram?.hashtags ?? [];
  return rawTags
    .map((item) => (typeof item === 'string' ? item : item.hashtag))
    .filter((tag): tag is string => Boolean(tag))
    .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`));
}

export function formatCategoryLabel(key: string): string {
  return key.replaceAll('_', ' ');
}
