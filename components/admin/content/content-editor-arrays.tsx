/**
 * Repeating-array, chip, and CTA editors (CMS04-B).
 *
 * Row identities are UI-only (`rowIds` state inside RepeatingItems) and are
 * re-initialized when the parent remounts the component via `key` (used on
 * reset). They never enter the serialized document. Array bounds come from
 * the caller (schema min/max) and disable add/remove at the limits.
 */

'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import { moveItem, removeAt } from './content-editor-state';
import type { CtaItem } from './content-editor-state';
import { TextField, contentInputClass } from './content-editor-fields';
import { cn } from '@/lib/utils/cn';

const rowButtonClass =
  'border-steel-700 bg-bg-elevated text-steel-300 hover:text-steel-100 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40';

interface RepeatingItemsProps<T> {
  items: readonly T[];
  min: number;
  max: number;
  onChange: (next: T[]) => void;
  createItem: () => T;
  renderItem: (item: T, index: number, update: (next: T) => void) => React.ReactNode;
  itemLabel: string;
  addLabel: string;
  disabled?: boolean;
}

export function RepeatingItems<T>({
  items,
  min,
  max,
  onChange,
  createItem,
  renderItem,
  itemLabel,
  addLabel,
  disabled = false,
}: RepeatingItemsProps<T>) {
  const counterRef = useRef(items.length);
  const [rowIds, setRowIds] = useState<string[]>(() => items.map((_, i) => `row-${i}`));
  const nextId = (): string => {
    counterRef.current += 1;
    return `row-${counterRef.current}`;
  };

  const add = () => {
    if (items.length >= max) return;
    onChange([...items, createItem()]);
    setRowIds((ids) => [...ids, nextId()]);
  };
  const remove = (index: number) => {
    if (items.length <= min) return;
    onChange(removeAt(items, index));
    setRowIds((ids) => removeAt(ids, index));
  };
  const move = (from: number, to: number) => {
    onChange(moveItem(items, from, to));
    setRowIds((ids) => moveItem(ids, from, to));
  };

  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div
          key={rowIds[index] ?? `row-fallback-${index}`}
          className="border-steel-800 bg-bg-base rounded-md border p-3"
        >
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-steel-300 mr-auto text-sm font-medium">
              {itemLabel} {index + 1}
            </span>
            <button
              type="button"
              disabled={disabled || index === 0}
              onClick={() => move(index, index - 1)}
              aria-label={`Move ${itemLabel} ${index + 1} up`}
              className={rowButtonClass}
            >
              <ChevronUp className="h-3.5 w-3.5" aria-hidden /> Up
            </button>
            <button
              type="button"
              disabled={disabled || index === items.length - 1}
              onClick={() => move(index, index + 1)}
              aria-label={`Move ${itemLabel} ${index + 1} down`}
              className={rowButtonClass}
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden /> Down
            </button>
            <button
              type="button"
              disabled={disabled || items.length <= min}
              onClick={() => remove(index)}
              aria-label={`Remove ${itemLabel} ${index + 1}`}
              className={rowButtonClass}
            >
              <X className="h-3.5 w-3.5" aria-hidden /> Remove
            </button>
          </div>
          {renderItem(item, index, (next) =>
            onChange(items.map((existing, i) => (i === index ? next : existing))),
          )}
        </div>
      ))}
      {items.length === 0 && (
        <p className="text-steel-500 text-sm">No {itemLabel.toLowerCase()}s yet.</p>
      )}
      <button
        type="button"
        disabled={disabled || items.length >= max}
        onClick={add}
        className={cn(rowButtonClass, 'px-3 py-1.5 text-sm')}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden /> {addLabel}
      </button>
      <p className="text-steel-600 text-xs">
        {items.length} of {max} · minimum {min}
      </p>
    </div>
  );
}

interface CtaListProps {
  ctas: readonly CtaItem[];
  onChange: (next: CtaItem[]) => void;
  disabled?: boolean;
  /** Dot-path prefix for validation errors, e.g. `hero.ctas`. */
  pathPrefix: string;
  errorsFor: (path: string) => string[] | undefined;
}

export function CtaListEditor({
  ctas,
  onChange,
  disabled = false,
  pathPrefix,
  errorsFor,
}: CtaListProps) {
  return (
    <RepeatingItems<CtaItem>
      items={ctas}
      min={1}
      max={3}
      onChange={onChange}
      createItem={() => ({ label: '', href: '' })}
      itemLabel="CTA"
      addLabel="Add CTA"
      disabled={disabled}
      renderItem={(cta, index, update) => (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label="Button label"
            required
            value={cta.label}
            disabled={disabled}
            errors={errorsFor(`${pathPrefix}.${index}.label`)}
            onChange={(label) => update({ ...cta, label })}
          />
          <TextField
            label="Link (internal)"
            required
            value={cta.href}
            disabled={disabled}
            help="Internal path such as /quote or anchor such as #cleanbot."
            errors={errorsFor(`${pathPrefix}.${index}.href`)}
            onChange={(href) => update({ ...cta, href })}
          />
        </div>
      )}
    />
  );
}

interface ChipArrayProps {
  chips: readonly string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  errors?: string[];
}

/** Chip/tag list (max 6 per schema). Editing a chip keeps its row identity. */
export function ChipArrayEditor({ chips, onChange, disabled = false, errors }: ChipArrayProps) {
  const [draft, setDraft] = useState('');
  const counterRef = useRef(chips.length);
  const [rowIds, setRowIds] = useState<string[]>(() => chips.map((_, i) => `chip-${i}`));

  const addChip = () => {
    const value = draft.trim();
    if (!value || chips.length >= 6) return;
    onChange([...chips, value]);
    counterRef.current += 1;
    setRowIds((ids) => [...ids, `chip-${counterRef.current}`]);
    setDraft('');
  };

  return (
    <div>
      <ul className="flex flex-wrap gap-2">
        {chips.map((chip, index) => (
          <li
            key={rowIds[index] ?? `chip-fallback-${index}`}
            className="border-steel-700 bg-bg-elevated inline-flex items-center gap-1 rounded-full border px-2 py-1"
          >
            <span className="text-steel-200 text-xs">{chip}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onChange(removeAt(chips, index));
                setRowIds((ids) => removeAt(ids, index));
              }}
              aria-label={`Remove chip ${chip}`}
              className="text-steel-400 hover:text-steel-100 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <label htmlFor="chip-draft" className="sr-only">
          New chip
        </label>
        <input
          id="chip-draft"
          type="text"
          value={draft}
          disabled={disabled || chips.length >= 6}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addChip();
            }
          }}
          placeholder="New chip text"
          className={cn(contentInputClass(disabled), 'max-w-xs')}
        />
        <button
          type="button"
          disabled={disabled || chips.length >= 6 || draft.trim() === ''}
          onClick={addChip}
          className={rowButtonClass}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add chip
        </button>
      </div>
      <p className="text-steel-600 mt-1 text-xs">{chips.length} of 6 chips</p>
      {errors?.map((message) => (
        <p key={message} role="alert" className="text-danger mt-1 text-xs">
          {message}
        </p>
      ))}
    </div>
  );
}
