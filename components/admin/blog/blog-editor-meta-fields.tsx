'use client';

import {
  BlogCategoryOption,
  BlogEditorFormState,
  Field,
  inputClass,
} from './blog-editor-primitives';

interface BlogEditorMetaFieldsProps {
  form: BlogEditorFormState;
  categories: BlogCategoryOption[];
  readOnly: boolean;
  fieldErrors: Record<string, string[]>;
  updateField: <K extends keyof BlogEditorFormState>(key: K, value: BlogEditorFormState[K]) => void;
}

export function BlogEditorMetaFields({
  form,
  categories,
  readOnly,
  fieldErrors,
  updateField,
}: BlogEditorMetaFieldsProps) {
  const inputCls = inputClass(readOnly);

  return (
    <>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Category" required error={fieldErrors['categoryId']}>
          <select
            value={form.categoryId}
            disabled={readOnly}
            onChange={(e) => updateField('categoryId', e.target.value)}
            className={inputCls}
          >
            <option value="">Select a category</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.isPublished ? '' : ' (hidden)'}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tags" error={fieldErrors['tags']} help="Comma-separated, up to 20.">
          <input
            type="text"
            value={form.tags}
            readOnly={readOnly}
            onChange={(e) => updateField('tags', e.target.value)}
            placeholder="robotics, slam, field-test"
            className={inputCls}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          label="Reading time (minutes)"
          error={fieldErrors['readingTimeMinutes']}
          help="Blank = auto-estimated from the body."
        >
          <input
            type="number"
            min={1}
            max={240}
            value={form.readingTimeMinutes}
            readOnly={readOnly}
            onChange={(e) => updateField('readingTimeMinutes', e.target.value)}
            placeholder="Auto"
            className={inputCls}
          />
        </Field>
        <label className="flex items-center gap-2 pt-6">
          <input
            type="checkbox"
            checked={form.isLab}
            disabled={readOnly}
            onChange={(e) => updateField('isLab', e.target.checked)}
            className="border-steel-700 bg-bg-elevated h-4 w-4 rounded border focus-visible:ring-2 focus-visible:ring-cyan-400"
          />
          <span className="text-steel-300 text-sm">R&amp;D / Lab entry</span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          label="SEO title"
          error={fieldErrors['seoTitle']}
          help="≤ 70 characters. Blank = post title."
        >
          <input
            type="text"
            value={form.seoTitle}
            readOnly={readOnly}
            onChange={(e) => updateField('seoTitle', e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field
          label="SEO description"
          error={fieldErrors['seoDescription']}
          help="≤ 160 characters. Blank = excerpt."
        >
          <textarea
            value={form.seoDescription}
            readOnly={readOnly}
            rows={2}
            onChange={(e) => updateField('seoDescription', e.target.value)}
            className={inputCls}
          />
        </Field>
      </div>
    </>
  );
}
