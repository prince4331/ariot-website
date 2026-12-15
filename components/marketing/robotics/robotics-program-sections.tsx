import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CtaBand } from '@/components/marketing/cta-band';
import { FeatureCard } from '@/components/marketing/feature-card';
import { FeatureGrid } from '@/components/marketing/feature-grid';
import { SectionHeader } from '@/components/marketing/section-header';
import { Timeline } from '@/components/marketing/timeline';
import { blogCategoryIcon } from '@/components/marketing/blog-category-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import { Section } from '@/components/ui/section';
import type { RoboticsViewModel } from '@/lib/content/robotics-view-model';
import type { PublicBlogPostListItem } from '@/server/public/blog';
import { FEATURE_STATUS_BADGE, resolveContentIcon } from './robotics-icon';

export function RoboticsFlagshipSection({ flagship }: { flagship: RoboticsViewModel['flagship'] }) {
  const isRemote = flagship.image.src.startsWith('http');
  const badgeVariant = flagship.badge.tone === 'danger' ? 'warning' : flagship.badge.tone;
  return (
    <Section id="cleanbot" bg="raised" spacing="default">
      <Container>
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1fr_0.85fr] lg:items-center">
          <div className="flex flex-col gap-6">
            <SectionHeader
              eyebrow={flagship.eyebrow}
              title={flagship.heading}
              subhead={flagship.subhead}
            />
            <p className="text-steel-300 max-w-2xl text-base md:text-lg">{flagship.body}</p>
            {flagship.chips.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {flagship.chips.map((chip) => (
                  <li
                    key={chip}
                    className="border-steel-700 bg-bg-elevated text-steel-200 rounded-sm border px-2 py-0.5 font-mono text-[11px]"
                  >
                    {chip}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={badgeVariant}>{flagship.badge.label}</Badge>
            </div>
            {flagship.note && <p className="text-steel-300 max-w-2xl text-sm">{flagship.note}</p>}
            <div className="flex flex-wrap gap-3">
              {flagship.ctas.map((cta, index) => (
                <Button
                  key={`${cta.href}-${cta.label}`}
                  asChild
                  variant={index === 0 ? 'primary' : 'secondary'}
                  size="lg"
                >
                  <Link href={cta.href}>
                    {cta.label}
                    {index === 0 && <ArrowRight className="h-4 w-4" />}
                  </Link>
                </Button>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="border-steel-700 relative aspect-[4/5] w-full overflow-hidden rounded-xl border">
              <Image
                src={flagship.image.src}
                alt={flagship.image.alt}
                fill
                unoptimized={isRemote}
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 45vw"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  background: 'linear-gradient(180deg, transparent 55%, var(--bg-base) 100%)',
                }}
              />
              <div className="glass-panel absolute right-4 bottom-4 left-4 flex items-start gap-3 px-4 py-3">
                <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-cyan-400" aria-hidden />
                <div>
                  <p className="text-steel-400 font-mono text-[10px] font-medium tracking-[0.16em] uppercase">
                    {flagship.badge.label}
                  </p>
                  <p className="font-display text-steel-100 mt-0.5 text-sm font-semibold">
                    {flagship.heading}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}

export function RoboticsSpecsSection({ specs }: { specs: RoboticsViewModel['technicalSpecs'] }) {
  if (specs.length === 0) return null;
  return (
    <Section bg="base" spacing="default">
      <Container className="flex flex-col gap-10">
        <SectionHeader
          eyebrow="Specifications"
          title="Verified technical parameters"
          size="compact"
        />
        <div className="border-steel-800 divide-steel-800 divide-y rounded-xl border">
          {specs.map((spec, idx) => {
            const status = FEATURE_STATUS_BADGE[spec.status];
            return (
              <div
                key={`${spec.label}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
              >
                <div>
                  {spec.group && (
                    <span className="text-steel-500 mr-2 font-mono text-[11px] uppercase">
                      {spec.group}
                    </span>
                  )}
                  <span className="text-steel-200 text-sm font-medium">{spec.label}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-steel-100 font-mono text-sm">{spec.value}</span>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </div>
              </div>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}

export function RoboticsProgramFooterSections({
  viewModel,
  updates,
}: {
  viewModel: RoboticsViewModel;
  updates: ReadonlyArray<PublicBlogPostListItem>;
}) {
  return (
    <>
      <Section bg="base" spacing="default">
        <Container className="grid grid-cols-1 gap-10 lg:grid-cols-[0.8fr_1fr] lg:items-start">
          <div className="flex flex-col gap-6">
            <SectionHeader
              eyebrow="Roadmap"
              title="From bench prototype to field-ready machine"
              subhead="Each stage has an exit criterion. Nothing ships to customers until the previous stage is met."
              size="compact"
            />
            {viewModel.milestones.length > 0 && (
              <ul className="space-y-2">
                {viewModel.milestones.map((m, idx) => {
                  const badge = FEATURE_STATUS_BADGE[m.status];
                  return (
                    <li
                      key={`${m.label}-${m.title}-${idx}`}
                      className="flex items-center gap-2 text-xs"
                    >
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <span className="text-steel-300">
                        {m.label}: {m.title}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <Timeline items={viewModel.roadmap} />
        </Container>
      </Section>

      {viewModel.futureDirections.length > 0 && (
        <Section bg="raised" spacing="default">
          <Container className="flex flex-col gap-12">
            <SectionHeader
              eyebrow="Future directions"
              title="The robotics lines we are planning"
              subhead="These are planned directions, not commitments. They will open up as the core CleanBot platform matures."
            />
            <FeatureGrid columns={3}>
              {viewModel.futureDirections.map((line, idx) => (
                <FeatureCard
                  key={`${line.title}-${idx}`}
                  icon={resolveContentIcon(line.iconKey)}
                  eyebrow={line.eyebrow}
                  title={line.title}
                  description={line.description}
                  chips={line.chips}
                />
              ))}
            </FeatureGrid>
          </Container>
        </Section>
      )}

      {updates.length > 0 && (
        <Section bg="base" spacing="default">
          <Container className="flex flex-col gap-12">
            <SectionHeader
              eyebrow="Build log"
              title="Latest robotics updates"
              subhead="Development logs, navigation testing, and field validation notes — published as the work happens."
            />
            <FeatureGrid columns={3}>
              {updates.map((post) => {
                const Icon = blogCategoryIcon(post.categorySlug);
                return (
                  <FeatureCard
                    key={post.slug}
                    icon={Icon}
                    eyebrow={`${post.categoryName} · ${post.readingTimeMinutes} min`}
                    title={post.title}
                    description={post.excerpt ?? ''}
                    href={`/blog/${post.slug}`}
                    cta="Read update"
                  />
                );
              })}
            </FeatureGrid>
          </Container>
        </Section>
      )}

      <CtaBand
        eyebrow={viewModel.pilot.eyebrow ?? 'Build with us'}
        title={viewModel.pilot.heading}
        subtitle={viewModel.pilot.description}
        primary={viewModel.pilot.cta}
        secondary={{ label: 'Contact ARIOT', href: '/contact' }}
      />
    </>
  );
}
