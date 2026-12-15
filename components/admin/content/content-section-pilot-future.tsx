/** Pilot Program + Future Directions editors (CMS04-B). Client components. */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { ChipArrayEditor, RepeatingItems } from './content-editor-arrays';
import {
  IconKeyField,
  OptionalStatusField,
  OptionalTextField,
  TextField,
} from './content-editor-fields';
import {
  createEmptyEligibility,
  createEmptyFutureDirection,
  withoutKey,
} from './content-editor-state';

type ErrorsFor = (path: string) => string[] | undefined;

export function PilotSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: {
  value: RoboticsContent['pilot'];
  onChange: (next: RoboticsContent['pilot']) => void;
  disabled?: boolean;
  errorsFor: ErrorsFor;
}) {
  return (
    <div className="space-y-4">
      <OptionalTextField
        label="Eyebrow"
        value={value.eyebrow}
        disabled={disabled}
        errors={errorsFor('pilot.eyebrow')}
        onChange={(eyebrow) =>
          onChange(eyebrow === undefined ? withoutKey(value, 'eyebrow') : { ...value, eyebrow })
        }
      />
      <TextField
        label="Heading"
        required
        value={value.heading}
        disabled={disabled}
        errors={errorsFor('pilot.heading')}
        onChange={(heading) => onChange({ ...value, heading })}
      />
      <TextField
        label="Description"
        required
        multiline
        rows={3}
        value={value.description}
        disabled={disabled}
        errors={errorsFor('pilot.description')}
        onChange={(description) => onChange({ ...value, description })}
      />
      <div>
        <span className="text-steel-200 mb-2 block text-sm font-medium">
          Eligibility entries <span className="text-danger">*</span>
        </span>
        <RepeatingItems<string>
          items={value.eligibility}
          min={1}
          max={8}
          onChange={(eligibility) => onChange({ ...value, eligibility })}
          createItem={createEmptyEligibility}
          itemLabel="Eligibility entry"
          addLabel="Add eligibility entry"
          disabled={disabled}
          renderItem={(entry, index, update) => (
            <TextField
              label="Eligibility"
              required
              value={entry}
              disabled={disabled}
              errors={errorsFor(`pilot.eligibility.${index}`)}
              onChange={update}
            />
          )}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          label="CTA label"
          required
          value={value.cta.label}
          disabled={disabled}
          errors={errorsFor('pilot.cta.label')}
          onChange={(label) => onChange({ ...value, cta: { ...value.cta, label } })}
        />
        <TextField
          label="CTA link (internal)"
          required
          value={value.cta.href}
          disabled={disabled}
          help="Internal path such as /quote."
          errors={errorsFor('pilot.cta.href')}
          onChange={(href) => onChange({ ...value, cta: { ...value.cta, href } })}
        />
      </div>
    </div>
  );
}

export function FutureDirectionsSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: {
  value: RoboticsContent['futureDirections'];
  onChange: (next: RoboticsContent['futureDirections']) => void;
  disabled?: boolean;
  errorsFor: ErrorsFor;
}) {
  return (
    <RepeatingItems
      items={value}
      min={0}
      max={12}
      onChange={onChange}
      createItem={createEmptyFutureDirection}
      itemLabel="Direction"
      addLabel="Add direction"
      disabled={disabled}
      renderItem={(direction, index, update) => (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <IconKeyField
              value={direction.iconKey}
              disabled={disabled}
              errors={errorsFor(`futureDirections.${index}.iconKey`)}
              onChange={(iconKey) => update({ ...direction, iconKey })}
            />
            <OptionalStatusField
              value={direction.status}
              disabled={disabled}
              errors={errorsFor(`futureDirections.${index}.status`)}
              onChange={(status) =>
                update(
                  status === undefined ? withoutKey(direction, 'status') : { ...direction, status },
                )
              }
            />
          </div>
          <OptionalTextField
            label="Eyebrow"
            value={direction.eyebrow}
            disabled={disabled}
            errors={errorsFor(`futureDirections.${index}.eyebrow`)}
            onChange={(eyebrow) =>
              update(
                eyebrow === undefined
                  ? withoutKey(direction, 'eyebrow')
                  : { ...direction, eyebrow },
              )
            }
          />
          <TextField
            label="Title"
            required
            value={direction.title}
            disabled={disabled}
            errors={errorsFor(`futureDirections.${index}.title`)}
            onChange={(title) => update({ ...direction, title })}
          />
          <TextField
            label="Description"
            required
            multiline
            value={direction.description}
            disabled={disabled}
            errors={errorsFor(`futureDirections.${index}.description`)}
            onChange={(description) => update({ ...direction, description })}
          />
          <div>
            <span className="text-steel-300 mb-1.5 block text-sm">Chips (optional)</span>
            <label className="text-steel-300 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={direction.chips !== undefined}
                disabled={disabled}
                onChange={(e) =>
                  update(
                    e.target.checked ? { ...direction, chips: [] } : withoutKey(direction, 'chips'),
                  )
                }
                className="border-steel-700 h-4 w-4 accent-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
              />
              Include chips
            </label>
            {direction.chips !== undefined && (
              <div className="mt-2">
                <ChipArrayEditor
                  chips={direction.chips}
                  disabled={disabled}
                  errors={errorsFor(`futureDirections.${index}.chips`)}
                  onChange={(chips) => update({ ...direction, chips })}
                />
              </div>
            )}
          </div>
        </div>
      )}
    />
  );
}
