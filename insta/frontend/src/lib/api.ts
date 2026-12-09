import type { AnalysisResponse } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '');

export async function analyzeReel(instagramUrl: string): Promise<AnalysisResponse> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 180_000);

  try {
    const response = await fetch(`${API_BASE_URL}/api/analyze-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instagram_url: instagramUrl }),
      signal: controller.signal,
    });

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof body === 'object' && body !== null && 'detail' in body
        ? (body as { detail?: unknown }).detail
        : null;
      if ((response.status === 400 || response.status === 422) && typeof detail === 'string') {
        throw new Error(detail);
      }
      throw new Error('The analysis service could not complete this Reel. Check the URL or try again later.');
    }

    if (typeof body !== 'object' || body === null || !('instagram' in body) || !('analysis' in body)) {
      throw new Error('The analysis service returned an unexpected response. Please try again.');
    }

    return body as AnalysisResponse;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('This analysis took too long to respond. Please try again.');
    }
    if (error instanceof TypeError) {
      throw new Error(`Could not reach the analysis API at ${API_BASE_URL}. Check that the backend is running.`);
    }
    throw error instanceof Error ? error : new Error('Analysis failed. Please try again.');
  } finally {
    window.clearTimeout(timeout);
  }
}

export function isInstagramReelUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ['instagram.com', 'www.instagram.com'].includes(url.hostname)
      && /^\/(?:reels?|p)\//i.test(url.pathname);
  } catch {
    return false;
  }
}
