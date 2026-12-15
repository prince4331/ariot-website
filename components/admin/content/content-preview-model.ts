/**
 * Pure Draft Preview model (CMS04-C): derives safe, render-ready section
 * summaries from the CURRENT editable document. Image references and CTA
 * destinations are validated before preview use; nothing is fetched and no
 * HTML is produced from user text.
 */

import {
  ctaHrefSchema,
  type ContentMedia,
  type RoboticsContent,
} from '@/lib/content/robotics-content-schema';
import { EDITOR_SECTIONS, type EditorSectionId } from './content-editor-state';
import { isApprovedStaticImageSrc } from './content-static-images';

export type PreviewImage =
  | { kind: 'static'; src: string; alt: string; available: boolean }
  | { kind: 'media-asset'; mediaId: string; alt: string; available: false };

export interface PreviewCta {
  label: string;
  href: string;
  valid: boolean;
}

export interface PreviewSection {
  id: EditorSectionId;
  label: string;
  lines: string[];
  image?: PreviewImage;
  ctas: PreviewCta[];
}

export function previewImage(media: ContentMedia): PreviewImage {
  if (media.kind === 'static') {
    return {
      kind: 'static',
      src: media.src,
      alt: media.alt,
      available: isApprovedStaticImageSrc(media.src),
    };
  }
  return { kind: 'media-asset', mediaId: media.mediaId, alt: media.alt, available: false };
}

function previewCtas(ctas: readonly { label: string; href: string }[]): PreviewCta[] {
  return ctas.map((cta) => ({
    label: cta.label,
    href: cta.href,
    valid: ctaHrefSchema.safeParse(cta.href).success,
  }));
}

/** Build the eleven preview sections from the editable document. */
export function buildPreviewSections(document: RoboticsContent): PreviewSection[] {
  const byId: Record<EditorSectionId, Omit<PreviewSection, 'id' | 'label'>> = {
    seo: {
      lines: [document.seo.title, document.seo.description],
      image: previewImage(document.seo.ogImage),
      ctas: [],
    },
    hero: {
      lines: [
        document.hero.eyebrow,
        document.hero.heading,
        ...(document.hero.headingHighlight ? [document.hero.headingHighlight] : []),
        document.hero.intro,
        ...(document.hero.statusLine ? [document.hero.statusLine] : []),
      ],
      image: previewImage(document.hero.image),
      ctas: previewCtas(document.hero.ctas),
    },
    problem: {
      lines: [
        document.problem.heading,
        document.problem.subhead,
        ...document.problem.items.map((item) => `${item.title} — ${item.description}`),
        ...(document.problem.closing ? [document.problem.closing] : []),
      ],
      ctas: [],
    },
    solution: {
      lines: [
        document.solution.heading,
        document.solution.subhead,
        ...document.solution.steps.map((step) => `${step.title} — ${step.description}`),
        ...(document.solution.note ? [document.solution.note] : []),
      ],
      ctas: [],
    },
    technologies: {
      lines: document.technologies.map(
        (tech) =>
          `${tech.name} (${tech.status})${tech.chips?.length ? ` · ${tech.chips.join(', ')}` : ''}`,
      ),
      ctas: [],
    },
    flagship: {
      lines: [
        document.flagship.heading,
        document.flagship.subhead,
        document.flagship.body,
        ...(document.flagship.note ? [document.flagship.note] : []),
      ],
      image: previewImage(document.flagship.image),
      ctas: previewCtas(document.flagship.ctas),
    },
    technicalSpecs: {
      lines: document.technicalSpecs.map(
        (spec) =>
          `${spec.group ? `${spec.group}: ` : ''}${spec.label} — ${spec.value} (${spec.status})`,
      ),
      ctas: [],
    },
    milestones: {
      lines: document.milestones.map(
        (m) => `${m.label}: ${m.title} — ${m.description} (${m.status})`,
      ),
      ctas: [],
    },
    roadmap: {
      lines: document.roadmap.map((item) => `${item.label}: ${item.title} — ${item.description}`),
      ctas: [],
    },
    pilot: {
      lines: [
        document.pilot.heading,
        document.pilot.description,
        ...document.pilot.eligibility.map((entry) => `Eligibility: ${entry}`),
      ],
      ctas: previewCtas([document.pilot.cta]),
    },
    futureDirections: {
      lines: document.futureDirections.map(
        (d) => `${d.title} — ${d.description}${d.status ? ` (${d.status})` : ''}`,
      ),
      ctas: [],
    },
  };
  return EDITOR_SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    ...byId[section.id],
  }));
}
