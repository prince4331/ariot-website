/** SEO + Hero section editors (CMS04-B). Client components. */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { OptionalTextField, TextField } from './content-editor-fields';
import { CtaListEditor } from './content-editor-arrays';
import { ContentMediaField } from './content-media-field';

type ErrorsFor = (path: string) => string[] | undefined;

interface SectionProps<T> {
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  canBrowseMedia: boolean;
  errorsFor: ErrorsFor;
}

export function SeoSectionEditor({
  value,
  onChange,
  disabled = false,
  canBrowseMedia,
  errorsFor,
}: SectionProps<RoboticsContent['seo']>) {
  return (
    <div className="space-y-4">
      <TextField
        label="Title"
        required
        value={value.title}
        disabled={disabled}
        errors={errorsFor('seo.title')}
        onChange={(title) => onChange({ ...value, title })}
      />
      <TextField
        label="Description"
        required
        multiline
        value={value.description}
        disabled={disabled}
        errors={errorsFor('seo.description')}
        onChange={(description) => onChange({ ...value, description })}
      />
      <ContentMediaField
        label="Open Graph image"
        value={value.ogImage}
        onChange={(ogImage) => onChange({ ...value, ogImage })}
        disabled={disabled}
        canBrowseMedia={canBrowseMedia}
        pathPrefix="seo.ogImage"
        errorsFor={errorsFor}
      />
    </div>
  );
}

export function HeroSectionEditor({
  value,
  onChange,
  disabled = false,
  canBrowseMedia,
  errorsFor,
}: SectionProps<RoboticsContent['hero']>) {
  return (
    <div className="space-y-4">
      <TextField
        label="Eyebrow"
        required
        value={value.eyebrow}
        disabled={disabled}
        errors={errorsFor('hero.eyebrow')}
        onChange={(eyebrow) => onChange({ ...value, eyebrow })}
      />
      <TextField
        label="Heading"
        required
        value={value.heading}
        disabled={disabled}
        errors={errorsFor('hero.heading')}
        onChange={(heading) => onChange({ ...value, heading })}
      />
      <OptionalTextField
        label="Heading highlight"
        value={value.headingHighlight}
        disabled={disabled}
        errors={errorsFor('hero.headingHighlight')}
        onChange={(headingHighlight) =>
          onChange(
            headingHighlight === undefined
              ? { ...value, headingHighlight: undefined }
              : { ...value, headingHighlight },
          )
        }
      />
      <TextField
        label="Introduction"
        required
        multiline
        rows={4}
        value={value.intro}
        disabled={disabled}
        errors={errorsFor('hero.intro')}
        onChange={(intro) => onChange({ ...value, intro })}
      />
      <OptionalTextField
        label="Status line"
        value={value.statusLine}
        disabled={disabled}
        errors={errorsFor('hero.statusLine')}
        onChange={(statusLine) => onChange({ ...value, statusLine })}
      />
      <ContentMediaField
        label="Hero image"
        value={value.image}
        onChange={(image) => onChange({ ...value, image })}
        disabled={disabled}
        canBrowseMedia={canBrowseMedia}
        pathPrefix="hero.image"
        errorsFor={errorsFor}
      />
      <div>
        <span className="text-steel-200 mb-2 block text-sm font-medium">
          Call-to-action buttons <span className="text-danger">*</span>
        </span>
        <CtaListEditor
          ctas={value.ctas}
          disabled={disabled}
          pathPrefix="hero.ctas"
          errorsFor={errorsFor}
          onChange={(ctas) => onChange({ ...value, ctas })}
        />
      </div>
    </div>
  );
}
