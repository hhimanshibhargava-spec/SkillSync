import { SkillSyncLogo } from './Icons';
import './Footer.css';

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer({ onNavigate, onOpenCreateTeam, onOpenAuth }) {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand-col">
          <div className="footer-brand">
            <SkillSyncLogo size={30} />
            <span className="footer-brand-name">
              Skill<span className="footer-brand-accent">Sync</span>
            </span>
          </div>
          <p className="footer-tagline">
            Helping students find complementary teammates and build balanced
            hackathon squads.
          </p>
        </div>

        <nav className="footer-links" aria-label="Footer navigation">
          <button
            type="button"
            className="footer-link"
            onClick={() => onNavigate('home')}
          >
            Home
          </button>
          <button
            type="button"
            className="footer-link"
            onClick={() => onNavigate('find-teams')}
          >
            Find Teams
          </button>
          <button
            type="button"
            className="footer-link"
            onClick={() => onNavigate('team-dashboard')}
          >
            Team Dashboard
          </button>
          <button
            type="button"
            className="footer-link"
            onClick={() => onNavigate('messages')}
          >
            Messages
          </button>
          <button
            type="button"
            className="footer-link"
            onClick={onOpenCreateTeam}
          >
            Create Team
          </button>
          <button
            type="button"
            className="footer-link"
            onClick={onOpenAuth}
          >
            Login / Register
          </button>
        </nav>
      </div>

      <div className="container footer-bottom">
        <p>© {CURRENT_YEAR} SkillSync. Built for student hackers.</p>
        <p className="footer-note">Match by skills, interests &amp; roles.</p>
      </div>
    </footer>
  );
}
