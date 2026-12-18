import { FEATURES } from '../data/mockData';
import { LayersIcon, RocketIcon, SparklesIcon } from './Icons';
import './Features.css';

const FEATURE_ICONS = {
  sparkles: SparklesIcon,
  layers: LayersIcon,
  rocket: RocketIcon,
};

export default function Features({ onFindTeam, onCreateTeam }) {
  return (
    <section className="features-section" id="features">
      <div className="container">
        <div className="section-header">
          <span className="section-eyebrow">Why SkillSync</span>
          <h2 className="section-title">
            Everything You Need to Form a Winning Team
          </h2>
          <p className="section-subtitle">
            Designed specifically for student hackathons so every builder finds
            the right collaborators without awkward cold messages.
          </p>
        </div>

        <div className="features-grid">
          {FEATURES.map((feature) => {
            const IconComponent = FEATURE_ICONS[feature.iconKey];
            return (
              <article key={feature.id} className="feature-card">
                <div className={`feature-icon tone-${feature.accent}`}>
                  <IconComponent size={22} />
                </div>
                <span className={`feature-tag tone-${feature.accent}`}>
                  {feature.highlight}
                </span>
                <h3 className="feature-title">{feature.title}</h3>
                <p className="feature-description">{feature.description}</p>
              </article>
            );
          })}
        </div>

        <div className="features-cta-banner">
          <div className="cta-banner-copy">
            <h3>Ready for your next hackathon?</h3>
            <p>
              Explore open student squads or publish your project idea in
              seconds.
            </p>
          </div>
          <div className="cta-banner-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onFindTeam}
            >
              Find Your Team
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onCreateTeam}
            >
              Create a Team
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
