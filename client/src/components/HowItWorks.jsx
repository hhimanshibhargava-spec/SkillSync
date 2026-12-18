import { HOW_IT_WORKS_STEPS } from '../data/mockData';
import {
  ArrowRightIcon,
  CompassIcon,
  UserPlusIcon,
  UsersIcon,
} from './Icons';
import './HowItWorks.css';

const STEP_ICONS = {
  'create-profile': UserPlusIcon,
  'discover-teammates': CompassIcon,
  'build-your-team': UsersIcon,
};

export default function HowItWorks({ onStepAction }) {
  return (
    <section className="how-section" id="how-it-works">
      <div className="container">
        <div className="section-header">
          <span className="section-eyebrow">How It Works</span>
          <h2 className="section-title">From Solo Hacker to Dream Squad</h2>
          <p className="section-subtitle">
            Three straightforward steps to connect with students who complement
            your strengths before the hackathon clock starts.
          </p>
        </div>

        <div className="steps-grid">
          {HOW_IT_WORKS_STEPS.map((step, index) => {
            const IconComponent = STEP_ICONS[step.id];
            return (
              <div key={step.id} className="step-wrapper">
                <article className="step-card">
                  <div className="step-card-top">
                    <span className="step-icon-box">
                      <IconComponent size={22} />
                    </span>
                    <span className="step-number">{step.stepNumber}</span>
                  </div>
                  <h3 className="step-title">{step.title}</h3>
                  <p className="step-description">{step.description}</p>
                  <button
                    type="button"
                    className="step-action-link"
                    onClick={() => onStepAction(step.actionType)}
                  >
                    <span>{step.actionLabel}</span>
                    <ArrowRightIcon size={15} />
                  </button>
                </article>

                {index < HOW_IT_WORKS_STEPS.length - 1 && (
                  <div className="step-connector" aria-hidden="true">
                    <ArrowRightIcon size={20} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
