import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AnalyticsSection } from './components/AnalyticsSection';
import { AudienceSection } from './components/AudienceSection';
import { CreatorProfileSection } from './components/CreatorProfileSection';
import { EngagementSection } from './components/EngagementSection';
import { HashtagSection } from './components/HashtagSection';
import { ReportSkeleton } from './components/ReportSkeleton';
import { EmptyState, PanelTitle } from './components/SectionPrimitives';
import { PredictionSection } from './components/PredictionSection';
import { SceneTimeline, VideoSection } from './components/VideoSection';
import { analyzeReel, isInstagramReelUrl } from './lib/api';
import { formatTime, safeHttpUrl } from './lib/metrics';
import { usePrefersReducedMotion } from './lib/motion';
import type { AnalysisResponse } from './types';
import './App.css';

const navItems = [
  { id: 'overview', label: 'Overview', glyph: '◫' },
  { id: 'creator', label: 'Creator profile', glyph: '◎' },
  { id: 'analytics', label: 'Analytics', glyph: '◈' },
  { id: 'video', label: 'Video intelligence', glyph: '▷' },
  { id: 'audience', label: 'Audience signals', glyph: '◌' },
  { id: 'hashtags', label: 'Hashtags', glyph: '#' },
  { id: 'engagement', label: 'Engagement', glyph: '↗' },
  { id: 'prediction', label: 'AI next Reel', glyph: '✦' },
];

