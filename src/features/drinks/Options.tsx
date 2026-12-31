/** ปุ่มเลือก 1 อย่าง เรียงแถวเดียวตามจำนวนตัวเลือก (2–5) — ต้องมีตัวที่เลือกอยู่เสมอ */
export function Options<T extends string | number | boolean>({ label, options, value, onChange }: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | undefined
  onChange: (value: T) => void
}) {
  const cols = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' }[options.length] ?? 'grid-cols-3'
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-stone-700 dark:text-stone-300">{label}</legend>
      <div className={`grid gap-1.5 ${cols}`}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={`min-h-12 rounded-xl border border-stone-300 bg-white ${options.length > 4 ? 'px-0.5' : 'px-1'} text-sm font-semibold leading-tight text-stone-800 hover:bg-stone-100 aria-pressed:border-amber-700 aria-pressed:bg-amber-100 aria-pressed:text-amber-900 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700 dark:aria-pressed:border-amber-500 dark:aria-pressed:bg-amber-950 dark:aria-pressed:text-amber-200`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
