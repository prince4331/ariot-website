/**
 * CMS05 regression tests (23-27): Public Robotics view model, rendering rules & safety.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getCanonicalRoboticsInitialContent } from '@/lib/content/robotics-initial-content';
import { buildRoboticsViewModel } from '@/lib/content/robotics-view-model';
import { roboticsContentSchema } from '@/lib/content/robotics-content-schema';

function defaultMedia() {
  return {
    ogImage: { src: '/media/home/ariot-cleanbot-home.webp', alt: 'OG alt' },
    heroImage: { src: '/media/home/ariot-cleanbot-home.webp', alt: 'Hero alt' },
    flagshipImage: {
      src: '/media/products/autonomous-floor-cleaning-robot/products-autonomous-floor-cleaning-robot-hero-01-4x5.svg',
      alt: 'Flagship alt',
    },
  };
}

describe('CMS05: Robotics view model & renderer contracts (23-27)', () => {
  it('23. maps all 11 sections accurately for public rendering', () => {
    const doc = getCanonicalRoboticsInitialContent();
    const vm = buildRoboticsViewModel(doc, defaultMedia());
    assert.equal(vm.seo.title, 'Autonomous Robotics');
    assert.equal(vm.hero.headingParts.prefix, 'Meet ARIOT ');
    assert.equal(vm.hero.headingParts.highlight, 'CleanBot.');
    assert.equal(vm.problem.items[0]?.number, '01');
    assert.equal(vm.solution.steps[2]?.number, '03');
    assert.equal(vm.technologies.length, 5);
    assert.equal(vm.flagship.chips.length, 5);
    assert.equal(vm.technicalSpecs.length, 0);
    assert.equal(vm.milestones.length, 3);
    assert.equal(vm.roadmap.length, 3);
    assert.equal(vm.pilot.cta.href, '/quote');
    assert.equal(vm.futureDirections.length, 3);
  });

  it('24. respects optional fields and empty-state visibility rules', () => {
    const doc = getCanonicalRoboticsInitialContent();
    delete doc.hero.headingHighlight;
    delete doc.hero.statusLine;
    delete doc.problem.closing;
    delete doc.solution.note;
    doc.technicalSpecs = [
      {
        group: 'Navigation',
        label: 'Sensor suite',
        value: '2D LiDAR + IMU',
        status: 'IMPLEMENTED',
      },
    ];
    doc.futureDirections = [];

    const vm = buildRoboticsViewModel(doc, defaultMedia());
    assert.equal(vm.hero.headingParts.highlight, null);
    assert.equal(vm.hero.statusLine, undefined);
    assert.equal(vm.problem.closing, undefined);
    assert.equal(vm.solution.note, undefined);
    assert.equal(vm.technicalSpecs.length, 1);
    assert.equal(vm.futureDirections.length, 0);
  });

  it('25. maps resolved uploaded and static media plus internal CTA references', () => {
    const doc = getCanonicalRoboticsInitialContent();
    const vm = buildRoboticsViewModel(doc, {
      ogImage: { src: 'https://cdn.ariottech.com/uploads/og.webp', alt: 'Uploaded OG' },
      heroImage: { src: '/media/uploads/hero.png', alt: 'Uploaded Hero' },
      flagshipImage: { src: '/media/home/ariot-cleanbot-home.webp', alt: 'Static Flagship' },
    });
    assert.equal(vm.seo.ogImage.src, 'https://cdn.ariottech.com/uploads/og.webp');
    assert.equal(vm.hero.image.src, '/media/uploads/hero.png');
    assert.equal(vm.hero.ctas[0]?.href, '#cleanbot');
    assert.equal(vm.hero.ctas[1]?.href, '/research');
  });

  it('26. public Robotics page preserves SEO metadata, Organization/BreadcrumbList, and unavailable/invalid guards', () => {
    const pageSrc = readFileSync(
      resolve(process.cwd(), 'app/(marketing)/robotics/page.tsx'),
      'utf8',
    );
    assert.ok(pageSrc.includes('resolvePublicRoboticsContent'));
    assert.ok(pageSrc.includes('generateMetadata'));
    assert.ok(pageSrc.includes('<Organization />'));
    assert.ok(pageSrc.includes('<BreadcrumbList'));
    assert.ok(pageSrc.includes('notFound()'));
    assert.ok(pageSrc.includes("resolution.kind === 'invalid'"));
  });

  it('27. public renderer executes no arbitrary HTML/scripts and schema rejects unsafe content', () => {
    for (const rel of [
      'app/(marketing)/robotics/page.tsx',
      'components/marketing/robotics/robotics-page-sections.tsx',
      'components/marketing/robotics/robotics-program-sections.tsx',
    ]) {
      const src = readFileSync(resolve(process.cwd(), rel), 'utf8');
      assert.equal(src.includes('dangerouslySetInnerHTML'), false, rel);
      assert.equal(src.includes('eval('), false, rel);
    }

    const badDoc = getCanonicalRoboticsInitialContent();
    badDoc.hero.intro = '<script>alert(1)</script> Autonomous cleaning robot for campuses.';
    assert.equal(roboticsContentSchema.safeParse(badDoc).success, false);
  });
});
