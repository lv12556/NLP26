import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import behaviorDB from '../data/behaviorDB.json'

export interface EmojiGene {
  emoji: string; hexcode: string; meaning: string[]
  emotion: string[]; behavior: string[]
  urban_layer: string; day_phase: string
}
export type DataForm = 'INPUT' | 'PARTICLE' | 'NETWORK' | 'ANALYSIS' | 'DNA'

interface DataCtx {
  selectedEmojis: EmojiGene[]
  addEmoji: (e: EmojiGene) => void
  removeEmoji: (i: number) => void
  clearEmojis: () => void
  allEmojis: EmojiGene[]
  form: DataForm
  setForm: (f: DataForm) => void
  progress: number
  setProgress: (p: number) => void
  isTransitioning: boolean
}

const Ctx = createContext<DataCtx>(null!)
export function useData() { return useContext(Ctx) }

export function DataProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<EmojiGene[]>([])
  const [form, setFormState] = useState<DataForm>('INPUT')
  const [progress, setProgress] = useState(1)
  const [isTransitioning, setIsTransitioning] = useState(false)

  const addEmoji = useCallback((e: EmojiGene) => setSelected(p => [...p, e]), [])
  const removeEmoji = useCallback((i: number) => setSelected(p => p.filter((_, j) => j !== i)), [])
  const clearEmojis = useCallback(() => setSelected([]), [])

  const setForm = useCallback((to: DataForm) => {
    if (isTransitioning || to === form) return
    setIsTransitioning(true)
    setProgress(0)
    setFormState(to)

    // Simple progress animation via setTimeout chain
    const steps = 20; const duration = 1500
    for (let i = 1; i <= steps; i++) {
      setTimeout(() => {
        const t = i / steps
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        setProgress(eased)
        if (i === steps) setIsTransitioning(false)
      }, (i / steps) * duration)
    }
  }, [form, isTransitioning])

  return (
    <Ctx.Provider value={{
      selectedEmojis: selected, addEmoji, removeEmoji, clearEmojis,
      allEmojis: behaviorDB as EmojiGene[],
      form, setForm, progress, setProgress, isTransitioning,
    }}>
      {children}
    </Ctx.Provider>
  )
}
