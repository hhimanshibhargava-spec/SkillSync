import { useEffect, useRef, useState } from 'react';
import { HERO_PREVIEW_MEMBERS } from '../data/mockData';
import ArcticBackdrop from './ArcticBackdrop';
import {
  ArcticCatMascot,
  ArrowRightIcon,
  CheckCircleIcon,
  SparklesIcon,
} from './Icons';
import './Hero.css';

const CARD_BORDER_RADIUS = 18;
const MASCOT_START_RIGHT_OFFSET = 45;

function buildCardOrbit(width, height) {
  if (width < CARD_BORDER_RADIUS * 2 + 20 || height < CARD_BORDER_RADIUS * 2 + 20) {
    return null;
  }

  const r = CARD_BORDER_RADIUS;
  const startX = Math.max(r + 2, width - MASCOT_START_RIGHT_OFFSET);

  const path = [
    `M ${startX} 0`,
    `L ${width - r} 0`,
    `A ${r} ${r} 0 0 1 ${width} ${r}`,
    `L ${width} ${height - r}`,
    `A ${r} ${r} 0 0 1 ${width - r} ${height}`,
    `L ${r} ${height}`,
    `A ${r} ${r} 0 0 1 0 ${height - r}`,
    `L 0 ${r}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    `L ${startX} 0`,
    'Z',
  ].join(' ');

  const length = 2 * (width + height - 4 * r) + 2 * Math.PI * r;

  return { width, height, path, length };
}

export default function Hero({ onFindTeam, onCreateTeam, featuredTeam = null }) {
  const cardWrapRef = useRef(null);
  const [orbit, setOrbit] = useState(null);

  const previewTitle = featuredTeam
    ? `${featuredTeam.name} · ${featuredTeam.hackathon.split('·')[0].trim()}`
    : 'PulseGrid AI · HackMIT';
  const previewCapacity = featuredTeam
    ? `${featuredTeam.membersCount}/${featuredTeam.maxMembers} members`
    : '3/6 members';
  const previewMatchScore = featuredTeam?.matchScore ?? 96;
  const previewOpenRole = featuredTeam?.neededRoles?.[0] || 'Frontend Developer';
  const previewOpenSkills = featuredTeam?.skills?.slice(0, 2).join(' & ') || 'React & TypeScript';

  useEffect(() => {
    const element = cardWrapRef.current;
    if (!element) return;

    const updateOrbit = () => {
      const rect = element.getBoundingClientRect();
      const nextWidth = Math.round(rect.width);
      const nextHeight = Math.round(rect.height);
      if (nextWidth > 0 && nextHeight > 0) {
        setOrbit(buildCardOrbit(nextWidth, nextHeight));
      }
    };

    updateOrbit();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateOrbit);
      return () => window.removeEventListener('resize', updateOrbit);
    }

    const observer = new ResizeObserver(updateOrbit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const orbitStyle = orbit
    ? {
        '--orbit-path': `path('${orbit.path}')`,
        '--orbit-length': `${orbit.length.toFixed(2)}`,
      }
    : undefined;

  return (
    <section className="hero-section">
      <ArcticBackdrop />

      <div className="container hero-grid">
        <div className="hero-content">
          <div className="hero-badge">
            <SparklesIcon size={15} />
            <span>Built for Student Hackathons</span>
          </div>

          <h1 className="hero-title">
            Find Your People.{' '}
            <span className="hero-title-accent">Build Your Team.</span>
          </h1>

          <p className="hero-description">
            SkillSync connects student developers, designers, and innovators
            with complementary skills, shared hackathon interests, and balanced
            roles—so you spend less time searching and more time shipping.
          </p>

          <div className="hero-cta-group">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={onFindTeam}
            >
              <span>Find Your Team</span>
              <ArrowRightIcon size={18} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={onCreateTeam}
            >
              Create a Team
            </button>
          </div>

          <div className="hero-highlights">
            <div className="hero-highlight-item">
              <CheckCircleIcon size={16} />
              <span>Skill &amp; role matching</span>
            </div>
            <div className="hero-highlight-item">
              <CheckCircleIcon size={16} />
              <span>Balanced 2–6 person squads</span>
            </div>
            <div className="hero-highlight-item">
              <CheckCircleIcon size={16} />
              <span>Free for students</span>
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <div
            ref={cardWrapRef}
            className={`preview-card-wrap ${orbit ? 'has-orbit' : ''}`}
            style={orbitStyle}
          >
            {orbit && (
              <svg
                className="perimeter-trail-svg"
                viewBox={`0 0 ${orbit.width} ${orbit.height}`}
                fill="none"
                aria-hidden="true"
              >
                <path
                  d={orbit.path}
                  className="perimeter-trail-path trail-outer"
                  style={{ '--trail-len': '116' }}
                  strokeDasharray={`116 ${Math.max(1, orbit.length - 116)}`}
                />
                <path
                  d={orbit.path}
                  className="perimeter-trail-path trail-mid"
                  style={{ '--trail-len': '72' }}
                  strokeDasharray={`72 ${Math.max(1, orbit.length - 72)}`}
                />
                <path
                  d={orbit.path}
                  className="perimeter-trail-path trail-core"
                  style={{ '--trail-len': '34' }}
                  strokeDasharray={`34 ${Math.max(1, orbit.length - 34)}`}
                />
              </svg>
            )}

            {/* Existing supporting white tech-cat mascot */}
            <div
              className="mascot-companion"
              title="Koda · SkillSync AI Companion"
            >
              <ArcticCatMascot size={54} />
            </div>

            <div className="preview-card">
              <div className="preview-card-header">
                <div>
                  <div className="preview-label-row">
                    <span className="preview-status-dot" aria-hidden="true" />
                    <p className="preview-label">
                      Recommended Squad · {previewCapacity}
                    </p>
                  </div>
                  <h2 className="preview-team-name">{previewTitle}</h2>
                </div>
                <span className="match-pill">{previewMatchScore}% Skill Match</span>
              </div>

              <div className="preview-compatibility-bar" aria-hidden="true">
                <span
                  className="compatibility-fill"
                  style={{ width: `${Math.min(100, Math.max(0, previewMatchScore))}%` }}
                />
              </div>

              <div className="preview-members">
                {HERO_PREVIEW_MEMBERS.map((member) => (
                  <div key={member.name} className="preview-member-row">
                    <div className="preview-member-left">
                      <span className={`member-avatar tone-${member.tone}`}>
                        {member.initials}
                      </span>
                      <div>
                        <p className="member-name">{member.name}</p>
                        <p className="member-role">
                          <span className="role-dot" aria-hidden="true" />
                          {member.role}
                        </p>
                      </div>
                    </div>
                    <div className="member-skills">
                      {member.skills.map((skill) => (
                        <span key={skill} className="skill-chip">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="preview-open-slot">
                  <div>
                    <p className="open-slot-title">
                      Open Role: {previewOpenRole}
                    </p>
                    <p className="open-slot-sub">
                      Looking for {previewOpenSkills}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="open-slot-btn"
                    onClick={onFindTeam}
                  >
                    View Team
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
