import { useEffect, useState } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

const read = () => typeof matchMedia === 'function' && matchMedia(QUERY).matches

/** ผู้ใช้ตั้ง "ลดการเคลื่อนไหว" ในเครื่องไหม — ภาพที่วาดด้วย JS ต้องเช็กเอง (CSS ใน index.css คุมไม่ถึง) */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(read)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia(QUERY)
    const update = () => setReduced(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return reduced
}
