import { useEffect, useRef, useState } from 'react'
import { useSettingsStore } from '@state/settingsStore'

export const EASE = [0.2, 0, 0, 1] as const

/** Press-state tween for every whileTap: precise, no spring overshoot (CLAUDE.md 6.4). */
export const PRESS = { duration: 0.12, ease: EASE }

export function useReducedMotion(): boolean {
  return useSettingsStore(s => s.reducedMotion)
}

/** Enter by snapping along the slant (spec §5); opacity only when reduced. */
export function snapIn(reduced: boolean, index = 0) {
  return reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.12 } }
    : { initial: { opacity: 0, x: -18 }, animate: { opacity: 1, x: 0 }, transition: { duration: 0.18, ease: EASE, delay: index * 0.04 } }
}

/** Counts from 0 to target over durationMs on a timer; instant under reduced motion. */
export function useCountUp(target: number, durationMs = 600): number {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(reduced ? target : 0)
  useEffect(() => {
    if (reduced) { setValue(target); return }
    const steps = Math.max(1, Math.round(durationMs / 16))
    let i = 0
    setValue(0)
    const id = setInterval(() => {
      i++
      setValue(i >= steps ? target : Math.round((target * i) / steps))
      if (i >= steps) clearInterval(id)
    }, 16)
    return () => clearInterval(id)
  }, [target, durationMs, reduced])
  return value
}

/**
 * Exit for a stacked screen layer: stays fully opaque for 180 ms underneath the
 * entering one. Opacity alone would animate 1 -> 1 (skipped), so a 0.01 px
 * y-offset gives the animation something real to run; zIndex drops instantly so
 * the entering layer is never hidden behind the leaving one.
 */
export const HOLD_EXIT = { opacity: 1, zIndex: 0, y: 0.01, transition: { duration: 0.18, zIndex: { duration: 0 } } } as const

/** Rolls from the value on screen to each new target; instant under reduced motion. */
export function useRollingNumber(target: number, durationMs = 400): number {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(target)
  const shown = useRef(target)
  useEffect(() => {
    const from = shown.current
    const put = (v: number) => { shown.current = v; setValue(v) }
    if (reduced || from === target) { put(target); return }
    const steps = Math.max(1, Math.round(durationMs / 32))
    let i = 0
    const id = setInterval(() => {
      i++
      put(i >= steps ? target : from + (target - from) * (i / steps))
      if (i >= steps) clearInterval(id)
    }, 32)
    return () => clearInterval(id)
  }, [target, durationMs, reduced])
  return reduced ? target : value
}
