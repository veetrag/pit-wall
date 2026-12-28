import { useEffect } from 'react'
import { App } from '@capacitor/app'
import { useSeasonStore } from '@state/seasonStore'
import { useReplayStore } from '@state/replayStore'
import { useFirstCallStore } from '@state/firstCallStore'

// Without a handler, Android's hardware back button finishes the activity from
// any screen. On-device that was destructive rather than merely annoying: back
// mid-race sent the player to the launcher, and relaunching reloaded the WebView
// (Capacitor logs "Loading app at https://localhost" and React remounts), so the
// race was gone. In-race state lives only in memory, so it cannot be recovered.
//
// The mapping below mirrors each screen's own on-screen back affordance, so the
// hardware button and the "← BACK" buttons agree.
export function useAndroidBackButton() {
  useEffect(() => {
    const listener = App.addListener('backButton', () => {
      // The replay sits over the result screen: back closes it and nothing else.
      if (useReplayStore.getState().status !== 'idle') {
        useReplayStore.getState().close()
        return
      }

      // Read fresh state at press time — capturing it in the closure would
      // pin the phase from whenever this effect last ran.
      const s = useSeasonStore.getState()

      switch (s.phase) {
        // Mid-race, back does nothing. There is no quit-race flow yet, and
        // silently binning the race (as it did before) is far worse than
        // ignoring the press. Revisit when a pause/quit menu exists.
        case 'racing':
        case 'sprint_racing':
          return

        // A rerun (spec 2.4 §5.5) is throwaway: back, mid-race or at its
        // result, returns to the real result it came from.
        case 'rerun_racing':
        case 'rerun_result':
          s.endRerun()
          return

        // Terminal screens own their own navigation (NEXT RACE / NEW SEASON /
        // PLAY AGAIN / ON TO THE GRAND PRIX); backing out of them has no
        // sensible meaning. Sprint setup has no back either: qualifying is done.
        case 'result':
        case 'championship':
        case 'sprint_result':
        case 'sprint_setup':
          return

        // First Call (spec 2.5 §5.2): back at the briefing is SKIP, mid-race
        // it is ignored like any race, and at the result it goes back to
        // wherever First Call was opened from.
        case 'first_call':
          s.skipFirstCall()
          return
        case 'first_call_racing':
          return
        case 'first_call_result':
          s.leaveFirstCall(useFirstCallStore.getState().origin === 'scenarios' ? 'scenario_select' : 'menu')
          return

        case 'grid':
          s.exitGrid()
          return
        case 'how_to_play':
          s.exitHowToPlay()
          return
        case 'settings':
          s.exitSettings()
          return

        case 'team_select':
          s.backToMenu()
          return
        case 'driver_select':
          s.backToTeamSelect()
          return
        case 'race_setup':
          s.backFromRaceSetup()
          return

        // At the top of the tree, back should behave like any other Android app
        // and background it — not kill it.
        case 'career_stats':
          s.exitCareerStats()
          return

        case 'new_team_driver':
          s.backToChampionship()
          return

        case 'menu':
          void App.minimizeApp()
          return
      }
    })

    return () => { void listener.then(l => l.remove()) }
  }, [])
}
