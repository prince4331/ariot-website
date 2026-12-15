import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { BreadcrumbList } from '@/components/seo/breadcrumb-list';
import { Organization } from '@/components/seo/organization';
import {
  RoboticsFlagshipSection,
  RoboticsProgramFooterSections,
  RoboticsSpecsSection,
} from '@/components/marketing/robotics/robotics-program-sections';
import {
  RoboticsHeroSection,
  RoboticsProblemSection,
  RoboticsSolutionSection,
  RoboticsTechnologiesSection,
} from '@/components/marketing/robotics/robotics-page-sections';
import { buildRoboticsViewModel } from '@/lib/content/robotics-view-model';
import { defineMetadata } from '@/lib/seo/metadata';
import { safeGetPublishedPostsByCategory } from '@/server/public/blog';
import { resolvePublicRoboticsContent } from '@/server/public/robotics-content';

export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const resolution = await resolvePublicRoboticsContent();
  if (resolution.kind === 'unavailable') {
    notFound();
  }
  if (resolution.kind === 'invalid') {
    return defineMetadata({
      title: 'Autonomous Robotics',
      description: 'This page is currently unavailable.',
      path: '/robotics',
      noindex: true,
    });
  }
  return defineMetadata({
    title: resolution.document.seo.title,
    description: resolution.document.seo.description,
    path: '/robotics',
    image: resolution.resolvedMedia.ogImage.src,
  });
}

export default async function RoboticsPage() {
  const [resolution, roboticsUpdates] = await Promise.all([
    resolvePublicRoboticsContent(),
    safeGetPublishedPostsByCategory('robotics-rd', 3),
  ]);

  if (resolution.kind === 'unavailable') {
    notFound();
  }

  if (resolution.kind === 'invalid') {
    throw new Error(`Published robotics content failed validation (${resolution.reason}).`);
  }

  const viewModel = buildRoboticsViewModel(resolution.document, resolution.resolvedMedia);

  return (
    <>
      <Organization />
      <BreadcrumbList
        items={[
          { name: 'Home', url: '/' },
          { name: 'Robotics', url: '/robotics' },
        ]}
      />
      <RoboticsHeroSection hero={viewModel.hero} />
      <RoboticsProblemSection problem={viewModel.problem} />
      <RoboticsSolutionSection solution={viewModel.solution} />
      <RoboticsTechnologiesSection technologies={viewModel.technologies} />
      <RoboticsFlagshipSection flagship={viewModel.flagship} />
      <RoboticsSpecsSection specs={viewModel.technicalSpecs} />
      <RoboticsProgramFooterSections viewModel={viewModel} updates={roboticsUpdates} />
    </>
  );
}
