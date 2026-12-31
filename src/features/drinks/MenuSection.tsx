import { DRINKS_MENU, DRINK_FAMILIES, defaultSettings, planDrink, type DrinkId } from '../../domain/drinks'
import { CupDrawing } from './CupDrawing'
import { useDrinkT } from './useDrinkT'

/** รายการเมนูทั้งหมด แบ่ง 4 กลุ่ม */
export function MenuSection({ onOpen }: { onOpen: (id: DrinkId) => void }) {
  const dt = useDrinkT()
  return (
    <div className="space-y-5">
      <p className="text-base text-stone-700 dark:text-stone-300">{dt('intro')}</p>
      {DRINK_FAMILIES.map((family) => (
        <section key={family} aria-label={dt(`family.${family}`)} className="space-y-2">
          <h3 className="text-lg font-bold">{dt(`family.${family}`)}</h3>
          <ul className="grid grid-cols-2 gap-2">
            {DRINKS_MENU.filter((d) => d.family === family).map((d) => {
              const s = defaultSettings(d)
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(d.id)}
                    className="flex h-full w-full flex-col items-center gap-1 rounded-2xl border border-stone-200 bg-white p-3 text-center hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:hover:bg-stone-700"
                  >
                    <CupDrawing spec={d} plan={planDrink(d, s)} settings={s} decorative className="h-20 w-20 text-stone-600 dark:text-stone-300" />
                    <span className="font-bold leading-tight">{dt(`d.${d.id}.name`)}</span>
                    <span className="text-sm leading-snug text-stone-600 dark:text-stone-400">{dt(`d.${d.id}.one`)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
