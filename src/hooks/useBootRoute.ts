import { useEffect, useState } from 'react'
import { useSeasonStore } from '@state/seasonStore'
import { useSettingsStore } from '@state/settingsStore'
import { loadSnapshot } from '@state/seasonPersistence'
import { loadCareer } from '@state/careerPersistence'
import { shouldAutoLaunchFirstCall } from '@state/firstLaunch'

/**
 * Picks the first screen (spec 2.5 §5.2). False until the local saves have been
 * read, so the menu never flashes on a fresh install; a failed read means the
 * menu. Settings are already loaded (main.tsx). Cloud sync is never awaited:
 * a fresh install offline must not wait for it.
 */
export function useBootRoute(): boolean {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let live = true
    void Promise.all([loadSnapshot(), loadCareer()])
      .then(([season, career]) => {
        if (!live) return
        const { firstCall, coachMarksSeen } = useSettingsStore.getState()
        const fresh = shouldAutoLaunchFirstCall({
          firstCall, coachMarksSeen, hasSeason: season !== null, hasCareer: career !== null,
        })
        if (fresh) useSeasonStore.getState().startFirstCall('launch')
      })
      .catch((err: unknown) => {
        console.warn('[boot] saves could not be read — opening the menu', err)
      })
      .finally(() => { if (live) setReady(true) })
    return () => { live = false }
  }, [])

  return ready
}
