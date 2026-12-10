import { useRef, useState, type FormEvent } from 'react';
import { isInstagramReelUrl, predictFromReel } from '../lib/api';
import type { AnalysisResponse, CreatorQuestionnaire, PredictionFromReelResponse } from '../types';
import './PredictionSection.css';

const goals = [
  'Increase engagement', 'Increase reach', 'Gain followers', 'Increase profile visits',
  'Generate leads or sales', 'Build personal brand',
];
const formats = [
  'Talking head', 'Voiceover tutorial', 'Educational Reel', 'Storytelling',
  'Product demonstration', 'Entertainment', 'Trending audio with visuals', 'Other',
];
const languages = ['English', 'Hindi', 'Spanish', 'Portuguese', 'Arabic', 'French', 'Other'];

interface Props {
  initialUrl?: string;
  onAnalysis: (analysis: AnalysisResponse) => void;
}

export function PredictionSection({ initialUrl = '', onAnalysis }: Props) {
  const [url, setUrl] = useState(initialUrl);
  const [niche, setNiche] = useState('');
  const [audience, setAudience] = useState('');
  const [goal, setGoal] = useState('Increase engagement');
  const [language, setLanguage] = useState('English');
  const [customLanguage, setCustomLanguage] = useState('');
  const [format, setFormat] = useState('Voiceover tutorial');
  const [customFormat, setCustomFormat] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [resources, setResources] = useState('');
  const [duration, setDuration] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState<PredictionFromReelResponse | null>(null);
  const requestLock = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestLock.current) return;
    setError('');
    const cleanUrl = url.trim();
    if (!isInstagramReelUrl(cleanUrl)) {
      setError('Enter a public Instagram Reel or post URL.');
      return;
    }
    const context: CreatorQuestionnaire = {
      niche: niche.trim(),
      target_audience: audience.trim(),
      primary_goal: goal,
      content_language: (language === 'Other' ? customLanguage : language).trim(),
      preferred_content_format: (format === 'Other' ? customFormat : format).trim(),
      audience_timezone: timezone.trim() || 'Asia/Kolkata',
      available_resources: resources.trim() || undefined,
      preferred_video_duration: duration ? Number(duration) : undefined,
    };
    if (!context.niche || !context.target_audience || !context.content_language || !context.preferred_content_format) {
      setError('Complete the required questionnaire fields before generating a prediction.');
      return;
    }

    requestLock.current = true;
    setLoading(true);
    setResponse(null);
    try {
      const generated = await predictFromReel(cleanUrl, context);
      setResponse(generated);
      onAnalysis(generated.reel_analysis);
      window.setTimeout(() => document.getElementById('prediction')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Prediction failed. Your questionnaire answers are preserved; please try again.');
    } finally {
      requestLock.current = false;
      setLoading(false);
    }
  }

  const prediction = response?.prediction;

  return (
    <section id="prediction" className="report-section prediction-section" aria-labelledby="prediction-title">
      <header className="prediction-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> NEXT-REEL PLANNER</div>
          <h2 id="prediction-title">AI Next Reel Prediction</h2>
          <p>Share your Reel and creator goals. We’ll analyze the video once, then build a personalized strategy for your next one.</p>
        </div>
        <span className="prediction-mark" aria-hidden="true">↗</span>
      </header>

      <form className="prediction-form panel" onSubmit={submit}>
        <div className="prediction-form-section">
          <div className="prediction-form-title"><span>01</span><div><strong>Your Reel</strong><small>Use a public Instagram Reel or post URL.</small></div></div>
          <label className="prediction-field prediction-field-wide">
            <span>Instagram Reel URL <b>Required</b></span>
            <input type="url" value={url} onChange={(event) => setUrl(event.target.value)} required placeholder="https://www.instagram.com/reel/..." disabled={loading} />
          </label>
        </div>

        <div className="prediction-form-section">
          <div className="prediction-form-title"><span>02</span><div><strong>Creator questionnaire</strong><small>A few details help tailor the strategy to your audience and goals.</small></div></div>
          <div className="prediction-fields-grid">
            <label className="prediction-field">
              <span>What is your content niche? <b>Required</b></span>
              <input value={niche} onChange={(event) => setNiche(event.target.value)} required maxLength={120} placeholder="e.g. Fitness, food, education" disabled={loading} />
            </label>
            <label className="prediction-field">
              <span>Who is your target audience? <b>Required</b></span>
              <input value={audience} onChange={(event) => setAudience(event.target.value)} required maxLength={500} placeholder="e.g. Busy beginners looking for home workouts" disabled={loading} />
            </label>
            <label className="prediction-field">
              <span>What is your main goal? <b>Required</b></span>
              <select value={goal} onChange={(event) => setGoal(event.target.value)} disabled={loading}>{goals.map((item) => <option key={item}>{item}</option>)}</select>
            </label>
            <label className="prediction-field">
              <span>What language do you create in? <b>Required</b></span>
              <select value={language} onChange={(event) => setLanguage(event.target.value)} disabled={loading}>{languages.map((item) => <option key={item}>{item}</option>)}</select>
              {language === 'Other' && <input className="prediction-subinput" value={customLanguage} onChange={(event) => setCustomLanguage(event.target.value)} required maxLength={80} placeholder="Type your language" disabled={loading} />}
            </label>
            <label className="prediction-field">
              <span>What type of Reel do you prefer? <b>Required</b></span>
              <select value={format} onChange={(event) => setFormat(event.target.value)} disabled={loading}>{formats.map((item) => <option key={item}>{item}</option>)}</select>
              {format === 'Other' && <input className="prediction-subinput" value={customFormat} onChange={(event) => setCustomFormat(event.target.value)} required maxLength={160} placeholder="Describe your preferred format" disabled={loading} />}
            </label>
          </div>
        </div>

        <details className="prediction-optional">
          <summary>Optional details <span>Timezone, resources and duration</span></summary>
          <div className="prediction-fields-grid optional-grid">
            <label className="prediction-field"><span>Audience timezone</span><input value={timezone} onChange={(event) => setTimezone(event.target.value)} maxLength={80} placeholder="Asia/Kolkata" disabled={loading} /><small>Use an IANA timezone, such as Asia/Kolkata or America/New_York.</small></label>
            <label className="prediction-field"><span>Preferred Reel duration (seconds)</span><input type="number" min={5} max={600} value={duration} onChange={(event) => setDuration(event.target.value)} placeholder="e.g. 30" disabled={loading} /></label>
            <label className="prediction-field prediction-field-wide"><span>What equipment or resources do you have?</span><textarea value={resources} onChange={(event) => setResources(event.target.value)} maxLength={1000} rows={3} placeholder="e.g. Smartphone, natural light, tripod" disabled={loading} /></label>
          </div>
        </details>

        {error && <div className="prediction-error" role="alert"><strong>Prediction couldn’t be completed</strong><span>{error}</span></div>}
        {loading && <div className="prediction-loading" role="status"><span className="spinner" aria-hidden="true" /><div><strong>Analyzing your Reel and preparing your strategy</strong><small>This can take several minutes. Keep this page open; the request runs the analysis and prediction together.</small></div></div>}
        <div className="prediction-submit-row"><span>Your answers stay in this form if the request fails.</span><button className="prediction-submit" type="submit" disabled={loading}>{loading ? 'Generating…' : 'Generate Prediction'} <span aria-hidden="true">↗</span></button></div>
      </form>

      {prediction && <PredictionResults prediction={prediction} onShowAnalysis={() => document.getElementById('overview')?.scrollIntoView({ behavior: 'smooth' })} />}
    </section>
  );
}