function App() {
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedScene, setSelectedScene] = useState(0);
  const [activeNav, setActiveNav] = useState('overview');
  const [demoMode, setDemoMode] = useState(false);
  const [reportVersion, setReportVersion] = useState(0);
  const [predictionFormVersion, setPredictionFormVersion] = useState(0);
  const demoFileInput = useRef<HTMLInputElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  const instagram = result?.instagram ?? {};
  const analysis = result?.analysis ?? {};
  const profile = result?.creator_profile;
  const comments = result?.comments_data?.comments ?? [];
  const scenes = analysis.scenes ?? [];

  const partial = Boolean(
    (typeof result?.comments_data?.requested === 'number'
      && typeof result.comments_data.extracted === 'number'
      && result.comments_data.extracted < result.comments_data.requested)
    || profile?.availability === 'partial'
    || result?.comments_data?.diagnostics?.errors?.length,
  );

  useEffect(() => {
    if (!result || typeof IntersectionObserver === 'undefined') return;
    const sectionIds = navItems.map((item) => item.id);
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => Boolean(element));
    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveNav(visible[0].target.id);
        }
      },
      { rootMargin: '-18% 0px -65% 0px', threshold: [0, 0.2] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [result]);

  function scrollToElement(id: string) {
    document.getElementById(id)?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const trimmed = url.trim();
    if (!isInstagramReelUrl(trimmed)) {
      setError('Enter a valid Instagram Reel or post URL, such as instagram.com/reel/…');
      return;
    }
    setLoading(true);
    setResult(null);
    setDemoMode(false);
    setSelectedScene(0);
    setActiveNav('overview');
    try {
      const response = await analyzeReel(trimmed);
      setResult(response);
      setReportVersion((v) => v + 1);
      window.setTimeout(() => scrollToElement('overview'), 60);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Analysis failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function loadSavedReport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || loading) return;
    setError('');
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a report smaller than 10 MB.');
      const parsed: unknown = JSON.parse(await file.text());
      if (typeof parsed !== 'object' || parsed === null || !('instagram' in parsed) || !('analysis' in parsed)) {
        throw new Error('This file does not look like a saved Reel analysis response.');
      }
      setResult(parsed as AnalysisResponse);
      setDemoMode(true);
      setReportVersion((v) => v + 1);
      setUrl(((parsed as AnalysisResponse).instagram?.url || '').toString());
      setSelectedScene(0);
      setActiveNav('overview');
      window.setTimeout(() => scrollToElement('overview'), 60);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the saved report.');
    }
  }

  function navigate(id: string) {
    setActiveNav(id);
    scrollToElement(id);
  }

  const reelHref = safeHttpUrl(instagram.url || url);
  const creatorHandle = instagram.creator || profile?.username;

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <a
          className="brand"
          href="#top"
          onClick={(event) => {
            event.preventDefault();
            window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
          }}
        >
          <span className="brand-symbol">r</span>
          <span>reel<span className="brand-light">intelligence</span></span>
        </a>
        <div className="sidebar-label">WORKSPACE</div>
        <button
          type="button"
          className="new-analysis"
          disabled={loading}
          title="New analysis"
          onClick={() => {
            setResult(null);
            setDemoMode(false);
            setError('');
            setUrl('');
            setPredictionFormVersion((version) => version + 1);
            setActiveNav('overview');
            window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
          }}
        >
          <span>＋</span> New analysis
        </button>
        {result && (
          <>
            <div className="sidebar-label report-label">THIS REPORT</div>
            <nav aria-label="Report sections">
              {navItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={activeNav === item.id ? 'location' : undefined}
                  className={`nav-item ${activeNav === item.id ? 'selected' : ''}`}
                  onClick={() => navigate(item.id)}
                >
                  <span className="nav-glyph" aria-hidden="true">{item.glyph}</span>
                  <span className="nav-label">{item.label}</span>
                </button>
              ))}
            </nav>
          </>
        )}
        <div className="sidebar-bottom">
          <span className="live-dot" aria-hidden="true" /> Connected to your analysis API
          <span className="sidebar-caption">Private keys stay on the backend</span>
        </div>
      </aside>

      <main id="top" className="main-content">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> Reel analysis</div>
          <div className="topbar-right">
            <span className="secure-label">PUBLIC REEL DATA</span>
            <span className="user-avatar" aria-hidden="true">RI</span>
          </div>
        </header>

        <section className="analyze-hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> REEL INTELLIGENCE</div>
            <h1>Make sense of<br /><span>what makes it move.</span></h1>
            <p>Video understanding and audience signals from a public Instagram Reel.</p>
          </div>
          <div className="form-card">
            <form onSubmit={handleSubmit}>
              <label htmlFor="reel-url">Instagram Reel URL</label>
              <div className="url-input-wrap">
                <span className="instagram-mark" aria-hidden="true">◎</span>
                <input
                  id="reel-url"
                  type="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://www.instagram.com/reel/..."
                  disabled={loading}
                />
                <button className="analyze-button" type="submit" disabled={loading || !url.trim()}>
                  {loading ? <><span className="spinner" aria-hidden="true" /> Analyzing</> : <>Analyze Reel <span aria-hidden="true">↗</span></>}
                </button>
              </div>
              <div className="form-foot">
                <span>Only public Reels supported by the backend can be analyzed.</span>
                <span className="form-actions">
                  <button
                    className="load-report"
                    type="button"
                    disabled={loading}
                    onClick={() => demoFileInput.current?.click()}
                  >
                    Load saved report
                  </button>
                  <input
                    ref={demoFileInput}
                    className="sr-only"
                    type="file"
                    accept="application/json,.json"
                    disabled={loading}
                    onChange={loadSavedReport}
                  />
                  <span className="lock-mark">⌑ API keys are server-side</span>
                </span>
              </div>
            </form>
            {loading && (
              <div className="loading-note" role="status">
                <span className="loading-pulse" aria-hidden="true" />
                The analysis service is working. This may take a few minutes.
              </div>
            )}
            {error && (
              <div className="error-message" role="alert">
                <strong>Couldn’t complete the analysis</strong>
                <span>{error}</span>
                <button type="button" onClick={() => setError('')}>Dismiss</button>
              </div>
            )}
          </div>
        </section>

        {!result && !loading && <WelcomePanel />}
        {loading && <ReportSkeleton />}

        {result && !loading && (
          <div key={reportVersion} className="report-wrap report-enter">
            {partial && (
              <div className="partial-banner" role="status">
                <span aria-hidden="true">◒</span>
                <div>
                  <strong>Partial data returned</strong>
                  <p>Some profile or comment data may be unavailable. Counts below show the data actually returned.</p>
                </div>
              </div>
            )}

            {/* 1. Report Header & Reel Summary */}
            <section id="overview" className="report-section report-overview-head">
              <div className="report-heading">
                <div>
                  <div className="eyebrow">
                    ANALYSIS REPORT {demoMode && <span className="demo-badge">SAVED REPORT</span>}
                  </div>
                  <h2>{analysis.title || 'Reel overview'}</h2>
                </div>
                {reelHref ? (
                  <a className="open-reel" href={reelHref} target="_blank" rel="noreferrer">
                    Open Reel <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <span className="demo-badge">SAVED RESPONSE</span>
                )}
              </div>

              <div className="reel-summary-row">
                <div className="reel-preview" aria-hidden="true">
                  <span className="play-glyph">▶</span>
                  <span className="duration-label">
                    {typeof instagram.duration_seconds === 'number' ? formatTime(instagram.duration_seconds) : 'VIDEO'}
                  </span>
                </div>
                <div className="reel-info">
                  <div className="reel-summary-meta">
                    <span className="tiny-tag">{analysis.category || 'Category unavailable'}</span>
                    {analysis.language && <span className="tiny-tag subtle">{analysis.language}</span>}
                    {creatorHandle && (
                      <button type="button" className="text-link reel-creator-jump" onClick={() => navigate('creator')}>
                        By @{creatorHandle} ↓
                      </button>
                    )}
                  </div>
                  <p>{instagram.caption || analysis.summary || 'No caption was returned.'}</p>
                  <div className="reel-url">{instagram.url || url || 'Source URL unavailable'}</div>
                </div>
              </div>
            </section>

            {/* 2. Creator Profile — positioned immediately after Reel summary and before main analytics */}
            <CreatorProfileSection profile={profile} />

            {/* 3. Dedicated Analytics Visualizations */}
            <AnalyticsSection result={result} comments={comments} />

            {/* Narrative & Scene Map Quick Overview */}
            <section className="report-section overview-story-section" aria-label="Reel story overview">
              <div className="overview-grid">
                <article className="panel summary-panel">
                  <PanelTitle eyebrow="VIDEO SUMMARY" title="The story in a few lines" />
                  <p className="summary-text">{analysis.summary || 'Summary unavailable for this analysis.'}</p>
                  <div className="summary-meta">
                    <span className="tiny-tag">{analysis.category || 'Category unavailable'}</span>
                    {analysis.language && <span className="tiny-tag subtle">{analysis.language}</span>}
                    {result.model && <span className="tiny-tag subtle">Model: {result.model}</span>}
                  </div>
                </article>
                <article className="panel scene-preview-panel">
                  <PanelTitle
                    eyebrow="SCENE MAP"
                    title="Video timeline"
                    action={<button type="button" className="text-link" onClick={() => navigate('video')}>Full breakdown →</button>}
                  />
                  {scenes.length ? (
                    <SceneTimeline scenes={scenes} selected={selectedScene} onSelect={setSelectedScene} />
                  ) : (
                    <EmptyState text="No scene timestamps were returned." />
                  )}
                  {scenes[selectedScene] && (
                    <p className="scene-preview-text">{scenes[selectedScene].description || 'Scene description unavailable.'}</p>
                  )}
                </article>
              </div>
            </section>

            {/* 4. Video Intelligence */}
            <VideoSection result={result} selectedScene={selectedScene} onSelectScene={setSelectedScene} />

            {/* 5. Audience Signals & Top 10 Relevant Comments */}
            <AudienceSection result={result} comments={comments} />

            {/* 6. Hashtag Intelligence */}
            <HashtagSection result={result} />

            {/* 7. Engagement Analytics */}
            <EngagementSection result={result} comments={comments} />
          </div>
        )}

        {!loading && (
          <PredictionSection
            key={predictionFormVersion}
            initialUrl={url}
            onAnalysis={(analysisResult) => {
              setResult(analysisResult);
              setDemoMode(false);
              setSelectedScene(0);
              setReportVersion((version) => version + 1);
            }}
          />
        )}

        <footer className="footer">
          <span>REEL INTELLIGENCE</span>
          <span>Public data · source-labelled insights</span>
        </footer>
      </main>
    </div>
  );
}

function WelcomePanel() {
  return (
    <section className="welcome-panel">
      <div className="welcome-art" aria-hidden="true">
        <span className="art-ring ring-one" />
        <span className="art-ring ring-two" />
        <span className="art-core">▶</span>
        <span className="art-orbit orbit-a">#</span>
        <span className="art-orbit orbit-b">◎</span>
      </div>
      <div className="welcome-copy">
        <div className="eyebrow">A CLEARER VIEW OF EVERY REEL</div>
        <h2>Your analysis starts here.</h2>
        <p>Paste a public Reel link to see its creator profile, snapshot analytics, video intelligence, and top 10 relevant audience comments in one report.</p>
        <div className="welcome-points">
          <span>01 <b>Creator context</b></span>
          <span>02 <b>Snapshot visualizations</b></span>
          <span>03 <b>Video &amp; comment signals</b></span>
        </div>
      </div>
    </section>
  );
}

export default App;
