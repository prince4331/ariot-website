/** Technologies section editor (CMS04-B). Client component. */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { RepeatingItems, ChipArrayEditor } from './content-editor-arrays';
import {
  FeatureStatusField,
  IconKeyField,
  OptionalTextField,
  TextField,
} from './content-editor-fields';
import { createEmptyTechnology, withoutKey } from './content-editor-state';

type ErrorsFor = (path: string) => string[] | undefined;
type Technology = RoboticsContent['technologies'][number];

export function TechnologiesSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: {
  value: RoboticsContent['technologies'];
  onChange: (next: RoboticsContent['technologies']) => void;
  disabled?: boolean;
  errorsFor: ErrorsFor;
}) {
  return (
    <div>
      <span className="text-steel-200 mb-2 block text-sm font-medium">
        Technologies <span className="text-danger">*</span>
      </span>
      <p className="text-steel-500 mb-3 text-xs">
        Keys must be unique across technologies (lowercase letters, digits, and single hyphens).
      </p>
      <RepeatingItems<Technology>
        items={value}
        min={1}
        max={12}
        onChange={onChange}
        createItem={createEmptyTechnology}
        itemLabel="Technology"
        addLabel="Add technology"
        disabled={disabled}
        renderItem={(tech, index, update) => (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                label="Key"
                required
                value={tech.key}
                disabled={disabled}
                help="Stable unique identity, e.g. ros-2."
                errors={errorsFor(`technologies.${index}.key`)}
                onChange={(key) => update({ ...tech, key })}
              />
              <TextField
                label="Name"
                required
                value={tech.name}
                disabled={disabled}
                errors={errorsFor(`technologies.${index}.name`)}
                onChange={(name) => update({ ...tech, name })}
              />
            </div>
            <TextField
              label="Description"
              required
              multiline
              value={tech.description}
              disabled={disabled}
              errors={errorsFor(`technologies.${index}.description`)}
              onChange={(description) => update({ ...tech, description })}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FeatureStatusField
                value={tech.status}
                disabled={disabled}
                errors={errorsFor(`technologies.${index}.status`)}
                onChange={(status) => update({ ...tech, status })}
              />
              <IconKeyField
                value={tech.iconKey}
                disabled={disabled}
                errors={errorsFor(`technologies.${index}.iconKey`)}
                onChange={(iconKey) => update({ ...tech, iconKey })}
              />
            </div>
            <OptionalTextField
              label="Eyebrow"
              value={tech.eyebrow}
              disabled={disabled}
              errors={errorsFor(`technologies.${index}.eyebrow`)}
              onChange={(eyebrow) =>
                update(eyebrow === undefined ? withoutKey(tech, 'eyebrow') : { ...tech, eyebrow })
              }
            />
            <div>
              <span className="text-steel-300 mb-1.5 block text-sm">Chips (optional)</span>
              <label className="text-steel-300 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={tech.chips !== undefined}
                  disabled={disabled}
                  onChange={(e) =>
                    update(e.target.checked ? { ...tech, chips: [] } : withoutKey(tech, 'chips'))
                  }
                  className="border-steel-700 h-4 w-4 accent-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
                />
                Include chips
              </label>
              {tech.chips !== undefined && (
                <div className="mt-2">
                  <ChipArrayEditor
                    chips={tech.chips}
                    disabled={disabled}
                    errors={errorsFor(`technologies.${index}.chips`)}
                    onChange={(chips) => update({ ...tech, chips })}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      />
    </div>
  );
}
