/**
 * Pure document-to-view-model mapper for the public Robotics page (CMS05).
 * Framework-agnostic: no React or Prisma imports.
 */

import type { ContentIconKey, FeatureStatus, RoboticsContent } from './robotics-content-schema.ts';

export interface ResolvedMediaView {
  src: string;
  alt: string;
}

export interface RoboticsViewMedia {
  ogImage: ResolvedMediaView;
  heroImage: ResolvedMediaView;
  flagshipImage: ResolvedMediaView;
}

export interface HeadingParts {
  prefix: string;
  highlight: string | null;
  suffix: string;
}

export function splitHeadingHighlight(heading: string, highlight?: string): HeadingParts {
  if (!highlight) return { prefix: heading, highlight: null, suffix: '' };
  const idx = heading.indexOf(highlight);
  if (idx === -1) return { prefix: heading, highlight: null, suffix: '' };
  return {
    prefix: heading.slice(0, idx),
    highlight,
    suffix: heading.slice(idx + highlight.length),
  };
}

export interface RoboticsViewModel {
  seo: {
    title: string;
    description: string;
    ogImage: ResolvedMediaView;
  };
  hero: {
    eyebrow: string;
    headingParts: HeadingParts;
    intro: string;
    statusLine?: string;
    image: ResolvedMediaView;
    ctas: ReadonlyArray<{ label: string; href: string }>;
  };
  problem: {
    eyebrow: string;
    heading: string;
    subhead: string;
    items: ReadonlyArray<{ number: string; title: string; description: string }>;
    closing?: string;
  };
  solution: {
    eyebrow: string;
    heading: string;
    subhead: string;
    steps: ReadonlyArray<{ number: string; title: string; description: string }>;
    note?: string;
  };
  technologies: ReadonlyArray<{
    key: string;
    name: string;
    eyebrow?: string;
    description: string;
    status: FeatureStatus;
    iconKey: ContentIconKey;
    chips: ReadonlyArray<string>;
  }>;
  flagship: {
    eyebrow: string;
    heading: string;
    subhead: string;
    body: string;
    badge: { label: string; tone: 'cyan' | 'steel' | 'success' | 'warning' | 'danger' };
    note?: string;
    chips: ReadonlyArray<string>;
    image: ResolvedMediaView;
    ctas: ReadonlyArray<{ label: string; href: string }>;
  };
  technicalSpecs: ReadonlyArray<{
    group?: string;
    label: string;
    value: string;
    status: FeatureStatus;
  }>;
  milestones: ReadonlyArray<{
    label: string;
    title: string;
    description: string;
    status: FeatureStatus;
  }>;
  roadmap: ReadonlyArray<{
    label: string;
    title: string;
    description: string;
  }>;
  pilot: {
    eyebrow?: string;
    heading: string;
    description: string;
    eligibility: ReadonlyArray<string>;
    cta: { label: string; href: string };
  };
  futureDirections: ReadonlyArray<{
    iconKey: ContentIconKey;
    eyebrow?: string;
    title: string;
    description: string;
    status?: FeatureStatus;
    chips: ReadonlyArray<string>;
  }>;
}

function padIndex(i: number): string {
  return String(i + 1).padStart(2, '0');
}

export function buildRoboticsViewModel(
  doc: RoboticsContent,
  media: RoboticsViewMedia,
): RoboticsViewModel {
  return {
    seo: {
      title: doc.seo.title,
      description: doc.seo.description,
      ogImage: media.ogImage,
    },
    hero: {
      eyebrow: doc.hero.eyebrow,
      headingParts: splitHeadingHighlight(doc.hero.heading, doc.hero.headingHighlight),
      intro: doc.hero.intro,
      statusLine: doc.hero.statusLine,
      image: media.heroImage,
      ctas: doc.hero.ctas,
    },
    problem: {
      eyebrow: doc.problem.eyebrow,
      heading: doc.problem.heading,
      subhead: doc.problem.subhead,
      items: doc.problem.items.map((item, i) => ({
        number: padIndex(i),
        title: item.title,
        description: item.description,
      })),
      closing: doc.problem.closing,
    },
    solution: {
      eyebrow: doc.solution.eyebrow,
      heading: doc.solution.heading,
      subhead: doc.solution.subhead,
      steps: doc.solution.steps.map((step, i) => ({
        number: padIndex(i),
        title: step.title,
        description: step.description,
      })),
      note: doc.solution.note,
    },
    technologies: doc.technologies.map((tech) => ({
      key: tech.key,
      name: tech.name,
      eyebrow: tech.eyebrow,
      description: tech.description,
      status: tech.status,
      iconKey: tech.iconKey,
      chips: tech.chips ?? [],
    })),
    flagship: {
      eyebrow: doc.flagship.eyebrow,
      heading: doc.flagship.heading,
      subhead: doc.flagship.subhead,
      body: doc.flagship.body,
      badge: doc.flagship.badge,
      note: doc.flagship.note,
      chips: doc.flagship.chips ?? [],
      image: media.flagshipImage,
      ctas: doc.flagship.ctas,
    },
    technicalSpecs: doc.technicalSpecs,
    milestones: doc.milestones,
    roadmap: doc.roadmap,
    pilot: doc.pilot,
    futureDirections: doc.futureDirections.map((dir) => ({
      iconKey: dir.iconKey,
      eyebrow: dir.eyebrow,
      title: dir.title,
      description: dir.description,
      status: dir.status,
      chips: dir.chips ?? [],
    })),
  };
}
