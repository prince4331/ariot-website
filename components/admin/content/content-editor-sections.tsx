/** Active-section renderer for the structured editor (CMS04-C split). */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import type { EditorSectionId } from './content-editor-state';
import { SeoSectionEditor, HeroSectionEditor } from './content-section-seo-hero';
import { ProblemSectionEditor, SolutionSectionEditor } from './content-section-problem-solution';
import { TechnologiesSectionEditor } from './content-section-technologies';
import { FlagshipSectionEditor } from './content-section-flagship';
import {
  MilestonesSectionEditor,
  RoadmapSectionEditor,
  SpecsSectionEditor,
} from './content-section-specs-milestones-roadmap';
import { FutureDirectionsSectionEditor, PilotSectionEditor } from './content-section-pilot-future';

type ErrorsFor = (path: string) => string[] | undefined;

interface EditorSectionBodyProps {
  section: EditorSectionId;
  document: RoboticsContent;
  onChangeSection: <K extends EditorSectionId>(section: K, value: RoboticsContent[K]) => void;
  disabled: boolean;
  canBrowseMedia: boolean;
  errorsFor: ErrorsFor;
}

export function EditorSectionBody({
  section,
  document,
  onChangeSection,
  disabled,
  canBrowseMedia,
  errorsFor,
}: EditorSectionBodyProps) {
  const shared = { disabled, errorsFor };
  switch (section) {
    case 'seo':
      return (
        <SeoSectionEditor
          value={document.seo}
          canBrowseMedia={canBrowseMedia}
          onChange={(v) => onChangeSection('seo', v)}
          {...shared}
        />
      );
    case 'hero':
      return (
        <HeroSectionEditor
          value={document.hero}
          canBrowseMedia={canBrowseMedia}
          onChange={(v) => onChangeSection('hero', v)}
          {...shared}
        />
      );
    case 'problem':
      return (
        <ProblemSectionEditor
          value={document.problem}
          onChange={(v) => onChangeSection('problem', v)}
          {...shared}
        />
      );
    case 'solution':
      return (
        <SolutionSectionEditor
          value={document.solution}
          onChange={(v) => onChangeSection('solution', v)}
          {...shared}
        />
      );
    case 'technologies':
      return (
        <TechnologiesSectionEditor
          value={document.technologies}
          onChange={(v) => onChangeSection('technologies', v)}
          {...shared}
        />
      );
    case 'flagship':
      return (
        <FlagshipSectionEditor
          value={document.flagship}
          canBrowseMedia={canBrowseMedia}
          onChange={(v) => onChangeSection('flagship', v)}
          {...shared}
        />
      );
    case 'technicalSpecs':
      return (
        <SpecsSectionEditor
          value={document.technicalSpecs}
          onChange={(v) => onChangeSection('technicalSpecs', v)}
          {...shared}
        />
      );
    case 'milestones':
      return (
        <MilestonesSectionEditor
          value={document.milestones}
          onChange={(v) => onChangeSection('milestones', v)}
          {...shared}
        />
      );
    case 'roadmap':
      return (
        <RoadmapSectionEditor
          value={document.roadmap}
          onChange={(v) => onChangeSection('roadmap', v)}
          {...shared}
        />
      );
    case 'pilot':
      return (
        <PilotSectionEditor
          value={document.pilot}
          onChange={(v) => onChangeSection('pilot', v)}
          {...shared}
        />
      );
    case 'futureDirections':
      return (
        <FutureDirectionsSectionEditor
          value={document.futureDirections}
          onChange={(v) => onChangeSection('futureDirections', v)}
          {...shared}
        />
      );
  }
}
