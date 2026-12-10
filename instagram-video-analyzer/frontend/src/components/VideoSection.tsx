import { formatTime } from '../lib/metrics';
import type { AnalysisResponse, Scene } from '../types';
import { EmptyState, PanelTitle, RevealSection, SectionHeader } from './SectionPrimitives';

export function SceneTimeline({ scenes, selected, onSelect }: {
  scenes: Scene[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const min = Math.min(...scenes.map((scene) => scene.start_seconds ?? 0));
  const max = Math.max(...scenes.map((scene) => scene.end_seconds ?? scene.start_seconds ?? 0));
  const total = Math.max(max - min, 1);

  return (
    <div className="timeline">
      <div className="timeline-track">
        {scenes.map((scene, index) => {
          const duration = Math.max((scene.end_seconds ?? scene.start_seconds ?? min) - (scene.start_seconds ?? min), 0.2);
          const width = Math.max((duration / total) * 100, Math.min(10, 100 / scenes.length));
          return (
            <button
              key={`${scene.start_seconds}-${index}`}
              type="button"
              className={`timeline-segment segment-${index % 5} ${index === selected ? 'active' : ''}`}
              style={{ flexBasis: `${width}%` }}
              onClick={() => onSelect(index)}
              aria-label={`Scene ${index + 1}, ${formatTime(scene.start_seconds)} to ${formatTime(scene.end_seconds)}`}
            >
              <span>SCENE {String(index + 1).padStart(2, '0')}</span>
            </button>
          );
        })}
      </div>
      <div className="timeline-times">
        <span>{formatTime(scenes[0]?.start_seconds)}</span>
        <span>{formatTime(scenes[scenes.length - 1]?.end_seconds)}</span>
      </div>
      <div className="timeline-labels">
        {scenes.map((scene, index) => (
          <button
            key={`label-${index}`}
            type="button"
            className={selected === index ? 'active' : ''}
            onClick={() => onSelect(index)}
          >
            <span className={`scene-swatch swatch-${index % 5}`} />
            {formatTime(scene.start_seconds)}
          </button>
        ))}
      </div>
    </div>
  );
}

function SceneDetail({ scene, index }: { scene: Scene; index: number }) {
  return (
    <div key={index} className="scene-detail scene-fade-in">
      <div className="scene-number">{String(index + 1).padStart(2, '0')}</div>
      <div className="scene-description">
        <div className="eyebrow">{formatTime(scene.start_seconds)} — {formatTime(scene.end_seconds)}</div>
        <p>{scene.description || 'No scene description was returned.'}</p>
        <div className="scene-tags">
          {scene.actions?.map((item) => <span key={`a-${item}`}>{item}</span>)}
          {scene.objects?.map((item) => <span key={`o-${item}`}>{item}</span>)}
        </div>
        {scene.on_screen_text?.length ? (
          <div className="screen-text">
            <span>ON-SCREEN TEXT</span>
            {scene.on_screen_text.join(' · ')}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function InfoBlock({ label, value }: { label: string; value?: string }) {
  return (
    <div className="info-block">
      <span>{label}</span>
      <p>{value || 'Not available in this analysis.'}</p>
    </div>
  );
}

function TextListPanel({ title, eyebrow, items, empty }: {
  title: string;
  eyebrow: string;
  items?: string[];
  empty: string;
}) {
  return (
    <article className="panel">
      <PanelTitle eyebrow={eyebrow} title={title} />
      {items?.length ? (
        <ul className="bullet-list">
          {items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
        </ul>
      ) : (
        <EmptyState text={empty} />
      )}
    </article>
  );
}

export function VideoSection({
  result,
  selectedScene,
  onSelectScene,
}: {
  result: AnalysisResponse;
  selectedScene: number;
  onSelectScene: (index: number) => void;
}) {
  const analysis = result.analysis ?? {};
  const scenes = analysis.scenes ?? [];
  const marketing = analysis.marketing;
  const hasMarketing = Boolean(marketing?.brand_or_product || marketing?.call_to_action || marketing?.techniques?.length);

  return (
    <RevealSection id="video">
      <SectionHeader
        eyebrow="VIDEO INTELLIGENCE"
        title="What happens in the Reel"
        description="Scene details, audio observations, and narrative cues from the video analysis."
      />

      <div className="panel timeline-panel">
        <PanelTitle eyebrow="SCENE TIMELINE" title={`${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'} detected`} />
        {scenes.length ? <SceneTimeline scenes={scenes} selected={selectedScene} onSelect={onSelectScene} /> : <EmptyState text="Scene analysis is unavailable." />}
        {scenes[selectedScene] && <SceneDetail scene={scenes[selectedScene]} index={selectedScene} />}
      </div>

      <div className="video-detail-grid">
        <article className="panel">
          <PanelTitle eyebrow="AUDIO" title="Transcript & sound" />
          {result.transcript_available && analysis.audio?.transcript ? (
            <>
              <div className="machine-label">MACHINE-PRODUCED TRANSCRIPT · MAY BE INACCURATE</div>
              <blockquote className="transcript">“{analysis.audio.transcript}”</blockquote>
            </>
          ) : (
            <EmptyState text="No transcript was returned for this Reel." />
          )}
          {analysis.audio?.music_and_sounds && (
            <div className="detail-row">
              <span>Music & sounds</span>
              <p>{analysis.audio.music_and_sounds}</p>
            </div>
          )}
          {analysis.audio?.speaker_descriptions?.length ? (
            <div className="detail-row">
              <span>Speaker descriptions</span>
              <p>{analysis.audio.speaker_descriptions.join(' · ')}</p>
            </div>
          ) : null}
        </article>

        <article className="panel">
          <PanelTitle eyebrow="INTERPRETATION" title="Narrative & intent" />
          <InfoBlock label="Tone" value={analysis.sentiment_and_tone} />
          <InfoBlock label="Content intent" value={analysis.content_intent} />
          <InfoBlock label="Narrative structure" value={analysis.narrative_structure} />
          {hasMarketing && (
            <div className="info-block">
              <span>Marketing signals</span>
              <p>
                {[
                  marketing?.brand_or_product ? `Brand/product: ${marketing.brand_or_product}` : null,
                  marketing?.call_to_action ? `CTA: ${marketing.call_to_action}` : null,
                  marketing?.techniques?.length ? `Techniques: ${marketing.techniques.join(', ')}` : null,
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
          )}
        </article>
      </div>

      <div className="video-detail-grid lower-grid">
        <TextListPanel title="Notable observations" eyebrow="OBSERVATIONS" items={analysis.notable_observations} empty="No notable observations were returned." />
        <TextListPanel title="Uncertainties" eyebrow="LIMITS" items={analysis.uncertainties} empty="No uncertainties were reported." />
      </div>
    </RevealSection>
  );
}
