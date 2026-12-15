/** Flagship Product section editor (CMS04-B). Client component. */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { ChipArrayEditor, CtaListEditor } from './content-editor-arrays';
import { OptionalTextField, SelectField, TextField } from './content-editor-fields';
import { ContentMediaField } from './content-media-field';
import { withoutKey } from './content-editor-state';

type ErrorsFor = (path: string) => string[] | undefined;
const BADGE_TONES = ['cyan', 'steel', 'success', 'warning', 'danger'] as const;

export function FlagshipSectionEditor({
  value,
  onChange,
  disabled = false,
  canBrowseMedia,
  errorsFor,
}: {
  value: RoboticsContent['flagship'];
  onChange: (next: RoboticsContent['flagship']) => void;
  disabled?: boolean;
  canBrowseMedia: boolean;
  errorsFor: ErrorsFor;
}) {
  return (
    <div className="space-y-4">
      <TextField
        label="Eyebrow"
        required
        value={value.eyebrow}
        disabled={disabled}
        errors={errorsFor('flagship.eyebrow')}
        onChange={(eyebrow) => onChange({ ...value, eyebrow })}
      />
      <TextField
        label="Heading"
        required
        value={value.heading}
        disabled={disabled}
        errors={errorsFor('flagship.heading')}
        onChange={(heading) => onChange({ ...value, heading })}
      />
      <TextField
        label="Subhead"
        required
        multiline
        value={value.subhead}
        disabled={disabled}
        errors={errorsFor('flagship.subhead')}
        onChange={(subhead) => onChange({ ...value, subhead })}
      />
      <TextField
        label="Body"
        required
        multiline
        rows={4}
        value={value.body}
        disabled={disabled}
        errors={errorsFor('flagship.body')}
        onChange={(body) => onChange({ ...value, body })}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          label="Badge label"
          required
          value={value.badge.label}
          disabled={disabled}
          errors={errorsFor('flagship.badge.label')}
          onChange={(label) => onChange({ ...value, badge: { ...value.badge, label } })}
        />
        <SelectField
          label="Badge tone"
          value={value.badge.tone}
          disabled={disabled}
          options={BADGE_TONES.map((tone) => ({ value: tone, label: tone }))}
          errors={errorsFor('flagship.badge.tone')}
          onChange={(tone) =>
            onChange({
              ...value,
              badge: { ...value.badge, tone: tone as (typeof BADGE_TONES)[number] },
            })
          }
        />
      </div>

      <OptionalTextField
        label="Note"
        value={value.note}
        disabled={disabled}
        errors={errorsFor('flagship.note')}
        onChange={(note) =>
          onChange(note === undefined ? withoutKey(value, 'note') : { ...value, note })
        }
      />

      <div>
        <span className="text-steel-300 mb-1.5 block text-sm">Chips (optional)</span>
        <label className="text-steel-300 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.chips !== undefined}
            disabled={disabled}
            onChange={(e) =>
              onChange(e.target.checked ? { ...value, chips: [] } : withoutKey(value, 'chips'))
            }
            className="border-steel-700 h-4 w-4 accent-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          />
          Include chips
        </label>
        {value.chips !== undefined && (
          <div className="mt-2">
            <ChipArrayEditor
              chips={value.chips}
              disabled={disabled}
              errors={errorsFor('flagship.chips')}
              onChange={(chips) => onChange({ ...value, chips })}
            />
          </div>
        )}
      </div>

      <ContentMediaField
        label="Flagship image"
        value={value.image}
        onChange={(image) => onChange({ ...value, image })}
        disabled={disabled}
        canBrowseMedia={canBrowseMedia}
        pathPrefix="flagship.image"
        errorsFor={errorsFor}
      />

      <div>
        <span className="text-steel-200 mb-2 block text-sm font-medium">
          Call-to-action buttons <span className="text-danger">*</span>
        </span>
        <CtaListEditor
          ctas={value.ctas}
          disabled={disabled}
          pathPrefix="flagship.ctas"
          errorsFor={errorsFor}
          onChange={(ctas) => onChange({ ...value, ctas })}
        />
      </div>
    </div>
  );
}
