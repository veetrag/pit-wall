import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { useSeasonStore } from '@state/seasonStore'
import { CIRCUIT_ORDER } from '@state/raceStore'
import { isSprintRound } from '@state/sprint'
import { loadSnapshot, type SeasonSnapshot } from '@state/seasonPersistence'
import { loadCareer } from '@state/careerPersistence'
import { useCareerStore } from '@state/careerStore'
import { BADGES, earnedBadges } from '@state/badges'
import { useSettingsStore } from '@state/settingsStore'
import { loadGameData } from '@data/validators'
import { atStake, championshipPosition, neighbours, anyPoints, gapLabel, type Neighbour } from './atStake'
import { DailyCard } from './DailyCard'
import { HelmetAvatar } from './HelmetAvatar'
import { KitButton, Pill, TraitPills, ProgressStrip, circuitTraitIds, HeroBand, CarArt, liveryOf, snapIn, useReducedMotion, ScreenFrame } from '@ui/kit'

const SETTINGS_BTN: CSSProperties = {
  width: 48, height: 48, borderRadius: '50%', border: 'none', cursor: 'pointer',
  background: 'var(--grape)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
}

function GearIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--white)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </svg>
  )
}

function SubLabel({ children }: { children: string }) {
  return (
    <span style={{ display: 'block', fontFamily: 'var(--font-body)', fontStyle: 'normal', fontWeight: 700, fontSize: 12, letterSpacing: 1, opacity: 0.75, marginTop: 2 }}>
      {children}
    </span>
  )
}

// loadGameData() re-parses and re-validates every JSON file, so read it once.
let gameData: ReturnType<typeof loadGameData> | null = null
function loadGameDataOnce() { return (gameData ??= loadGameData()) }

const CARD: CSSProperties = { background: 'var(--grape)', flexShrink: 0, display: 'flex', flexDirection: 'column' }
const CARD_BODY: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 22px 16px' }
const HEADLINE: CSSProperties = {
  fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 40, lineHeight: 1,
  textTransform: 'uppercase', color: 'var(--white)', overflowWrap: 'anywhere',
}
const LINE: CSSProperties = { fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, color: 'var(--lilac)' }
// Sized by their words, not in equal thirds: SCENARIOS is clipped by an equal third at Large text.
const TILE: CSSProperties = { flex: '1 1 auto', padding: '0 10px' }

