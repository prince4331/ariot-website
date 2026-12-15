import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { FeatureCard } from '@/components/marketing/feature-card';
import { FeatureGrid } from '@/components/marketing/feature-grid';
import { HeroShell } from '@/components/marketing/hero-shell';
import { SectionHeader } from '@/components/marketing/section-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import { Section } from '@/components/ui/section';
import type { RoboticsViewModel } from '@/lib/content/robotics-view-model';
import { resolveContentIcon } from './robotics-icon';

export function RoboticsHeroSection({ hero }: { hero: RoboticsViewModel['hero'] }) {
  const isRemote = hero.image.src.startsWith('http');
  return (
    <HeroShell>
      <Section bg="base" spacing="default">
        <Container className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_0.7fr] lg:items-center">
          <div className="flex flex-col gap-8">
            <Badge variant="cyan">{hero.eyebrow}</Badge>
            <h1 className="text-steel-100 font-display max-w-4xl text-4xl leading-[1.04] font-semibold tracking-tight text-balance sm:text-5xl md:text-6xl lg:text-7xl">
              {hero.headingParts.prefix}
              {hero.headingParts.highlight && (
                <span className="text-cyan-400">{hero.headingParts.highlight}</span>
              )}
              {hero.headingParts.suffix}
            </h1>
            <p className="text-steel-200 max-w-2xl text-base sm:text-lg md:text-xl">{hero.intro}</p>
            <div className="flex flex-wrap items-center gap-3">
              {hero.ctas.map((cta, index) => (
                <Button
                  key={`${cta.href}-${cta.label}`}
                  asChild
                  size="xl"
                  variant={index === 0 ? 'primary' : 'secondary'}
                >
                  <Link href={cta.href}>
                    {cta.label}
                    {index === 0 && <ArrowRight className="h-4 w-4" />}
                  </Link>
                </Button>
              ))}
            </div>
            <div
              aria-hidden
              className="text-steel-500 flex items-center gap-3 font-mono text-[11px] tracking-[0.18em] uppercase"
            >
              <span className="bg-steel-700 h-px w-12" />
              Scroll
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="border-steel-700 relative aspect-[4/3] w-full overflow-hidden rounded-2xl border">
              <Image
                src={hero.image.src}
                alt={hero.image.alt}
                fill
                unoptimized={isRemote}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 45vw, 40vw"
                className="object-cover"
              />
            </div>
            {hero.statusLine && (
              <p className="text-steel-400 font-mono text-[11px] tracking-[0.16em] uppercase">
                {hero.statusLine}
              </p>
            )}
          </div>
        </Container>
      </Section>
    </HeroShell>
  );
}

export function RoboticsProblemSection({ problem }: { problem: RoboticsViewModel['problem'] }) {
  return (
    <Section bg="raised" spacing="default">
      <Container className="flex flex-col gap-12">
        <SectionHeader
          eyebrow={problem.eyebrow}
          title={problem.heading}
          subhead={problem.subhead}
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          {problem.items.map((item) => (
            <div
              key={`${item.number}-${item.title}`}
              className="border-steel-700 bg-bg-elevated flex flex-col gap-3 rounded-xl border p-6"
            >
              <span className="font-mono text-xs tracking-[0.18em] text-cyan-400">
                {item.number}
              </span>
              <h3 className="text-steel-100 font-display text-lg font-semibold tracking-tight">
                {item.title}
              </h3>
              <p className="text-steel-400 text-sm leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
        {problem.closing && (
          <p className="text-steel-400 max-w-2xl text-sm sm:text-base">{problem.closing}</p>
        )}
      </Container>
    </Section>
  );
}

export function RoboticsSolutionSection({ solution }: { solution: RoboticsViewModel['solution'] }) {
  return (
    <Section bg="base" spacing="default">
      <Container className="flex flex-col gap-12">
        <SectionHeader
          eyebrow={solution.eyebrow}
          title={solution.heading}
          subhead={solution.subhead}
        />
        <ol className="border-steel-700 divide-steel-700 divide-y border-t md:grid md:grid-cols-3 md:divide-x md:divide-y-0">
          {solution.steps.map((step) => (
            <li
              key={`${step.number}-${step.title}`}
              className="flex flex-col gap-3 py-6 md:px-8 md:py-0 md:first:pl-0 md:last:pr-0"
            >
              <span className="font-mono text-xs tracking-[0.18em] text-cyan-400">
                {step.number}
              </span>
              <h3 className="font-display text-steel-100 text-lg font-semibold tracking-tight">
                {step.title}
              </h3>
              <p className="text-steel-400 text-sm leading-relaxed">{step.description}</p>
            </li>
          ))}
        </ol>
        {solution.note && <p className="text-steel-500 max-w-2xl text-sm">{solution.note}</p>}
      </Container>
    </Section>
  );
}

export function RoboticsTechnologiesSection({
  technologies,
}: {
  technologies: RoboticsViewModel['technologies'];
}) {
  return (
    <Section bg="base" spacing="default" className="pt-4 md:pt-4 lg:pt-6">
      <Container className="flex flex-col gap-12">
        <SectionHeader
          eyebrow="Technology"
          title="The autonomy stack we build on"
          subhead="Autonomy is a stack, not a feature. These are the layers our robots are engineered on — from sensing to planning to machine-level intelligence."
        />
        <FeatureGrid columns={3}>
          {technologies.map((tech) => (
            <FeatureCard
              key={tech.key}
              icon={resolveContentIcon(tech.iconKey)}
              eyebrow={tech.eyebrow}
              title={tech.name}
              description={tech.description}
              chips={tech.chips}
            />
          ))}
        </FeatureGrid>
      </Container>
    </Section>
  );
}
