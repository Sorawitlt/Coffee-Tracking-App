import type { ReactNode } from 'react'

/** หัวข้อที่แตะแล้วกางออก — ลูกศรบอกว่ากดได้ และกลับหัวเมื่อกางอยู่ (`<details>` ที่ครอบต้องมี class `group`) */
export function Summary({ children }: { children: ReactNode }) {
  return (
    <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 text-base font-semibold [&::-webkit-details-marker]:hidden">
      {children}
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-amber-800 group-open:rotate-180 dark:text-amber-400" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </summary>
  )
}
