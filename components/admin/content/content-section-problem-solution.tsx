/** Problem + Solution section editors (CMS04-B). Client components. */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { RepeatingItems } from './content-editor-arrays';
import { OptionalTextField, TextField } from './content-editor-fields';
import { createEmptyProblemItem, createEmptyStep } from './content-editor-state';

type ErrorsFor = (path: string) => string[] | undefined;

interface SectionProps<T> {
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  errorsFor: ErrorsFor;
}

function ItemFields({
  item,
  onChange,
  disabled,
  index,
  errorsFor,
  prefix,
}: {
  item: { title: string; description: string };
  onChange: (next: { title: string; description: string }) => void;
  disabled: boolean;
  index: number;
  errorsFor: ErrorsFor;
  prefix: string;
}) {
  return (
    <div className="grid grid-cols-1 gap-3">
      <TextField
        label="Title"
        required
        value={item.title}
        disabled={disabled}
        errors={errorsFor(`${prefix}.${index}.title`)}
        onChange={(title) => onChange({ ...item, title })}
      />
      <TextField
        label="Description"
        required
        multiline
        value={item.description}
        disabled={disabled}
        errors={errorsFor(`${prefix}.${index}.description`)}
        onChange={(description) => onChange({ ...item, description })}
      />
    </div>
  );
}

export function ProblemSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: SectionProps<RoboticsContent['problem']>) {
  return (
    <div className="space-y-4">
      <TextField
        label="Eyebrow"
        required
        value={value.eyebrow}
        disabled={disabled}
        errors={errorsFor('problem.eyebrow')}
        onChange={(eyebrow) => onChange({ ...value, eyebrow })}
      />
      <TextField
        label="Heading"
        required
        value={value.heading}
        disabled={disabled}
        errors={errorsFor('problem.heading')}
        onChange={(heading) => onChange({ ...value, heading })}
      />
      <TextField
        label="Subhead"
        required
        multiline
        value={value.subhead}
        disabled={disabled}
        errors={errorsFor('problem.subhead')}
        onChange={(subhead) => onChange({ ...value, subhead })}
      />
      <div>
        <span className="text-steel-200 mb-2 block text-sm font-medium">
          Problem items <span className="text-danger">*</span>
        </span>
        <RepeatingItems
          items={value.items}
          min={1}
          max={6}
          onChange={(items) => onChange({ ...value, items })}
          createItem={createEmptyProblemItem}
          itemLabel="Item"
          addLabel="Add item"
          disabled={disabled}
          renderItem={(item, index, update) => (
            <ItemFields
              item={item}
              onChange={update}
              disabled={disabled}
              index={index}
              errorsFor={errorsFor}
              prefix="problem.items"
            />
          )}
        />
      </div>
      <OptionalTextField
        label="Closing text"
        value={value.closing}
        disabled={disabled}
        errors={errorsFor('problem.closing')}
        onChange={(closing) => onChange({ ...value, closing })}
      />
    </div>
  );
}

export function SolutionSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: SectionProps<RoboticsContent['solution']>) {
  return (
    <div className="space-y-4">
      <TextField
        label="Eyebrow"
        required
        value={value.eyebrow}
        disabled={disabled}
        errors={errorsFor('solution.eyebrow')}
        onChange={(eyebrow) => onChange({ ...value, eyebrow })}
      />
      <TextField
        label="Heading"
        required
        value={value.heading}
        disabled={disabled}
        errors={errorsFor('solution.heading')}
        onChange={(heading) => onChange({ ...value, heading })}
      />
      <TextField
        label="Subhead"
        required
        multiline
        value={value.subhead}
        disabled={disabled}
        errors={errorsFor('solution.subhead')}
        onChange={(subhead) => onChange({ ...value, subhead })}
      />
      <div>
        <span className="text-steel-200 mb-2 block text-sm font-medium">
          Process steps <span className="text-danger">*</span>
        </span>
        <RepeatingItems
          items={value.steps}
          min={1}
          max={6}
          onChange={(steps) => onChange({ ...value, steps })}
          createItem={createEmptyStep}
          itemLabel="Step"
          addLabel="Add step"
          disabled={disabled}
          renderItem={(item, index, update) => (
            <ItemFields
              item={item}
              onChange={update}
              disabled={disabled}
              index={index}
              errorsFor={errorsFor}
              prefix="solution.steps"
            />
          )}
        />
      </div>
      <OptionalTextField
        label="Note"
        value={value.note}
        disabled={disabled}
        errors={errorsFor('solution.note')}
        onChange={(note) => onChange({ ...value, note })}
      />
    </div>
  );
}
