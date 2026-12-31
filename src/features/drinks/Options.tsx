/** ปุ่มเลือก 1 อย่าง เรียงแถวเดียวตามจำนวนตัวเลือก (2–5) — ต้องมีตัวที่เลือกอยู่เสมอ */
export function Options<T extends string | number | boolean>({ label, options, value, onChange }: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | undefined
  onChange: (value: T) => void
}) {
  // 5 ตัวเลือก: ความกว้างตามคำ (คำยาวอย่าง Medium ไม่ล้นปุ่มบนจอ 360px) · น้อยกว่านั้นแบ่งเท่ากัน
  const layout = { 2: 'grid grid-cols-2', 3: 'grid grid-cols-3', 4: 'grid grid-cols-4' }[options.length] ?? 'flex'
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-stone-700 dark:text-stone-300">{label}</legend>
      <div className={`gap-1.5 ${layout}`}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={`min-h-12 rounded-xl border border-stone-300 bg-white flex-auto px-1 text-sm font-semibold leading-tight text-stone-800 hover:bg-stone-100 aria-pressed:border-amber-700 aria-pressed:bg-amber-100 aria-pressed:text-amber-900 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700 dark:aria-pressed:border-amber-500 dark:aria-pressed:bg-amber-950 dark:aria-pressed:text-amber-200`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