function PredictionResults({ prediction, onShowAnalysis }: { prediction: NonNullable<PredictionFromReelResponse['prediction']>; onShowAnalysis: () => void }) {
  const forecast = prediction.performance_forecast;
  return (
    <div className="prediction-results">
      <div className="prediction-result-top"><div><span className="prediction-success-dot" /> PREDICTION READY <span className="prediction-id">ID {prediction.prediction_id.slice(0, 8)}</span></div><button type="button" className="prediction-analysis-link" onClick={onShowAnalysis}>View Reel analysis ↑</button></div>

      <section className="prediction-result-section">
        <div className="prediction-result-title"><span>01</span><div><h3>Recommended Next Reel</h3><p>Built around your topic, audience, and goal.</p></div></div>
        <div className="prediction-strategy-card"><span className="prediction-kicker">{prediction.content_strategy.content_format} · {prediction.content_strategy.suggested_duration_seconds}s</span><h4>{prediction.content_strategy.recommended_topic}</h4><p>{prediction.content_strategy.recommended_concept}</p><blockquote>{prediction.content_strategy.reason}</blockquote><small>For: {prediction.content_strategy.target_audience}</small></div>
      </section>

      <section className="prediction-result-section">
        <div className="prediction-result-title"><span>02</span><div><h3>{prediction.script.title}</h3><p>Complete Reel script · {prediction.script.duration_seconds} seconds</p></div></div>
        <div className="prediction-hook"><span className="prediction-kicker">OPENING HOOK</span><strong>{prediction.script.hook}</strong></div>
        <div className="prediction-scenes">{prediction.script.scenes.map((scene) => <article className="prediction-scene" key={scene.scene_number}><div className="prediction-scene-time"><span>SCENE {String(scene.scene_number).padStart(2, '0')}</span><strong>{clock(scene.start_seconds)}–{clock(scene.end_seconds)}</strong></div><div className="prediction-scene-body"><p><b>Visual</b>{scene.visual_instructions}</p><p><b>Voiceover</b>{scene.spoken_dialogue_or_voiceover || 'No dialogue'}</p><p><b>On-screen text</b>{scene.on_screen_text || 'None'}</p><p><b>Edit</b>{scene.editing_and_transition_instructions}</p></div></article>)}</div>
        <div className="prediction-music"><span className="prediction-kicker">MUSIC DIRECTION</span><p>{prediction.script.background_music_direction}</p></div>
        <div className="prediction-caption-grid"><article><span className="prediction-kicker">SUGGESTED CAPTION</span><p>{prediction.script.caption}</p></article><article><span className="prediction-kicker">CALL TO ACTION</span><p>{prediction.script.call_to_action}</p></article></div>
      </section>

      <section className="prediction-result-section">
        <div className="prediction-result-title"><span>03</span><div><h3>Hashtag Strategy</h3><p>{prediction.hashtag_strategy.reasoning}</p></div></div>
        <div className="prediction-hashtag-grid">{([
          ['Primary', prediction.hashtag_strategy.primary], ['Niche', prediction.hashtag_strategy.niche], ['Discovery', prediction.hashtag_strategy.discovery],
        ] as const).map(([label, items]) => <article className="prediction-hashtag-group" key={label}><h4>{label}</h4>{items.length ? items.map((item) => <div className="prediction-hashtag" key={item.hashtag}><strong>{item.hashtag}</strong><p>{item.relevance} {item.reason}</p>{item.historical_performance_evidence && <small>Historical evidence: {item.historical_performance_evidence}</small>}</div>) : <p className="prediction-muted">No hashtags returned.</p>}</article>)}</div>
      </section>

      <section className="prediction-result-section">
        <div className="prediction-result-title"><span>04</span><div><h3>Posting Recommendations</h3><p>{prediction.upload_schedule.reasoning}</p></div></div>
        <div className="prediction-posting"><div className="prediction-post-days">{prediction.upload_schedule.recommended_days.length ? prediction.upload_schedule.recommended_days.map((day) => <span key={day}>{day}</span>) : <span>Days unavailable</span>}</div><div className="prediction-post-windows">{prediction.upload_schedule.recommended_time_windows.map((window, index) => <article key={`${window.start_time}-${index}`}><strong>{window.start_time}–{window.end_time}</strong><span>{window.confidence} confidence</span><small>{window.evidence_source.replaceAll('_', ' ')}</small></article>)}</div><p>Timezone: <b>{prediction.upload_schedule.timezone}</b> · Overall confidence: <b>{prediction.upload_schedule.confidence}</b></p></div>
      </section>

      <section className="prediction-result-section">
        <div className="prediction-result-title"><span>05</span><div><h3>Improvements from Previous Reel</h3><p>Recommendations include their reasoning and source reference.</p></div></div>
        <div className="prediction-improvements">{prediction.improvements.length ? prediction.improvements.map((item, index) => <article key={`${item.area}-${index}`}><span>{item.area.replaceAll('_', ' ')}</span><strong>{item.recommendation}</strong><p>{item.reason}</p><small>Evidence: {item.evidence_reference}</small></article>) : <p className="prediction-muted">No improvement recommendations were returned.</p>}</div>
      </section>

      <section className="prediction-result-section prediction-forecast-section">
        <div className="prediction-result-title"><span>06</span><div><h3>Performance Forecast</h3><p>Numerical estimates appear only when historical data is sufficient.</p></div></div>
        {forecast.status === 'insufficient_historical_data' ? <div className="prediction-forecast-empty"><strong>Not enough historical data for numerical estimates</strong><p>{forecast.explanation}</p><span>Views and engagement forecast are unavailable.</span></div> : <div className="prediction-forecast-values"><ForecastValue label="Estimated views" value={forecast.estimated_views ? `${forecast.estimated_views.minimum.toLocaleString()}–${forecast.estimated_views.maximum.toLocaleString()}` : 'Unavailable'} /><ForecastValue label="Estimated engagement rate" value={forecast.estimated_engagement_rate ? `${forecast.estimated_engagement_rate.minimum}–${forecast.estimated_engagement_rate.maximum}%` : 'Unavailable'} /><span>{forecast.confidence} confidence</span><p>{forecast.explanation}</p></div>}
        {!!forecast.assumptions.length && <ul className="prediction-assumptions">{forecast.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul>}
      </section>

      {!!prediction.limitations.length && <aside className="prediction-limitations"><strong>Evidence limitations</strong><ul>{prediction.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></aside>}
    </div>
  );
}

function ForecastValue({ label, value }: { label: string; value: string }) {
  return <article><span>{label}</span><strong>{value}</strong></article>;
}

function clock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
