import { useRef, useState } from 'react';
import { safeHttpUrl } from '../lib/metrics';
import { useInView } from '../lib/motion';
import type { CreatorProfile } from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { EmptyState, RevealSection, SectionHeader } from './SectionPrimitives';

export function CreatorProfileSection({ profile }: { profile?: CreatorProfile }) {
  const [imageFailed, setImageFailed] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const inView = useInView(cardRef);

  const unavailable = !profile || profile.availability === 'unavailable' || (!profile.username && !profile.display_name);

  const initials = (profile?.display_name || profile?.username || 'CR').slice(0, 2).toUpperCase();
  const imageUrl = safeHttpUrl(profile?.profile_picture_url);
  const safeLinks = (profile?.external_links ?? [])
    .map((link) => ({ raw: link, safe: safeHttpUrl(link) }))
    .filter((item): item is { raw: string; safe: string } => Boolean(item.safe));

  const privacyLabel = profile?.is_private === true
    ? 'Private account'
    : profile?.is_private === false
      ? 'Public account'
      : 'Privacy status unavailable';

  const availabilityLabel = profile?.availability === 'partial'
    ? 'Partial profile'
    : profile?.availability === 'available'
      ? 'Profile verified'
      : 'Public profile';

  const profileUrl = profile?.username ? `https://www.instagram.com/${profile.username}/` : null;

  return (
    <RevealSection id="creator">
      <SectionHeader
        eyebrow="CREATOR PROFILE"
        title="Creator context & reach"
        description="Public creator metadata returned by the profile extraction workflow."
        badge={
          !unavailable && (
            <span className={`availability-pill ${profile?.availability === 'partial' ? 'is-partial' : 'is-ok'}`}>
              <span className="live-dot" aria-hidden="true" />
              {availabilityLabel}
            </span>
          )
        }
      />

      {unavailable ? (
        <article className="panel creator-hero-panel">
          <EmptyState
            text="Creator profile details were not returned for this Reel."
            hint="Public profile fields could not be resolved from the Reel metadata."
          />
        </article>
      ) : (
        <article ref={cardRef} className="panel creator-hero-panel">
          <div className="creator-hero-top">
            <div className="creator-identity">
              <div className="creator-avatar-ring">
                {imageUrl && !imageFailed ? (
                  <img
                    src={imageUrl}
                    alt={`${profile.display_name || profile.username || 'Creator'} profile`}
                    onError={() => setImageFailed(true)}
                  />
                ) : (
                  <div className="creator-fallback" aria-hidden="true">{initials}</div>
                )}
              </div>

              <div className="creator-title-group">
                <div className="creator-name-row">
                  <h3>{profile.display_name || (profile.username ? `@${profile.username}` : 'Creator name unavailable')}</h3>
                  {profile.is_verified === true && (
                    <span className="verified-badge" title="Verified account" aria-label="Verified account">✓</span>
                  )}
                </div>
                <div className="creator-handle-row">
                  {profileUrl ? (
                    <a className="creator-handle-link" href={profileUrl} target="_blank" rel="noreferrer">
                      @{profile.username} <span>↗</span>
                    </a>
                  ) : (
                    <span className="creator-handle">@{profile.username || 'Username unavailable'}</span>
                  )}
                  <span className="divider-dot" aria-hidden="true">·</span>
                  <span className={`privacy-badge ${profile.is_private === true ? 'is-private' : profile.is_private === false ? 'is-public' : ''}`}>
                    {privacyLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="creator-stats-grid" aria-label="Creator statistics">
              <div className="creator-stat-tile">
                <span>Followers</span>
                <strong>
                  <AnimatedNumber value={profile.followers_count} format="compact" active={inView} />
                </strong>
              </div>
              <div className="creator-stat-tile">
                <span>Following</span>
                <strong>
                  <AnimatedNumber value={profile.following_count} format="compact" active={inView} />
                </strong>
              </div>
              <div className="creator-stat-tile">
                <span>Posts</span>
                <strong>
                  <AnimatedNumber value={profile.posts_count} format="compact" active={inView} />
                </strong>
              </div>
            </div>
          </div>

          <div className="creator-hero-body">
            <div className="creator-bio-wrap">
              <span className="eyebrow">BIOGRAPHY</span>
              {profile.biography ? (
                <p className="creator-bio">{profile.biography}</p>
              ) : (
                <p className="creator-bio is-muted">No public biography was returned.</p>
              )}
            </div>

            <div className="creator-links-wrap">
              <span className="eyebrow">EXTERNAL LINKS</span>
              {safeLinks.length > 0 ? (
                <div className="creator-links">
                  {safeLinks.map((link) => (
                    <a href={link.safe} key={link.raw} target="_blank" rel="noreferrer" className="creator-link-pill">
                      <span>{link.raw.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="muted">No external profile links returned.</p>
              )}
            </div>
          </div>

          {(profile.missing_fields?.length || profile.error) && (
            <p className="source-note creator-missing-note">
              {profile.error ? `${profile.error} ` : ''}
              {profile.missing_fields?.length
                ? `Unavailable public fields: ${profile.missing_fields.join(', ').replaceAll('_', ' ')}.`
                : null}
            </p>
          )}
        </article>
      )}
    </RevealSection>
  );
}
