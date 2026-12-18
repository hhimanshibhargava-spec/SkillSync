import { HERO_PREVIEW_MEMBERS } from '../data/mockData';
import ArcticBackdrop from './ArcticBackdrop';
import {
  ArcticCatMascot,
  ArrowRightIcon,
  CheckCircleIcon,
  SparklesIcon,
} from './Icons';
import './Hero.css';

export default function Hero({ onFindTeam, onCreateTeam }) {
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
              <span>Balanced 2–4 person squads</span>
            </div>
            <div className="hero-highlight-item">
              <CheckCircleIcon size={16} />
              <span>Free for students</span>
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <div className="preview-card-wrap">
            {/* Subtle supporting white tech-cat mascot */}
            <div className="mascot-companion" title="Koda · SkillSync AI Companion">
              <ArcticCatMascot size={54} />
            </div>

            <div className="preview-card">
              <div className="preview-card-header">
                <div>
                  <div className="preview-label-row">
                    <span className="preview-status-dot" aria-hidden="true" />
                    <p className="preview-label">Recommended Squad</p>
                  </div>
                  <h2 className="preview-team-name">PulseGrid AI · HackMIT</h2>
                </div>
                <span className="match-pill">96% Skill Match</span>
              </div>

              <div className="preview-compatibility-bar" aria-hidden="true">
                <span className="compatibility-fill" />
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
                      Open Role: Frontend Developer
                    </p>
                    <p className="open-slot-sub">
                      Looking for React &amp; TypeScript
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
