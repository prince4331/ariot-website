/**
 * Production-accurate canonical initial Robotics content (CMS05).
 *
 * Mapped directly from the existing public Robotics page (`app/(marketing)/robotics/page.tsx`
 * and `app/(marketing)/robotics/_data.ts`) and validated against `roboticsContentSchema`.
 * Never uses test fixtures or invented marketing claims.
 */

import {
  ROBOTICS_CONTENT_SCHEMA_VERSION,
  roboticsContentSchema,
  type RoboticsContent,
} from './robotics-content-schema.ts';

const CANONICAL_ROBOTICS_RAW: RoboticsContent = {
  schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
  seo: {
    title: 'Autonomous Robotics',
    description:
      'ARIOT engineers autonomous robots with ROS 2, LiDAR SLAM, sensor fusion, AI vision, and autonomous navigation — built and validated for real environments in Bangladesh.',
    ogImage: {
      kind: 'static',
      src: '/media/home/ariot-cleanbot-home.webp',
      alt: 'ARIOT CleanBot industrial design concept render',
    },
  },
  hero: {
    eyebrow: 'ARIOT CLEANBOT · AUTONOMOUS FLOOR CLEANING',
    heading: 'Meet ARIOT CleanBot.',
    headingHighlight: 'CleanBot.',
    intro:
      'ARIOT CleanBot is an autonomous floor-cleaning robot being developed for universities and large facilities in Bangladesh. It aims to make routine cleaning more consistent, efficient, and easier to monitor.',
    statusLine: 'Prototype development · Testing and validation ongoing',
    image: {
      kind: 'static',
      src: '/media/home/ariot-cleanbot-home.webp',
      alt: 'ARIOT CleanBot industrial design concept render',
    },
    ctas: [
      { label: 'Meet CleanBot', href: '#cleanbot' },
      { label: 'Explore R&D', href: '/research' },
    ],
  },
  problem: {
    eyebrow: 'THE CLEANING CHALLENGE',
    heading: 'Large spaces. Repeated cleaning. Limited visibility.',
    subhead:
      'In universities and other large facilities, keeping floors consistently clean requires repeated work, coordinated teams, and constant supervision. But managers often lack a clear picture of what has been cleaned — and what still needs attention.',
    items: [
      {
        title: 'Repetitive manual work',
        description:
          'Large floor areas require repeated cleaning throughout the day, putting pressure on available staff and operating budgets.',
      },
      {
        title: 'Difficult supervision',
        description:
          'Supervisors need to coordinate cleaning teams across corridors, floors, and shared spaces, making consistency difficult to maintain.',
      },
      {
        title: 'No reliable coverage record',
        description:
          'Without digital cleaning records, it is difficult to verify completed areas, identify missed zones, or measure coverage over time.',
      },
    ],
    closing:
      'ARIOT CleanBot is being developed to address these challenges through planned autonomous cleaning and measurable coverage.',
  },
  solution: {
    eyebrow: 'THE CLEANBOT APPROACH',
    heading: 'A smarter way to manage floor cleaning.',
    subhead:
      'CleanBot is being developed to combine autonomous movement, planned cleaning routes, and digital coverage visibility in one platform.',
    steps: [
      {
        title: 'Plan the cleaning',
        description:
          'The intended workflow uses mapped floor areas and planned routes to organize repetitive cleaning tasks.',
      },
      {
        title: 'Navigate the facility',
        description:
          'The robot is being developed to follow cleaning routes and respond to obstacles using onboard sensing and navigation software.',
      },
      {
        title: 'Understand the coverage',
        description:
          'The planned monitoring system aims to show cleaning progress, coverage information, and areas that may need attention.',
      },
    ],
    note: 'CleanBot is in prototype development. Navigation, cleaning automation, and monitoring capabilities are being developed and validated in stages.',
  },
  technologies: [
    {
      key: 'ros-2',
      name: 'ROS 2',
      eyebrow: 'Middleware',
      description:
        'The robot software stack runs on ROS 2 so drivers, planners, and system nodes stay modular, testable, and portable across platforms.',
      status: 'IN_DEVELOPMENT',
      iconKey: 'layers',
      chips: ['Modular nodes', 'Simulation', 'Hardware drivers'],
    },
    {
      key: 'lidar-slam',
      name: 'LiDAR SLAM',
      eyebrow: 'Perception',
      description:
        'LiDAR-based mapping and localization let the robot build a floor map, locate itself inside it, and return to its dock without an operator.',
      status: 'IN_DEVELOPMENT',
      iconKey: 'radar',
      chips: ['Mapping', 'Localization', 'Re-docking'],
    },
    {
      key: 'sensor-fusion',
      name: 'Sensor Fusion',
      eyebrow: 'Estimation',
      description:
        'LiDAR, IMU, wheel odometry, and optional vision are fused so the robot keeps its position when surfaces, lighting, or floor layout change.',
      status: 'IN_DEVELOPMENT',
      iconKey: 'combine',
      chips: ['IMU', 'Odometry', 'Robustness'],
    },
    {
      key: 'ai-vision',
      name: 'AI Vision',
      eyebrow: 'Perception',
      description:
        'Vision models help distinguish obstacles, furniture, and people from false readings — so planning decisions are based on what is actually on the floor.',
      status: 'IN_DEVELOPMENT',
      iconKey: 'eye',
      chips: ['Object detection', 'Clutter handling'],
    },
    {
      key: 'autonomous-navigation',
      name: 'Autonomous Navigation',
      eyebrow: 'Planning',
      description:
        'Global and local planners steer the robot through doorways and around people, with recovery behaviours when the path is unexpectedly blocked.',
      status: 'IN_DEVELOPMENT',
      iconKey: 'navigation',
      chips: ['Global plan', 'Local plan', 'Recovery'],
    },
  ],
  flagship: {
    eyebrow: 'Flagship program',
    heading: 'ARIOT CleanBot — the robot we are building first',
    subhead:
      'A self-mapping, low-noise floor-cleaning robot designed for industrial and commercial floors.',
    body: 'CleanBot is our autonomous floor-cleaning robot prototype for large indoor facilities. Its development combines floor mapping, obstacle-aware movement, and mechanical cleaning systems. Planned improvements include structured coverage planning, automatic docking, and longer-duration operation.',
    badge: { label: 'Active R&D · Prototype stage', tone: 'warning' },
    note: 'CleanBot is in active prototype validation on real floors. We are not shipping units yet, and we will not take pre-orders until field trials clear.',
    chips: ['ROS 2', 'LiDAR SLAM', 'Sensor Fusion', 'AI Vision', 'Autonomous Navigation'],
    image: {
      kind: 'static',
      src: '/media/products/autonomous-floor-cleaning-robot/products-autonomous-floor-cleaning-robot-hero-01-4x5.svg',
      alt: 'ARIOT CleanBot — industrial design concept render',
    },
    ctas: [
      { label: 'Request a quote', href: '/quote' },
      { label: 'Read the build log', href: '/blog' },
    ],
  },
  technicalSpecs: [],
  milestones: [
    {
      label: 'Now',
      title: 'Prototype validation',
      description:
        'A working prototype is tested on real floors — navigation, docking, cleaning quality, and fault recovery are measured and logged against a defined test matrix.',
      status: 'IN_DEVELOPMENT',
    },
    {
      label: 'Next',
      title: 'Controlled field pilots',
      description:
        'Supervised pilots with a small number of partner sites will prove reliability under operator schedules before any availability claim is made.',
      status: 'PLANNED',
    },
    {
      label: 'After',
      title: 'Service-ready release',
      description:
        'Commercial availability will follow only once pilots, service paths, documentation, and local support are in place.',
      status: 'PLANNED',
    },
  ],
  roadmap: [
    {
      label: 'Now',
      title: 'Prototype validation',
      description:
        'A working prototype is tested on real floors — navigation, docking, cleaning quality, and fault recovery are measured and logged against a defined test matrix.',
    },
    {
      label: 'Next',
      title: 'Controlled field pilots',
      description:
        'Supervised pilots with a small number of partner sites will prove reliability under operator schedules before any availability claim is made.',
    },
    {
      label: 'After',
      title: 'Service-ready release',
      description:
        'Commercial availability will follow only once pilots, service paths, documentation, and local support are in place.',
    },
  ],
  pilot: {
    eyebrow: 'Build with us',
    heading: 'Have a floor or aisle that needs automating?',
    description:
      'Tell us about the space, the duty cycle, and the outcome you need — we will scope the practical first step.',
    eligibility: [
      'Universities and large commercial or industrial indoor facilities in Bangladesh',
      'Defined cleaning schedules suitable for supervised prototype pilot evaluation',
    ],
    cta: { label: 'Request a quote', href: '/quote' },
  },
  futureDirections: [
    {
      iconKey: 'truck',
      eyebrow: 'Planned',
      title: 'Autonomous mobile robots',
      description:
        'Compact AMRs for moving bins, parts, and payloads inside factories and warehouses — planned once the core autonomy stack matures.',
      status: 'PLANNED',
      chips: ['Material handling', 'Fleet-ready'],
    },
    {
      iconKey: 'scan-search',
      eyebrow: 'Planned',
      title: 'Inspection robots',
      description:
        'Scheduled inspection rounds for facilities that run continuously — visual checks, environment logging, and report generation without a walking patrol.',
      status: 'PLANNED',
      chips: ['Field inspection', 'Condition logging'],
    },
    {
      iconKey: 'factory',
      eyebrow: 'Planned',
      title: 'Industrial automation',
      description:
        'Productive cells that combine compact robot arms, vision systems, and safety interlocks for repetitive production tasks.',
      status: 'PLANNED',
      chips: ['Robot arms', 'Vision guided', 'Safety interlocks'],
    },
  ],
};

/**
 * Returns a fresh, schema-validated clone of the canonical Robotics initial content.
 */
export function getCanonicalRoboticsInitialContent(): RoboticsContent {
  const parsed = roboticsContentSchema.parse(CANONICAL_ROBOTICS_RAW);
  return JSON.parse(JSON.stringify(parsed)) as RoboticsContent;
}
