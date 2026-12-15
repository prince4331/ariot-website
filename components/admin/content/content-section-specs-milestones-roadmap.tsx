/** Technical Specifications, Milestones, and Roadmap editors (CMS04-B). */

'use client';

import type { RoboticsContent } from '@/lib/content/robotics-content-schema';
import { RepeatingItems } from './content-editor-arrays';
import { FeatureStatusField, OptionalTextField, TextField } from './content-editor-fields';
import {
  createEmptyMilestone,
  createEmptyRoadmapItem,
  createEmptySpec,
  withoutKey,
} from './content-editor-state';

type ErrorsFor = (path: string) => string[] | undefined;

export function SpecsSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: {
  value: RoboticsContent['technicalSpecs'];
  onChange: (next: RoboticsContent['technicalSpecs']) => void;
  disabled?: boolean;
  errorsFor: ErrorsFor;
}) {
  return (
    <RepeatingItems
      items={value}
      min={0}
      max={40}
      onChange={onChange}
      createItem={createEmptySpec}
      itemLabel="Specification"
      addLabel="Add specification"
      disabled={disabled}
      renderItem={(spec, index, update) => (
        <div className="space-y-3">
          <OptionalTextField
            label="Group"
            value={spec.group}
            disabled={disabled}
            errors={errorsFor(`technicalSpecs.${index}.group`)}
            onChange={(group) =>
              update(group === undefined ? withoutKey(spec, 'group') : { ...spec, group })
            }
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label="Label"
              required
              value={spec.label}
              disabled={disabled}
              errors={errorsFor(`technicalSpecs.${index}.label`)}
              onChange={(label) => update({ ...spec, label })}
            />
            <TextField
              label="Value"
              required
              value={spec.value}
              disabled={disabled}
              errors={errorsFor(`technicalSpecs.${index}.value`)}
              onChange={(val) => update({ ...spec, value: val })}
            />
          </div>
          <FeatureStatusField
            value={spec.status}
            disabled={disabled}
            errors={errorsFor(`technicalSpecs.${index}.status`)}
            onChange={(status) => update({ ...spec, status })}
          />
        </div>
      )}
    />
  );
}

export function MilestonesSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: {
  value: RoboticsContent['milestones'];
  onChange: (next: RoboticsContent['milestones']) => void;
  disabled?: boolean;
  errorsFor: ErrorsFor;
}) {
  return (
    <RepeatingItems
      items={value}
      min={1}
      max={12}
      onChange={onChange}
      createItem={createEmptyMilestone}
      itemLabel="Milestone"
      addLabel="Add milestone"
      disabled={disabled}
      renderItem={(milestone, index, update) => (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label="Label"
              required
              value={milestone.label}
              disabled={disabled}
              errors={errorsFor(`milestones.${index}.label`)}
              onChange={(label) => update({ ...milestone, label })}
            />
            <TextField
              label="Title"
              required
              value={milestone.title}
              disabled={disabled}
              errors={errorsFor(`milestones.${index}.title`)}
              onChange={(title) => update({ ...milestone, title })}
            />
          </div>
          <TextField
            label="Description"
            required
            multiline
            value={milestone.description}
            disabled={disabled}
            errors={errorsFor(`milestones.${index}.description`)}
            onChange={(description) => update({ ...milestone, description })}
          />
          <FeatureStatusField
            value={milestone.status}
            disabled={disabled}
            errors={errorsFor(`milestones.${index}.status`)}
            onChange={(status) => update({ ...milestone, status })}
          />
        </div>
      )}
    />
  );
}

export function RoadmapSectionEditor({
  value,
  onChange,
  disabled = false,
  errorsFor,
}: {
  value: RoboticsContent['roadmap'];
  onChange: (next: RoboticsContent['roadmap']) => void;
  disabled?: boolean;
  errorsFor: ErrorsFor;
}) {
  return (
    <RepeatingItems
      items={value}
      min={1}
      max={8}
      onChange={onChange}
      createItem={createEmptyRoadmapItem}
      itemLabel="Roadmap item"
      addLabel="Add roadmap item"
      disabled={disabled}
      renderItem={(item, index, update) => (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label="Label"
              required
              value={item.label}
              disabled={disabled}
              errors={errorsFor(`roadmap.${index}.label`)}
              onChange={(label) => update({ ...item, label })}
            />
            <TextField
              label="Title"
              required
              value={item.title}
              disabled={disabled}
              errors={errorsFor(`roadmap.${index}.title`)}
              onChange={(title) => update({ ...item, title })}
            />
          </div>
          <TextField
            label="Description"
            required
            multiline
            value={item.description}
            disabled={disabled}
            errors={errorsFor(`roadmap.${index}.description`)}
            onChange={(description) => update({ ...item, description })}
          />
        </div>
      )}
    />
  );
}
