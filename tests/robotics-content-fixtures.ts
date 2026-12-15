/**
 * Shared fixtures for the robotics content validation tests only.
 * Structural fixture — contains no product specs or performance claims.
 */

import { strict as assert } from 'node:assert';
import {
  ROBOTICS_CONTENT_SCHEMA_VERSION,
  roboticsContentSchema,
  type RoboticsContent,
} from '../lib/content/robotics-content-schema.ts';

export const HERO_SRC = '/media/home/ariot-cleanbot-home.webp';
export const ALT = 'ARIOT CleanBot industrial design concept render';

export function validDocument(): RoboticsContent {
  return {
    schemaVersion: ROBOTICS_CONTENT_SCHEMA_VERSION,
    seo: {
      title: 'ARIOT CleanBot — Autonomous Floor Cleaning',
      description: 'CleanBot autonomous floor-cleaning robot prototype.',
      ogImage: { kind: 'static', src: HERO_SRC, alt: ALT },
    },
    hero: {
      eyebrow: 'ARIOT CLEANBOT',
      heading: 'Meet ARIOT CleanBot.',
      headingHighlight: 'CleanBot.',
      intro: 'An autonomous floor-cleaning robot for large facilities.',
      image: { kind: 'static', src: HERO_SRC, alt: ALT },
      ctas: [
        { label: 'Meet CleanBot', href: '#cleanbot' },
        { label: 'Explore R&D', href: '/research' },
      ],
    },
    problem: {
      eyebrow: 'THE CLEANING CHALLENGE',
      heading: 'Large spaces. Repeated cleaning.',
      subhead: 'Keeping large floors clean requires repeated coordinated work.',
      items: [
        { title: 'Repetitive work', description: 'Repeated cleaning across large floors.' },
        {
          title: 'Difficult supervision',
          description: 'Teams spread across corridors and floors.',
        },
      ],
    },
    solution: {
      eyebrow: 'THE CLEANBOT APPROACH',
      heading: 'A smarter way to manage floor cleaning.',
      subhead: 'Autonomous movement, planned routes, and coverage visibility.',
      steps: [
        { title: 'Plan the cleaning', description: 'Mapped areas organize repetitive tasks.' },
        { title: 'Navigate', description: 'Onboard sensing follows routes around obstacles.' },
      ],
      note: 'CleanBot is in prototype development across staged validation.',
    },
    technologies: [
      {
        key: 'ros-2',
        name: 'ROS 2',
        description: 'The software stack runs on ROS 2 so drivers stay modular.',
        status: 'IMPLEMENTED',
        iconKey: 'layers',
        chips: ['Modular nodes'],
      },
      {
        key: 'ai-vision',
        name: 'AI Vision',
        description: 'Vision models distinguish obstacles from false readings.',
        status: 'IN_DEVELOPMENT',
        iconKey: 'eye',
      },
    ],
    flagship: {
      eyebrow: 'Flagship program',
      heading: 'ARIOT CleanBot — the robot we are building first',
      subhead: 'A self-mapping floor-cleaning robot for industrial floors.',
      body: 'CleanBot is our autonomous floor-cleaning prototype for indoor facilities.',
      badge: { label: 'Active R&D · Prototype stage', tone: 'warning' },
      note: 'We are not shipping units yet and will not take pre-orders.',
      chips: ['ROS 2'],
      image: {
        kind: 'media-asset',
        mediaId: 'media_cleanbot_hero_01',
        alt: ALT,
      },
      ctas: [
        { label: 'Request a quote', href: '/quote' },
        { label: 'Read the build log', href: '/blog' },
      ],
    },
    technicalSpecs: [
      {
        label: '[BRACKETED_PLACEHOLDER]',
        value: '[BRACKETED_PLACEHOLDER]',
        status: 'NOT_VERIFIED',
      },
    ],
    milestones: [
      {
        label: 'Now',
        title: 'Prototype validation',
        description: 'Navigation behaviour is measured against a test matrix.',
        status: 'IN_DEVELOPMENT',
      },
    ],
    roadmap: [
      {
        label: 'Now',
        title: 'Prototype validation',
        description: 'A working prototype is tested on real floors against a matrix.',
      },
    ],
    pilot: {
      heading: 'Pilot CleanBot in a real facility',
      description: 'We work with partner sites to validate reliability under schedules.',
      eligibility: ['Large indoor floor area', 'Operations team available'],
      cta: { label: 'Discuss a pilot', href: '/contact' },
    },
    futureDirections: [
      {
        iconKey: 'truck',
        eyebrow: 'Planned',
        title: 'Autonomous mobile robots',
        description: 'Compact AMRs for moving bins and parts inside factories.',
        status: 'PLANNED',
        chips: ['Material handling'],
      },
    ],
  };
}

export type ParseResult = ReturnType<typeof roboticsContentSchema.safeParse>;

export function assertInvalid(result: ParseResult, path: string): void {
  assert.equal(result.success, false);
  const paths = result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
  assert.ok(
    paths.some((issue) => issue === path || issue.startsWith(`${path}.`)),
    `Expected an issue at "${path}", got: ${paths.join(', ') || '(none)'}`,
  );
}

export function parseWith(patch: Partial<RoboticsContent>): ParseResult {
  return roboticsContentSchema.safeParse({ ...validDocument(), ...patch });
}
