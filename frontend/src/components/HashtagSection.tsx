import { extractHashtagList, formatCategoryLabel } from '../lib/metrics';
import type { AnalysisResponse } from '../types';
import { EmptyState, PanelTitle, RevealSection, SectionHeader } from './SectionPrimitives';

export function HashtagSection({ result }: { result: AnalysisResponse }) {
  const data = result.hashtag_intelligence;
  const tags = extractHashtagList(result);
  const categories = Object.entries(data?.categories ?? {}).filter(([, values]) => Array.isArray(values) && values.length > 0);
  const suggestions = data?.suggested_hashtags ?? [];
  const nicheSignals = data?.niche_evidence?.hashtag_category_signals ?? [];

  return (
    <RevealSection id="hashtags">
      <SectionHeader
        eyebrow="HASHTAG INTELLIGENCE"
        title="Topics, tags & classification"
        description="Extracted caption hashtags are kept strictly separate from rule-based topic suggestions."
      />

      <div className="hashtag-grid">
        <article className="panel">
          <PanelTitle
            eyebrow="FROM THE CAPTION"
            title="Extracted hashtags"
            action={<span className="data-tag">EXTRACTED · {tags.length}</span>}
          />
          {tags.length ? (
            <div className="hashtag-cloud">
              {tags.map((tag, index) => (
                <span className={`hashtag-chip tone-${index % 4}`} key={`${tag}-${index}`}>
                  {tag}
                </span>
              ))}
            </div>
          ) : (
            <EmptyState text="No caption hashtags were returned." />
          )}

          <div className="niche-box">
            <span className="eyebrow">MAIN CONTENT NICHE</span>
            <strong>{data?.main_content_niche || result.analysis?.category || 'Unavailable'}</strong>
            <p>
              Based on available caption, hashtag, and video-analysis fields.
              {nicheSignals.length ? ` Signals: ${nicheSignals.map(formatCategoryLabel).join(', ')}.` : ''}
            </p>
          </div>
        </article>

        <article className="panel">
          <PanelTitle
            eyebrow="IDEAS TO CONSIDER"
            title="Suggested hashtags"
            action={<span className="suggested-tag">RULE-BASED · {suggestions.length}</span>}
          />
          {suggestions.length ? (
            <div className="hashtag-cloud">
              {suggestions.map((tag) => (
                <span className="hashtag-chip suggested-chip" key={tag}>
                  {tag.startsWith('#') ? tag : `#${tag}`}
                </span>
              ))}
            </div>
          ) : (
            <EmptyState text="No suggestions were returned for this topic." />
          )}
          <p className="source-note">
            Suggestions are rule-based from caption &amp; video analysis. Trending status and historical frequency were not checked.
          </p>

          <div className="category-divider" />

          <PanelTitle eyebrow="CLASSIFICATION" title="Extracted tag groups" />
          {categories.length ? (
            <div className="category-list">
              {categories.map(([name, values]) => (
                <div className="category-row" key={name}>
                  <span>{formatCategoryLabel(name)}</span>
                  <div>
                    {values.map((tag) => (
                      <small key={`${name}-${tag}`}>{tag}</small>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState text="Hashtag categories are unavailable." />
          )}
        </article>
      </div>
    </RevealSection>
  );
}
