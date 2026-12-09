import { useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { analyzeReel, isInstagramReelUrl } from './lib/api';
import { averageCommentLikes, formatCount, formatPercent, formatTime, isEmojiOnly, percent } from './lib/metrics';
import type { AnalysisResponse, Comment, Scene } from './types';
import './App.css';

const navItems = [
  { id: 'overview', label: 'Overview', glyph: '◫' },
  { id: 'video', label: 'Video intelligence', glyph: '▷' },
  { id: 'creator', label: 'Creator profile', glyph: '◎' },
  { id: 'audience', label: 'Audience signals', glyph: '◌' },
  { id: 'hashtags', label: 'Hashtags', glyph: '#' },
  { id: 'engagement', label: 'Engagement', glyph: '↗' },
];

function safeDate(value?: string | null): string {
  if (!value) return 'Time unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function App() {
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedScene, setSelectedScene] = useState(0);
  const [activeNav, setActiveNav] = useState('overview');
  const [demoMode, setDemoMode] = useState(false);
  const demoFileInput = useRef<HTMLInputElement>(null);

  const instagram = result?.instagram ?? {};
  const analysis = result?.analysis ?? {};
  const profile = result?.creator_profile;
  const comments = result?.comments_data?.comments ?? [];
  const scenes = analysis.scenes ?? [];

  const partial = Boolean(
    (typeof result?.comments_data?.requested === 'number' && typeof result.comments_data.extracted === 'number' && result.comments_data.extracted < result.comments_data.requested)
    || profile?.availability === 'partial'
    || result?.comments_data?.diagnostics?.errors?.length,
  );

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
    try {
      const response = await analyzeReel(trimmed);
      setResult(response);
      window.setTimeout(() => document.getElementById('overview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Analysis failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function loadSavedReport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a report smaller than 10 MB.');
      const parsed: unknown = JSON.parse(await file.text());
      if (typeof parsed !== 'object' || parsed === null || !('instagram' in parsed) || !('analysis' in parsed)) {
        throw new Error('This file does not look like a saved Reel analysis response.');
      }
      setResult(parsed as AnalysisResponse);
      setDemoMode(true);
      setUrl(((parsed as AnalysisResponse).instagram?.url || '').toString());
      setSelectedScene(0);
      window.setTimeout(() => document.getElementById('overview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the saved report.');
    }
  }

  function navigate(id: string) {
    setActiveNav(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
          <span className="brand-symbol">r</span>
          <span>reel<span className="brand-light">intelligence</span></span>
        </a>
        <div className="sidebar-label">WORKSPACE</div>
        <button className="new-analysis" onClick={() => { setResult(null); setDemoMode(false); setUrl(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
          <span>＋</span> New analysis
        </button>
        {result && <><div className="sidebar-label report-label">THIS REPORT</div>
          <nav aria-label="Report sections">
            {navItems.map((item) => (
              <button key={item.id} className={`nav-item ${activeNav === item.id ? 'selected' : ''}`} onClick={() => navigate(item.id)}>
                <span className="nav-glyph">{item.glyph}</span>{item.label}
              </button>
            ))}
          </nav></>}
        <div className="sidebar-bottom">
          <span className="live-dot" /> Connected to your analysis API
          <span className="sidebar-caption">Private keys stay on the backend</span>
        </div>
      </aside>

      <main id="top" className="main-content">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> Reel analysis</div>
          <div className="topbar-right"><span className="secure-label">PUBLIC REEL DATA</span><span className="user-avatar">RI</span></div>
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
                <input id="reel-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.instagram.com/reel/..." disabled={loading} />
                <button className="analyze-button" type="submit" disabled={loading || !url.trim()}>
                  {loading ? <><span className="spinner" /> Analyzing</> : <>Analyze Reel <span>↗</span></>}
                </button>
              </div>
              <div className="form-foot"><span>Only public Reels supported by the backend can be analyzed.</span><span className="form-actions"><button className="load-report" type="button" onClick={() => demoFileInput.current?.click()}>Load saved report</button><input ref={demoFileInput} className="sr-only" type="file" accept="application/json,.json" onChange={loadSavedReport} /><span className="lock-mark">⌑ API keys are server-side</span></span></div>
            </form>
            {loading && <div className="loading-note" role="status"><span className="loading-pulse" /> The analysis service is working. This may take a few minutes.</div>}
            {error && <div className="error-message" role="alert"><strong>Couldn’t complete the analysis</strong><span>{error}</span><button type="button" onClick={() => setError('')}>Dismiss</button></div>}
          </div>
        </section>

        {!result && !loading && <WelcomePanel />}
        {result && (
          <div className="report-wrap">
            {partial && <div className="partial-banner"><span>◒</span><div><strong>Partial data returned</strong><p>Some profile or comment data may be unavailable. Counts below show the data actually returned.</p></div></div>}
            <section id="overview" className="report-section">
              <div className="report-heading">
                <div><div className="eyebrow">ANALYSIS REPORT {demoMode && <span className="demo-badge">DEMO DATA</span>}</div><h2>{analysis.title || 'Reel overview'}</h2></div>
                {instagram.url || url ? <a className="open-reel" href={instagram.url || url} target="_blank" rel="noreferrer">Open Reel <span>↗</span></a> : <span className="demo-badge">SAVED RESPONSE</span>}
              </div>
              <div className="reel-summary-row">
                <div className="reel-preview"><span className="play-glyph">▶</span><span className="duration-label">{typeof instagram.duration_seconds === 'number' ? formatTime(instagram.duration_seconds) : 'VIDEO'}</span></div>
                <div className="reel-info"><div className="reel-creator">@{instagram.creator || profile?.username || 'Creator unavailable'} <span className="divider-dot">·</span> <span>{analysis.category || 'Category unavailable'}</span></div><p>{instagram.caption || analysis.summary || 'No caption was returned.'}</p><div className="reel-url">{instagram.url || url}</div></div>
              </div>
              <div className="kpi-grid">
                <MetricCard label="Views" value={formatCount(instagram.views)} detail="Reel plays" glyph="◉" />
                <MetricCard label="Likes" value={formatCount(instagram.likes)} detail="Reel likes" glyph="♡" />
                <MetricCard label="Comments" value={formatCount(instagram.comments)} detail={`${formatCount(result.comments_data?.extracted)} retrieved`} glyph="▤" />
                <MetricCard label="Followers" value={formatCount(profile?.followers_count)} detail="Creator profile" glyph="◎" />
              </div>
              <div className="overview-grid">
                <article className="panel summary-panel">
                  <PanelTitle eyebrow="VIDEO SUMMARY" title="The story in a few lines" />
                  <p className="summary-text">{analysis.summary || 'Summary unavailable for this analysis.'}</p>
                  <div className="summary-meta"><span className="tiny-tag">{analysis.category || 'Category unavailable'}</span>{analysis.language && <span className="tiny-tag subtle">{analysis.language}</span>}</div>
                </article>
                <article className="panel scene-preview-panel">
                  <PanelTitle eyebrow="SCENE MAP" title="Video timeline" action={<button className="text-link" onClick={() => navigate('video')}>Full breakdown →</button>} />
                  {scenes.length ? <SceneTimeline scenes={scenes} selected={selectedScene} onSelect={setSelectedScene} /> : <EmptyState text="No scene timestamps were returned." />}
                  {scenes[selectedScene] && <p className="scene-preview-text">{scenes[selectedScene].description || 'Scene description unavailable.'}</p>}
                </article>
              </div>
            </section>

            <section id="video" className="report-section">
              <SectionHeader eyebrow="VIDEO INTELLIGENCE" title="What happens in the Reel" description="Scene details and audio observations from the video analysis." />
              <div className="panel timeline-panel">
                <PanelTitle eyebrow="SCENE TIMELINE" title={`${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'} detected`} />
                {scenes.length ? <SceneTimeline scenes={scenes} selected={selectedScene} onSelect={setSelectedScene} /> : <EmptyState text="Scene analysis is unavailable." />}
                {scenes[selectedScene] && <SceneDetail scene={scenes[selectedScene]} index={selectedScene} />}
              </div>
              <div className="video-detail-grid">
                <article className="panel"><PanelTitle eyebrow="AUDIO" title="Transcript & sound" />
                  {result.transcript_available && analysis.audio?.transcript ? <><div className="machine-label">MACHINE-PRODUCED TRANSCRIPT · MAY BE INACCURATE</div><blockquote className="transcript">“{analysis.audio.transcript}”</blockquote></> : <EmptyState text="No transcript was returned for this Reel." />}
                  {analysis.audio?.music_and_sounds && <div className="detail-row"><span>Music & sounds</span><p>{analysis.audio.music_and_sounds}</p></div>}
                  {analysis.audio?.speaker_descriptions?.length ? <div className="detail-row"><span>Speaker descriptions</span><p>{analysis.audio.speaker_descriptions.join(' · ')}</p></div> : null}
                </article>
                <article className="panel"><PanelTitle eyebrow="INTERPRETATION" title="Narrative & intent" />
                  <InfoBlock label="Tone" value={analysis.sentiment_and_tone} /><InfoBlock label="Content intent" value={analysis.content_intent} /><InfoBlock label="Narrative structure" value={analysis.narrative_structure} />
                </article>
              </div>
              <div className="video-detail-grid lower-grid">
                <TextListPanel title="Notable observations" eyebrow="OBSERVATIONS" items={analysis.notable_observations} empty="No notable observations were returned." />
                <TextListPanel title="Uncertainties" eyebrow="LIMITS" items={analysis.uncertainties} empty="No uncertainties were reported." />
              </div>
            </section>

            <section id="creator" className="report-section">
              <SectionHeader eyebrow="CREATOR PROFILE" title="Public creator context" description="Profile details returned by the profile extraction workflow." />
              <CreatorPanel profile={profile} />
            </section>

            <section id="audience" className="report-section">
              <SectionHeader eyebrow="AUDIENCE SIGNALS" title="What commenters are saying" description="A sample of retrieved public comments, not a census of all viewers." />
              <AudiencePanel result={result} comments={comments} />
            </section>

            <section id="hashtags" className="report-section">
              <SectionHeader eyebrow="HASHTAG INTELLIGENCE" title="Topics and tags" description="Extracted tags are kept separate from rule-based suggestions." />
              <HashtagPanel result={result} />
            </section>

            <section id="engagement" className="report-section">
              <SectionHeader eyebrow="ENGAGEMENT ANALYTICS" title="Descriptive rates" description="Derived from returned metrics. These ratios do not measure reach quality or retention." />
              <EngagementPanel result={result} comments={comments} />
            </section>
          </div>
        )}
        <footer className="footer"><span>REEL INTELLIGENCE</span><span>Public data · source-labelled insights</span></footer>
      </main>
    </div>
  );
}

function WelcomePanel() {
  return <section className="welcome-panel"><div className="welcome-art"><span className="art-ring ring-one" /><span className="art-ring ring-two" /><span className="art-core">▶</span><span className="art-orbit orbit-a">#</span><span className="art-orbit orbit-b">◎</span></div><div className="welcome-copy"><div className="eyebrow">A CLEARER VIEW OF EVERY REEL</div><h2>Your analysis starts here.</h2><p>Paste a public Reel link to see its video story, creator profile and retrieved audience signals in one report.</p><div className="welcome-points"><span>01 <b>Video intelligence</b></span><span>02 <b>Creator context</b></span><span>03 <b>Public comment sample</b></span></div></div></section>;
}

function MetricCard({ label, value, detail, glyph }: { label: string; value: string; detail: string; glyph: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-glyph">{glyph}</span></div><strong>{value}</strong><span className="metric-detail">{detail}</span></article>;
}

function PanelTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <div className="panel-title"><div><div className="eyebrow">{eyebrow}</div><h3>{title}</h3></div>{action}</div>;
}

function SectionHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="section-header"><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p>{description}</p></div>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty-state"><span>—</span><p>{text}</p></div>;
}

function SceneTimeline({ scenes, selected, onSelect }: { scenes: Scene[]; selected: number; onSelect: (index: number) => void }) {
  const min = Math.min(...scenes.map((scene) => scene.start_seconds ?? 0));
  const max = Math.max(...scenes.map((scene) => scene.end_seconds ?? scene.start_seconds ?? 0));
  const total = Math.max(max - min, 1);
  return <div className="timeline">
    <div className="timeline-track">{scenes.map((scene, index) => {
      const duration = Math.max((scene.end_seconds ?? scene.start_seconds ?? min) - (scene.start_seconds ?? min), 0.2);
      const width = Math.max((duration / total) * 100, Math.min(10, 100 / scenes.length));
      return <button key={`${scene.start_seconds}-${index}`} className={`timeline-segment segment-${index % 5} ${index === selected ? 'active' : ''}`} style={{ flexBasis: `${width}%` }} onClick={() => onSelect(index)} aria-label={`Scene ${index + 1}, ${formatTime(scene.start_seconds)} to ${formatTime(scene.end_seconds)}`}><span>SCENE {String(index + 1).padStart(2, '0')}</span></button>;
    })}</div>
    <div className="timeline-times"><span>{formatTime(scenes[0]?.start_seconds)}</span><span>{formatTime(scenes[scenes.length - 1]?.end_seconds)}</span></div>
    <div className="timeline-labels">{scenes.map((scene, index) => <button key={`label-${index}`} className={selected === index ? 'active' : ''} onClick={() => onSelect(index)}><span className={`scene-swatch swatch-${index % 5}`} />{formatTime(scene.start_seconds)}</button>)}</div>
  </div>;
}

function SceneDetail({ scene, index }: { scene: Scene; index: number }) {
  return <div className="scene-detail"><div className="scene-number">{String(index + 1).padStart(2, '0')}</div><div className="scene-description"><div className="eyebrow">{formatTime(scene.start_seconds)} — {formatTime(scene.end_seconds)}</div><p>{scene.description || 'No scene description was returned.'}</p><div className="scene-tags">{scene.actions?.map((item) => <span key={`a-${item}`}>{item}</span>)}{scene.objects?.map((item) => <span key={`o-${item}`}>{item}</span>)}</div>{scene.on_screen_text?.length ? <div className="screen-text"><span>ON-SCREEN TEXT</span>{scene.on_screen_text.join(' · ')}</div> : null}</div></div>;
}

function InfoBlock({ label, value }: { label: string; value?: string }) {
  return <div className="info-block"><span>{label}</span><p>{value || 'Not available in this analysis.'}</p></div>;
}

function TextListPanel({ title, eyebrow, items, empty }: { title: string; eyebrow: string; items?: string[]; empty: string }) {
  return <article className="panel"><PanelTitle eyebrow={eyebrow} title={title} />{items?.length ? <ul className="bullet-list">{items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : <EmptyState text={empty} />}</article>;
}

function CreatorPanel({ profile }: { profile?: AnalysisResponse['creator_profile'] }) {
  const [imageFailed, setImageFailed] = useState(false);
  if (!profile || profile.availability === 'unavailable' || (!profile.username && !profile.display_name)) return <article className="panel"><EmptyState text="Creator profile details were not returned for this Reel." /></article>;
  const initials = (profile.display_name || profile.username || 'Creator').slice(0, 2).toUpperCase();
  const imageUrl = safeHttpUrl(profile.profile_picture_url);
  return <article className="panel creator-panel"><div className="creator-identity">{imageUrl && !imageFailed ? <img src={imageUrl} alt="Creator profile" onError={() => setImageFailed(true)} /> : <div className="creator-fallback">{initials}</div>}<div><div className="creator-name-row"><h3>{profile.display_name || `@${profile.username}`}</h3>{profile.is_verified === true && <span className="verified-badge" title="Verified">✓</span>}</div><p>@{profile.username || 'Username unavailable'}{profile.is_private === true ? ' · Private account' : profile.is_private === false ? ' · Public account' : ''}</p></div><StatusTag status={profile.availability === 'partial' ? 'Partial profile' : 'Public profile'} /></div>
    <p className="creator-bio">{profile.biography || 'No biography was returned.'}</p>
    <div className="creator-stats"><Stat label="Followers" value={formatCount(profile.followers_count)} /><Stat label="Following" value={formatCount(profile.following_count)} /><Stat label="Posts" value={formatCount(profile.posts_count)} /></div>
    <div className="creator-links">{profile.external_links?.length ? profile.external_links.map((link) => { const safe = safeHttpUrl(link); return safe ? <a href={safe} key={link} target="_blank" rel="noreferrer">{link.replace(/^https?:\/\//, '')} ↗</a> : null; }) : <span className="muted">No external links returned.</span>}</div>
    {profile.missing_fields?.length ? <p className="source-note">Some public profile fields were unavailable: {profile.missing_fields.join(', ').replaceAll('_', ' ')}.</p> : null}
  </article>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="creator-stat"><strong>{value}</strong><span>{label}</span></div>;
}

function safeHttpUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function StatusTag({ status }: { status: string }) {
  return <span className="status-tag"><span className="live-dot" />{status}</span>;
}

function AudiencePanel({ result, comments }: { result: AnalysisResponse; comments: Comment[] }) {
  const requested = result.comments_data?.requested;
  const extracted = result.comments_data?.extracted ?? comments.length;
  const demographics = result.audience_demographics;
  const coverage = typeof requested === 'number' && requested > 0 && typeof result.comments_data?.extracted === 'number'
    ? `${Math.min(100, (result.comments_data.extracted / requested) * 100).toFixed(0)}%`
    : 'Unavailable';
  const language = result.audience_demographics?.comment_language_distribution;
  const ranked = [...comments].filter((comment) => typeof comment.likes === 'number').sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0)).slice(0, 5);
  const emojiOnly = comments.filter((comment) => isEmojiOnly(comment.text || '')).length;
  const blank = comments.filter((comment) => !(comment.text || '').trim()).length;
  const textComments = comments.length - emojiOnly - blank;
  const errors = result.comments_data?.diagnostics?.errors ?? [];
  return <>
    <div className="demographic-grid">
      <DemographicCard label="AGE DISTRIBUTION" value={demographics?.age_distribution?.status} reason={demographics?.age_distribution?.reason} />
      <DemographicCard label="GENDER DISTRIBUTION" value={demographics?.gender_distribution?.status} reason={demographics?.gender_distribution?.reason} />
      <DemographicCard label="GEOGRAPHIC DISTRIBUTION" value={demographics?.geographic_distribution?.status} reason={demographics?.geographic_distribution?.reason} />
    </div>
    <div className="audience-kpis"><MetricCard label="Comments requested" value={formatCount(requested)} detail="Configured collection limit" glyph="⌁" /><MetricCard label="Comments retrieved" value={formatCount(extracted)} detail="Public comment sample" glyph="▤" /><MetricCard label="Sample coverage" value={coverage} detail="Retrieved ÷ requested" glyph="◌" /></div>
    {errors.some((item) => item.error === 'replies_need_login') && <div className="sample-note">The Actor reports that some of Instagram’s displayed count may be replies. Replies were not collected in this run.</div>}
    <div className="audience-grid"><article className="panel"><PanelTitle eyebrow="COMMENT SAMPLE" title="Retrieved public comments" action={<span className="sample-tag">SAMPLE-BASED</span>} />
      <div className="comment-groups"><span>{textComments} text</span><span>{emojiOnly} emoji-only</span><span>{blank} blank</span></div>
      {comments.length ? <div className="comment-list">{comments.slice(0, 30).map((comment, index) => <CommentCard comment={comment} key={comment.id ?? `${comment.author}-${index}`} />)}</div> : <EmptyState text="No comments were returned." />}
      {comments.length > 30 && <p className="source-note">Showing 30 of {comments.length} retrieved comments.</p>}
    </article><div className="audience-side"><article className="panel"><PanelTitle eyebrow="LANGUAGE SIGNAL" title="Comment language / script" /><p className="source-note">Computed from the retrieved comment sample. This is not viewer or follower demographics.</p>{language?.data?.length ? <div className="language-bars">{language.data.map((row) => <div className="language-row" key={row.language_or_script}><div><span>{row.language_or_script}</span><b>{row.count}</b></div><div className="bar-track"><span style={{ width: `${Math.max(3, Math.min(100, (row.share ?? 0) * 100))}%` }} /></div></div>)}</div> : <EmptyState text="No language signal was returned." />}<span className="sample-tag">{language?.sample_size ?? comments.length} comments sampled</span></article>
      <article className="panel"><PanelTitle eyebrow="TOP COMMENTS" title="Most liked in this sample" />{ranked.length ? ranked.map((comment, index) => <div className="top-comment" key={comment.id ?? index}><span className="rank">0{index + 1}</span><div><p>{comment.text || 'Blank comment'}</p><small>@{comment.author || 'unknown'} · {formatCount(comment.likes)} likes</small></div></div>) : <EmptyState text="Comment likes were unavailable." />}</article></div></div>
  </>;
}

function DemographicCard({ label, value, reason }: { label: string; value?: string; reason?: string }) {
  const unavailable = !value || value === 'unavailable';
  return <article className="demographic-card"><span className="eyebrow">{label}</span><strong>{unavailable ? 'Not available from public Reel data' : value}</strong><p>{reason || 'Actual viewer demographics require authorized Instagram Insights data.'}</p></article>;
}

function CommentCard({ comment }: { comment: Comment }) {
  return <div className="comment-card"><div className="comment-avatar">{(comment.author || '?').slice(0, 1).toUpperCase()}</div><div className="comment-body"><div className="comment-head"><strong>@{comment.author || 'unknown'}</strong><span>{safeDate(comment.timestamp)}</span></div><p>{comment.text || <em>Blank comment</em>}</p><div className="comment-meta"><span>♡ {formatCount(comment.likes)}</span>{typeof comment.reply_count === 'number' && <span>↳ {formatCount(comment.reply_count)} replies</span>}</div></div></div>;
}

function HashtagPanel({ result }: { result: AnalysisResponse }) {
  const data = result.hashtag_intelligence;
  const rawTags = data?.extracted_hashtags ?? result.instagram?.hashtags ?? [];
  const tags = rawTags.map((item) => typeof item === 'string' ? item : item.hashtag).filter((tag): tag is string => Boolean(tag));
  const categories = Object.entries(data?.categories ?? {}).filter(([, values]) => values?.length);
  const suggestions = data?.suggested_hashtags ?? [];
  return <div className="hashtag-grid"><article className="panel"><PanelTitle eyebrow="FROM THE CAPTION" title="Extracted hashtags" action={<span className="data-tag">EXTRACTED</span>} />{tags.length ? <div className="hashtag-cloud">{tags.map((tag, index) => <span className={`hashtag-chip tone-${index % 4}`} key={`${tag}-${index}`}>{tag.startsWith('#') ? tag : `#${tag}`}</span>)}</div> : <EmptyState text="No caption hashtags were returned." />}<div className="niche-box"><span className="eyebrow">MAIN CONTENT NICHE</span><strong>{data?.main_content_niche || result.analysis?.category || 'Unavailable'}</strong><p>Based on available caption, hashtag and video-analysis fields.</p></div></article>
    <article className="panel"><PanelTitle eyebrow="IDEAS TO CONSIDER" title="Suggested hashtags" action={<span className="suggested-tag">SUGGESTED</span>} />{suggestions.length ? <div className="hashtag-cloud">{suggestions.map((tag) => <span className="hashtag-chip suggested-chip" key={tag}>{tag}</span>)}</div> : <EmptyState text="No suggestions were returned for this topic." />}<p className="source-note">Suggestions are rule-based. Trending status was not checked.</p><div className="category-divider" /><PanelTitle eyebrow="CLASSIFICATION" title="Extracted tag groups" />{categories.length ? <div className="category-list">{categories.map(([name, values]) => <div className="category-row" key={name}><span>{name.replaceAll('_', ' ')}</span><div>{values.map((tag) => <small key={`${name}-${tag}`}>{tag}</small>)}</div></div>)}</div> : <EmptyState text="Hashtag categories are unavailable." />}</article></div>;
}

function EngagementPanel({ result, comments }: { result: AnalysisResponse; comments: Comment[] }) {
  const metrics = result.instagram ?? {};
  const likesRate = percent(metrics.likes, metrics.views);
  const commentRate = percent(metrics.comments, metrics.views);
  const totalRate = percent(typeof metrics.likes === 'number' && typeof metrics.comments === 'number' ? metrics.likes + metrics.comments : null, metrics.views);
  const avgLikes = averageCommentLikes(comments);
  return <div className="engagement-grid"><RateCard title="Like rate by views" value={formatPercent(likesRate)} formula="likes ÷ views × 100" available={likesRate !== null} /><RateCard title="Comment rate by views" value={formatPercent(commentRate)} formula="comments ÷ views × 100" available={commentRate !== null} /><RateCard title="Engagement by views" value={formatPercent(totalRate)} formula="(likes + comments) ÷ views × 100" available={totalRate !== null} /><RateCard title="Avg. likes per retrieved comment" value={avgLikes === null ? 'Unavailable' : avgLikes.toFixed(1)} formula="valid comment likes ÷ comments with likes" available={avgLikes !== null} /></div>;
}

function RateCard({ title, value, formula, available }: { title: string; value: string; formula: string; available: boolean }) {
  return <article className="panel rate-card"><span className="eyebrow">{title}</span><strong>{value}</strong><code>{formula}</code><span className={available ? 'derived-label' : 'muted'}>{available ? 'DERIVED FROM RETURNED DATA' : 'Required metrics unavailable'}</span></article>;
}

export default App;
