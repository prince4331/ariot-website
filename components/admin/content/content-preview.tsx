/**
 * Draft Preview (CMS04-C): compact React-rendered review of the CURRENT
 * editable document across all eleven sections. Text renders as React
 * text (never HTML injection); images/CTAs were validated by the preview
 * model. This is an internal review surface, not the public renderer.
 */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { buildPreviewSections, type PreviewImage } from './content-preview-model';

function PreviewImageView({ image }: { image: PreviewImage }) {
  if (image.kind === 'static') {
    return (
      <figure className="mt-2">
        {image.available ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image.src}
            alt={image.alt}
            className="border-steel-700 h-32 w-auto rounded-md border object-contain"
          />
        ) : (
          <figcaption className="text-warning border-warning/30 bg-warning/10 rounded-md border px-3 py-2 text-xs">
            Image unavailable: “{image.src}” is not in the approved bundled list.
          </figcaption>
        )}
        <figcaption className="text-steel-500 mt-1 text-xs">{image.alt}</figcaption>
      </figure>
    );
  }
  return (
    <p className="text-steel-400 border-steel-700 bg-bg-base mt-2 rounded-md border px-3 py-2 text-xs">
      Uploaded image <code className="font-mono">{image.mediaId || '(none selected)'}</code> —
      preview unavailable in the editor; the server verifies it at publish. Alt: {image.alt}
    </p>
  );
}

export function ContentDraftPreview({ document }: { document: RoboticsContent }) {
  const sections = buildPreviewSections(document);
  return (
    <section
      aria-label="Draft preview"
      className="bg-bg-raised space-y-4 rounded-lg border border-cyan-400/30 p-5"
    >
      <div>
        <h3 className="font-display text-steel-50 text-lg font-semibold">Draft Preview</h3>
        <p className="text-steel-400 mt-1 text-sm">
          Current editable document, including unsaved changes. This internal review is not the
          public page layout.
        </p>
      </div>
      {sections.map((section) => (
        <article
          key={section.id}
          aria-label={section.label}
          className="border-steel-800 border-t pt-3"
        >
          <h4 className="text-steel-100 text-sm font-semibold">{section.label}</h4>
          {section.image && <PreviewImageView image={section.image} />}
          <ul className="mt-1 space-y-1">
            {section.lines.map((line, i) => (
              <li key={i} className="text-steel-300 text-sm">
                {line}
              </li>
            ))}
          </ul>
          {section.lines.length === 0 && <p className="text-steel-500 text-sm">No entries.</p>}
          {section.ctas.length > 0 && (
            <ul className="mt-2 space-y-1">
              {section.ctas.map((cta, i) =>
                cta.valid ? (
                  <li key={i} className="text-sm text-cyan-300">
                    {cta.label}{' '}
                    <span className="text-steel-500 font-mono text-xs">→ {cta.href}</span>
                  </li>
                ) : (
                  <li key={i} className="text-warning text-sm">
                    {cta.label}: invalid link “{cta.href}” (not previewed)
                  </li>
                ),
              )}
            </ul>
          )}
        </article>
      ))}
    </section>
  );
}
