export const HOW_IT_WORKS_STEPS = [
  {
    id: 'create-profile',
    stepNumber: '01',
    title: 'Create Profile',
    description:
      'Add your technical stack, hackathon interests, experience level, and the role you want to play on a team.',
    actionLabel: 'Set up profile',
    actionType: 'auth-register',
  },
  {
    id: 'discover-teammates',
    stepNumber: '02',
    title: 'Discover Teammates',
    description:
      'Browse compatible students and open hackathon squads filtered by complementary skills and shared goals.',
    actionLabel: 'Explore teams',
    actionType: 'find-teams',
  },
  {
    id: 'build-your-team',
    stepNumber: '03',
    title: 'Build Your Team',
    description:
      'Send a quick invite, balance your frontend, backend, and design roles, and start shipping before kickoff.',
    actionLabel: 'Create a team',
    actionType: 'create-team',
  },
];

export const FEATURES = [
  {
    id: 'skill-matching',
    title: 'Skill-Based Matching',
    description:
      'Go beyond random Discord threads. Match with students based on verified tech stacks, hackathon tracks, and real project goals.',
    highlight: 'Smart Skill Filters',
    iconKey: 'sparkles',
    accent: 'steel',
  },
  {
    id: 'balanced-teams',
    title: 'Balanced Teams',
    description:
      'Avoid four-frontend-developer bottlenecks. Spot missing roles at a glance so every squad combines engineering, design, and product.',
    highlight: 'Complementary Roles',
    iconKey: 'layers',
    accent: 'ice',
  },
  {
    id: 'simple-creation',
    title: 'Simple Team Creation',
    description:
      'Post your hackathon idea in under a minute, list the exact roles you need, and review incoming join requests in one place.',
    highlight: 'Launch in 60 Seconds',
    iconKey: 'rocket',
    accent: 'steel',
  },
];

export const HERO_PREVIEW_MEMBERS = [
  {
    name: 'Maya Lin',
    role: 'UI/UX Designer',
    skills: ['Figma', 'Prototyping'],
    initials: 'ML',
    tone: 'ice',
  },
  {
    name: 'Liam Carter',
    role: 'Backend Dev',
    skills: ['Node.js', 'PostgreSQL'],
    initials: 'LC',
    tone: 'steel',
  },
  {
    name: 'Priya Nair',
    role: 'ML / AI Engineer',
    skills: ['Python', 'PyTorch'],
    initials: 'PN',
    tone: 'navy',
  },
];

export const ROLE_OPTIONS = [
  'Frontend',
  'Backend',
  'UI/UX',
  'ML/AI',
  'Mobile',
  'Product',
];

export const SKILL_SUGGESTIONS = [
  'React',
  'TypeScript',
  'Node.js',
  'Python',
  'Figma',
  'Tailwind CSS',
  'PostgreSQL',
  'PyTorch',
  'Flutter',
  'FastAPI',
];

export const INITIAL_TEAMS = [
  {
    id: 'team-1',
    name: 'PulseGrid AI',
    hackathon: 'HackMIT 2026 · HealthTech',
    description:
      'Building a real-time triage assistant that helps campus clinics route urgent student care faster.',
    membersCount: 3,
    maxMembers: 4,
    neededRoles: ['Frontend', 'UI/UX'],
    skills: ['React', 'Python', 'FastAPI', 'Figma'],
    matchScore: 96,
    lead: 'Maya Lin',
  },
  {
    id: 'team-2',
    name: 'EcoRoute',
    hackathon: 'TreeHacks · Sustainability',
    description:
      'Campus micro-mobility planner calculating the lowest-carbon commute across buses, bikes, and walkways.',
    membersCount: 2,
    maxMembers: 4,
    neededRoles: ['Backend', 'Mobile'],
    skills: ['Flutter', 'Node.js', 'PostgreSQL'],
    matchScore: 91,
    lead: 'Arjun Mehta',
  },
  {
    id: 'team-3',
    name: 'StudyBuddy Sync',
    hackathon: 'CalHacks · EdTech',
    description:
      'Peer study room matcher pairing university students taking the same STEM courses for live problem-solving.',
    membersCount: 3,
    maxMembers: 4,
    neededRoles: ['ML/AI'],
    skills: ['React', 'TypeScript', 'Python', 'PyTorch'],
    matchScore: 89,
    lead: 'Sofia Alvarez',
  },
  {
    id: 'team-4',
    name: 'FinLit Quest',
    hackathon: 'PennApps · FinTech',
    description:
      'Interactive budgeting simulator helping first-year college students manage scholarships, rent, and meal plans.',
    membersCount: 2,
    maxMembers: 4,
    neededRoles: ['Frontend', 'Product'],
    skills: ['React', 'Figma', 'Node.js'],
    matchScore: 87,
    lead: 'Devon Brooks',
  },
];
