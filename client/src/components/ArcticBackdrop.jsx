import './ArcticBackdrop.css';

export default function ArcticBackdrop() {
  return (
    <div className="arctic-backdrop" aria-hidden="true">
      {/* Soft glacial atmosphere gradients */}
      <div className="arctic-aura arctic-aura-left" />
      <div className="arctic-aura arctic-aura-right" />

      {/* Subtle glowing digital network lines & connected skill nodes */}
      <svg
        className="arctic-network-svg"
        viewBox="0 0 1440 620"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="arctic-line-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3A7CB8" stopOpacity="0.22" />
            <stop offset="50%" stopColor="#5EB3EC" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#3A7CB8" stopOpacity="0.1" />
          </linearGradient>

          <linearGradient id="ridge-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#CBE4F9" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#F5F9FD" stopOpacity="0.02" />
          </linearGradient>

          <linearGradient id="ridge-mid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DCEEFD" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.08" />
          </linearGradient>

          <linearGradient id="ridge-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EAF4FD" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.96" />
          </linearGradient>
        </defs>

        {/* Fine digital constellation lines */}
        <g stroke="url(#arctic-line-grad)" strokeWidth="1.2">
          <path d="M90 125 L235 88 L385 162 L525 110" />
          <path d="M235 88 L290 220 L385 162" />
          <path d="M910 92 L1060 148 L1215 84 L1350 154" />
          <path d="M1060 148 L1135 248 L1290 218 L1350 154" />
          <path d="M775 182 L910 92" strokeDasharray="4 5" />
        </g>

        {/* Glowing connected skill nodes */}
        <g>
          <circle cx="90" cy="125" r="3.5" fill="#7CC4FA" opacity="0.65" />
          <circle cx="235" cy="88" r="4.5" fill="#3A7CB8" opacity="0.45" />
          <circle cx="235" cy="88" r="10" fill="#7CC4FA" opacity="0.16" />
          <circle cx="385" cy="162" r="3.5" fill="#5EB3EC" opacity="0.55" />
          <circle cx="525" cy="110" r="3" fill="#3A7CB8" opacity="0.35" />
          <circle cx="290" cy="220" r="3" fill="#5EB3EC" opacity="0.4" />

          <circle cx="910" cy="92" r="3.5" fill="#5EB3EC" opacity="0.5" />
          <circle cx="1060" cy="148" r="4.5" fill="#256094" opacity="0.45" />
          <circle cx="1060" cy="148" r="11" fill="#7CC4FA" opacity="0.18" />
          <circle cx="1215" cy="84" r="3.5" fill="#7CC4FA" opacity="0.65" />
          <circle cx="1350" cy="154" r="4" fill="#3A7CB8" opacity="0.45" />
          <circle cx="1135" cy="248" r="3" fill="#5EB3EC" opacity="0.45" />
          <circle cx="1290" cy="218" r="3" fill="#7CC4FA" opacity="0.5" />
        </g>

        {/* Misty icy-blue mountain-inspired layered ridges */}
        <path
          d="M0 495 L195 365 L370 445 L560 325 L765 430 L965 340 L1185 438 L1340 355 L1440 410 L1440 620 L0 620 Z"
          fill="url(#ridge-back)"
        />
        <path
          d="M0 535 L145 435 L335 505 L510 398 L715 495 L915 405 L1120 490 L1295 415 L1440 480 L1440 620 L0 620 Z"
          fill="url(#ridge-mid)"
        />
        <path
          d="M0 570 L240 485 L465 552 L690 470 L935 550 L1165 480 L1440 545 L1440 620 L0 620 Z"
          fill="url(#ridge-front)"
        />
        {/* Crisp glacial ridge crest highlight */}
        <path
          d="M0 570 L240 485 L465 552 L690 470 L935 550 L1165 480 L1440 545"
          stroke="#FFFFFF"
          strokeOpacity="0.85"
          strokeWidth="1.5"
        />
      </svg>

      {/* Misty horizon soften layer */}
      <div className="arctic-mist-layer" />

      {/* Tasteful floating developer symbols */}
      <span className="arctic-glyph glyph-code">&lt;/&gt;</span>
      <span className="arctic-glyph glyph-braces">{'{ }'}</span>
      <span className="arctic-glyph glyph-node">
        <span className="glyph-node-dot" />
        sync()
      </span>

      {/* Very light floating ice particles */}
      <span className="ice-particle p1" />
      <span className="ice-particle p2" />
      <span className="ice-particle p3" />
      <span className="ice-particle p4" />
      <span className="ice-particle p5" />
      <span className="ice-particle p6" />
    </div>
  );
}
