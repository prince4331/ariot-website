/** Reusable CMS editor form primitives (CMS04-B). Client-safe. */

'use client';

import { useId } from 'react';
import { CONTENT_ICON_KEYS, FEATURE_STATUSES } from '@/lib/content/robotics-content-schema';
import { cn } from '@/lib/utils/cn';

export function contentInputClass(disabled: boolean): string {
  return `w-full rounded-md border border-steel-700 bg-bg-elevated px-3 py-2 text-sm text-steel-100 placeholder:text-steel-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
    disabled ? 'cursor-not-allowed opacity-60' : ''
  }`;
}

export function FieldErrors({ errors }: { errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <>
      {errors.map((message) => (
        <p key={message} role="alert" className="text-danger mt-1 text-xs">
          {message}
        </p>
      ))}
    </>
  );
}

interface FieldProps {
  label: string;
  required?: boolean;
  help?: string;
  errors?: string[];
  children: React.ReactNode;
}

export function Field({ label, required, help, errors, children }: FieldProps) {
  return (
    <div>
      <span className="text-steel-200 mb-1.5 block text-sm font-medium">
        {label}
        {required && (
          <span className="text-danger ml-0.5" aria-hidden>
            *
          </span>
        )}
      </span>
      {children}
      {help && !errors?.length && <p className="text-steel-500 mt-1 text-xs">{help}</p>}
      <FieldErrors errors={errors} />
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  errors?: string[];
  disabled?: boolean;
  required?: boolean;
  help?: string;
  multiline?: boolean;
  rows?: number;
}

export function TextField({
  label,
  value,
  onChange,
  errors,
  disabled = false,
  required,
  help,
  multiline = false,
  rows = 3,
}: TextFieldProps) {
  const id = useId();
  const describedBy = errors?.length ? `${id}-errors` : undefined;
  return (
    <Field label={label} required={required} help={help} errors={errors}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          rows={rows}
          disabled={disabled}
          aria-invalid={Boolean(errors?.length)}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className={contentInputClass(disabled)}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          aria-invalid={Boolean(errors?.length)}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className={contentInputClass(disabled)}
        />
      )}
    </Field>
  );
}

interface OptionalTextFieldProps {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  errors?: string[];
  disabled?: boolean;
  multiline?: boolean;
  rows?: number;
}

/** Optional text: an explicit include toggle; off removes the value. */
export function OptionalTextField({
  label,
  value,
  onChange,
  errors,
  disabled = false,
  multiline = false,
  rows = 2,
}: OptionalTextFieldProps) {
  const included = value !== undefined;
  return (
    <div>
      <label className="text-steel-300 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={included}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked ? '' : undefined)}
          className="border-steel-700 h-4 w-4 accent-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
        />
        Include {label.toLowerCase()} (optional)
      </label>
      {included && (
        <div className="mt-2">
          <TextField
            label={label}
            value={value ?? ''}
            onChange={onChange}
            errors={errors}
            disabled={disabled}
            multiline={multiline}
            rows={rows}
          />
        </div>
      )}
      {!included && errors?.length ? <FieldErrors errors={errors} /> : null}
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  errors?: string[];
  disabled?: boolean;
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  errors,
  disabled = false,
}: SelectFieldProps) {
  const id = useId();
  return (
    <Field label={label} errors={errors}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={Boolean(errors?.length)}
        onChange={(e) => onChange(e.target.value)}
        className={cn(contentInputClass(disabled), 'appearance-none')}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

function humanizeEnum(value: string): string {
  return value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function FeatureStatusField({
  label = 'Status',
  value,
  onChange,
  errors,
  disabled = false,
}: {
  label?: string;
  value: string;
  onChange: (value: (typeof FEATURE_STATUSES)[number]) => void;
  errors?: string[];
  disabled?: boolean;
}) {
  return (
    <SelectField
      label={label}
      value={value}
      options={FEATURE_STATUSES.map((status) => ({ value: status, label: humanizeEnum(status) }))}
      onChange={(next) => onChange(next as (typeof FEATURE_STATUSES)[number])}
      errors={errors}
      disabled={disabled}
    />
  );
}

/** Optional feature status: explicit include toggle, then canonical values. */
export function OptionalStatusField({
  label = 'Status',
  value,
  onChange,
  errors,
  disabled = false,
}: {
  label?: string;
  value?: string;
  onChange: (value: (typeof FEATURE_STATUSES)[number] | undefined) => void;
  errors?: string[];
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="text-steel-300 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value !== undefined}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked ? 'NOT_VERIFIED' : undefined)}
          className="border-steel-700 h-4 w-4 accent-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
        />
        Include {label.toLowerCase()} (optional)
      </label>
      {value !== undefined && (
        <div className="mt-2">
          <FeatureStatusField
            label={label}
            value={value}
            onChange={onChange}
            errors={errors}
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}

export function IconKeyField({
  label = 'Icon',
  value,
  onChange,
  errors,
  disabled = false,
}: {
  label?: string;
  value: string;
  onChange: (value: (typeof CONTENT_ICON_KEYS)[number]) => void;
  errors?: string[];
  disabled?: boolean;
}) {
  return (
    <SelectField
      label={label}
      value={value}
      options={CONTENT_ICON_KEYS.map((key) => ({ value: key, label: key }))}
      onChange={(next) => onChange(next as (typeof CONTENT_ICON_KEYS)[number])}
      errors={errors}
      disabled={disabled}
    />
  );
}
