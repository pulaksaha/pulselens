import type {
  AnalysisResponse,
  CreatorQuestionnaire,
  PredictionFromReelResponse,
} from '../types';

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

export async function predictFromReel(
  instagramUrl: string,
  creatorContext: CreatorQuestionnaire,
): Promise<PredictionFromReelResponse> {
  const controller = new AbortController();
  // Analysis plus model generation can take several minutes on the hosted provider.
  const timeout = window.setTimeout(() => controller.abort(), 600_000);
  try {
    const response = await fetch(`${API_BASE_URL}/api/predictions/from-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instagram_url: instagramUrl, creator_context: creatorContext }),
      signal: controller.signal,
    });

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof body === 'object' && body !== null && 'detail' in body
        ? (body as { detail?: unknown }).detail
        : null;
      if (Array.isArray(detail)) {
        const first = detail[0] as { loc?: unknown[]; msg?: string } | undefined;
        const field = first?.loc?.slice(-1)[0];
        throw new Error(field ? `${String(field)}: ${first?.msg || 'Check this answer.'}` : 'Check the questionnaire and try again.');
      }
      if (typeof detail === 'object' && detail !== null && 'message' in detail) {
        throw new Error(String((detail as { message: unknown }).message));
      }
      if (typeof detail === 'string') throw new Error(detail);
      if (response.status === 504) throw new Error('The prediction provider timed out. Your Reel analysis may be included in the error response; retry prediction without re-analyzing if available.');
      if (response.status === 502) throw new Error('The AI provider could not generate a valid prediction. Please try again.');
      throw new Error(`Prediction request failed (HTTP ${response.status}). Please review your answers and try again.`);
    }

    if (typeof body !== 'object' || body === null || !('reel_analysis' in body) || !('prediction' in body)) {
      throw new Error('The prediction service returned an unexpected response. Please try again.');
    }
    return body as PredictionFromReelResponse;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('The complete analysis and prediction exceeded the 10-minute limit. Your answers are still here; you can try again.');
    }
    if (error instanceof TypeError) {
      throw new Error(`Could not reach the analysis API at ${API_BASE_URL}. Check that the backend is running.`);
    }
    throw error instanceof Error ? error : new Error('Prediction failed. Please try again.');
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