/** The car on its livery band, across the top of the primary card. */
function CarStage({ band, primary, accent, label }: { band: string; primary: string; accent: string; label: string }) {
  return (
    <div style={{ position: 'relative', height: 84, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <HeroBand color={band} height={104} top={-10} />
      <div style={{ position: 'relative', width: 190, height: 76, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CarArt primary={primary} accent={accent} height={188} heading="left" label={label} />
      </div>
    </div>
  )
}

function Rival({ rival, side }: { rival: Neighbour; side: 'ahead' | 'behind' }) {
  const { drivers, cars } = loadGameDataOnce()
  const teamId = drivers.drivers.find(d => d.id === rival.driverId)?.teamId
  const team = cars.teams.find(t => t.id === teamId)
  const lead = drivers.drivers.find(d => d.teamId === teamId)?.id === rival.driverId
  // Ahead of you reads as losing, behind as gaining; the arrow says it without colour.
  const tone = rival.gap === 0 ? 'var(--lilac)' : rival.gap > 0 ? 'var(--hot)' : 'var(--gain)'
  return (
    <div className="slant-md" role="group" aria-label={`${side === 'ahead' ? 'Ahead of' : 'Behind'} you`}
      style={{ flex: '1 1 auto', display: 'flex', alignItems: 'center', gap: 8, background: 'var(--night)', padding: '8px 14px' }}>
      <HelmetAvatar teamPrimary={team?.colorPrimary ?? 'var(--dusk)'} teamSecondary={team?.colorSecondary} pattern={lead ? 'stripe' : 'chevron'} size={36} />
      <div>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 18, lineHeight: 1, textTransform: 'uppercase', color: 'var(--white)', paddingRight: 4 }}>
          {rival.surname}
        </div>
        <div style={{ marginTop: 3, fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 13, color: tone, fontVariantNumeric: 'tabular-nums' }}>
          {gapLabel(rival.gap)}
        </div>
      </div>
    </div>
  )
}

export function MainMenu() {
  const startNewSeason = useSeasonStore(s => s.startNewSeason)
  const resumeSeason = useSeasonStore(s => s.resumeSeason)
  const viewGrid = useSeasonStore(s => s.viewGrid)
  const viewCareer = useSeasonStore(s => s.viewCareer)
  const viewHowToPlay = useSeasonStore(s => s.viewHowToPlay)
  const viewSettings = useSeasonStore(s => s.viewSettings)
  const viewScenarios = useSeasonStore(s => s.viewScenarios)
  const resumeCareer = useCareerStore(s => s.resumeCareer)
  const earnedCount = useCareerStore(st => earnedBadges(st).length)
  const seasonNumber = useCareerStore(s => s.seasonNumber)
  const startFirstCall = useSeasonStore(s => s.startFirstCall)
  const firstCall = useSettingsStore(s => s.firstCall)
  const reduced = useReducedMotion()

  // Read on mount rather than at app start: the menu is remounted every time
  // the player comes back to it, so a season abandoned during this run stops
  // being offered without any invalidation plumbing.
  const [saved, setSaved] = useState<SeasonSnapshot | null>(null)
  const [hasCareer, setHasCareer] = useState(false)
  // Which primary card to show is unknown until both saves are read; guessing
  // would flash FIRST CALL at a player with a season.
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let live = true
    const season = loadSnapshot().then(s => { if (live) setSaved(s) })
    const career = loadCareer().then(c => {
      if (!live || !c) return
      resumeCareer(c)
      setHasCareer(true)
    })
    void Promise.allSettled([season, career]).then(() => { if (live) setLoaded(true) })
    return () => { live = false }
  }, [])

  // Starting a new season CLEARS the saved one (startNewSeason nulls
  // playerDriverId, which is the autosave's signal to delete). So when a save
  // exists, the button asks once rather than destroying a championship on a
  // mis-tap. Inline rather than a modal -- one tap to arm, one to confirm.
  const [confirmNew, setConfirmNew] = useState(false)

  function onNewSeason() {
    if (saved && !confirmNew) { setConfirmNew(true); return }
    startNewSeason()
  }

  const data = useMemo(() => loadGameDataOnce(), [])
  const teamId = saved?.selectedTeamId ?? null
  const team = teamId ? data.cars.teams.find(t => t.id === teamId) : undefined
  const livery = liveryOf(teamId ?? 'apex')
  // Car on a team-coloured band: ink body with coloured accents (matches the canvas).
  const INK = '#120E2B'
  const carAccent = !saved || livery.accent.toLowerCase() === livery.primary.toLowerCase() || livery.accent.toLowerCase() === INK.toLowerCase()
    ? '#FFFFFF' : livery.accent
  const calendarId = saved ? CIRCUIT_ORDER[saved.raceIndex % CIRCUIT_ORDER.length] : undefined
  const circuitName = saved
    ? (saved.selectedCircuitId ? data.circuits[saved.selectedCircuitId]?.name : undefined)
      ?? (calendarId ? data.circuits[calendarId]?.name : undefined) ?? ''
    : ''
  const total = CIRCUIT_ORDER.length

  const freshInstall = loaded && !saved && !hasCareer && firstCall !== 'played'
  const surname = (id: string) => data.drivers.drivers.find(d => d.id === id)?.name.split(' ').pop() ?? id
  // Before the first result the save holds no rows: everyone is level on 0.
  const standings = !saved ? []
    : saved.standings.length > 0 ? saved.standings
    : data.drivers.drivers.map(d => ({ driverId: d.id, points: 0 }))
  const playerId = saved?.playerDriverId ?? ''
  const stake = saved ? atStake(standings, playerId, total - saved.raceIndex, surname) : null
  const rivals = saved && anyPoints(standings) ? neighbours(standings, playerId, surname) : null
  const traitCircuit = saved?.selectedCircuitId ?? calendarId ?? ''
  const sprint = saved ? isSprintRound(saved.raceIndex) : false
  // The save resumes to the championship screen: there is no next round to sell.
  const seasonOver = saved?.resumePhase === 'championship'

  let i = 0
  const next = () => snapIn(reduced, i++)

  return (
    <ScreenFrame label="Main menu" style={{ overflowY: 'auto' }}>
      <div className="text-zoom" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 20px 10px', flex: '1 0 auto' }}>
        {/* Header */}
        <motion.div {...next()} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {saved
            ? <Pill>{team?.name ?? 'Your team'}{seasonNumber ? ` · Season ${seasonNumber}` : ''}</Pill>
            : (
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontStyle: 'italic', fontSize: 34, color: 'var(--white)', lineHeight: 1 }}>
                PIT WALL
              </span>
            )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {saved && <Pill tone="volt">{saved.devPoints} DP</Pill>}
            <button type="button" aria-label="Settings" className="kit-focus" style={SETTINGS_BTN} onClick={viewSettings}>
              <GearIcon />
            </button>
          </div>
        </motion.div>

        {/* Primary card: the one thing to do next */}
        <motion.div {...next()} className="slant-lg" style={CARD}>
          {!loaded ? <div aria-busy="true" style={{ height: 232 }} /> : (
            <>
              <CarStage
                band={saved ? livery.primary : 'var(--dusk)'}
                primary={saved ? INK : livery.primary} accent={saved ? carAccent : livery.accent}
                label={`${team?.name ?? 'Apex Racing'} car`} />
              <div style={CARD_BODY}>
                {saved && seasonOver ? (
                  <>
                    <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 12, letterSpacing: 1.5, color: 'var(--lilac)' }}>
                      SEASON COMPLETE
                    </span>
                    <span style={{ ...HEADLINE, fontVariantNumeric: 'tabular-nums' }}>P{championshipPosition(standings, playerId)}</span>
                    <ProgressStrip total={total} done={total} />
                    <span style={{ ...LINE, fontSize: 13, color: 'var(--lilac-dim)', marginBottom: 6 }}>Final championship position</span>
                    <KitButton variant="primary" size="lg" style={{ width: '100%' }} onClick={() => resumeSeason(saved)}>
                      CONTINUE SEASON
                    </KitButton>
                  </>
                ) : saved ? (
                  <>
                    <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 12, letterSpacing: 1.5, color: 'var(--lilac)' }}>
                      ROUND {saved.raceIndex + 1} OF {total}{saved.resultPending ? ' · RESULT WAITING' : ''}
                    </span>
                    {/* Scaled down so three pills still make one row on a 360 px phone. */}
                    {(sprint || circuitTraitIds(traitCircuit).length > 0) && (
                      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', zoom: 0.85 }}>
                        {sprint && <Pill tone="dusk">SPRINT WEEKEND</Pill>}
                        <TraitPills circuitId={traitCircuit} />
                      </span>
                    )}
                    <span style={{ ...HEADLINE, fontSize: 32 }}>{circuitName}</span>
                    <ProgressStrip total={total} done={saved.raceIndex} />
                    {stake?.line1 && <span style={{ ...LINE, color: 'var(--white)', fontVariantNumeric: 'tabular-nums' }}>{stake.line1}</span>}
                    <span style={{ ...LINE, fontSize: 13, color: 'var(--lilac-dim)' }}>{stake?.line2}</span>
                    <KitButton variant="primary" size="lg" style={{ width: '100%' }} onClick={() => resumeSeason(saved)}>
                      <span>CONTINUE SEASON</span>
                      <SubLabel>{`Round ${saved.raceIndex + 1} of ${total}${saved.resultPending ? ' · result waiting' : ''}`}</SubLabel>
                    </KitButton>
                  </>
                ) : (
                  <>
                    <span style={HEADLINE}>{freshInstall ? 'FIRST CALL' : 'START YOUR CAREER'}</span>
                    <span style={{ ...LINE, marginBottom: 6 }}>
                      {freshInstall ? `Lap ${data.firstCall.startLap + 1}. Leading. Dying tyres.` : `${total}-race championship`}
                    </span>
                    <KitButton variant="primary" size="lg" style={{ width: '100%' }}
                      onClick={freshInstall ? () => startFirstCall('launch') : startNewSeason}>
                      {freshInstall ? 'MAKE THE CALL' : 'NEW SEASON'}
                    </KitButton>
                  </>
                )}
              </div>
            </>
          )}
        </motion.div>

        <motion.div {...next()} style={{ flexShrink: 0 }}>
          <DailyCard compact />
        </motion.div>

        {rivals && (rivals.ahead || rivals.behind) && (
          <motion.div {...next()} aria-label="Championship rivals" role="group" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0 }}>
            {rivals.ahead && <Rival rival={rivals.ahead} side="ahead" />}
            {rivals.behind && <Rival rival={rivals.behind} side="behind" />}
          </motion.div>
        )}

        {/* Tiles */}
        <motion.div {...next()} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flexShrink: 0 }}>
          <KitButton variant="secondary" size="sm" style={TILE} onClick={viewScenarios}>SCENARIOS</KitButton>
          <KitButton variant="secondary" size="sm" style={TILE} onClick={viewGrid}>GARAGE</KitButton>
          <KitButton variant="secondary" size="sm" style={TILE} onClick={viewCareer}>
            <span>TROPHIES</span>
            <span style={{ display: 'block', fontFamily: 'var(--font-body)', fontStyle: 'normal', fontWeight: 800, fontSize: 11, color: 'var(--volt)', fontVariantNumeric: 'tabular-nums' }}>
              {earnedCount} / {BADGES.length}
            </span>
          </KitButton>
        </motion.div>

        {/* Secondary */}
        <motion.div {...next()} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flexShrink: 0 }}>
          {(saved || freshInstall) && (
            <KitButton variant="secondary" size="sm" display={false} style={TILE} onClick={onNewSeason}>
              {confirmNew
                ? <span>DISCARD AND START OVER?<SubLabel>Tap again to confirm</SubLabel></span>
                : 'NEW SEASON'}
            </KitButton>
          )}
          <KitButton variant="secondary" size="sm" display={false} style={TILE} onClick={viewHowToPlay}>HOW TO PLAY</KitButton>
        </motion.div>
      </div>

      <motion.div {...next()} style={{ textAlign: 'center', paddingBottom: 12, fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--lilac-dim)' }}>
        PIT WALL · v{__APP_VERSION__}
      </motion.div>
    </ScreenFrame>
  )
}
