# Pit Wall roadmap: "Could you have made a better call?"

**Written:** 2026-12-23, from the external review of the game overview PDF
(`docs/review/Pit-Wall-game-overview.pdf`). **Status:** approved 2026-12-23 with Veet's calls in §7;
What If moved up to Step 4. Step 1 in progress.

The review's core diagnosis, which this roadmap adopts:

1. **Product:** players need a reason to care and come back.
2. **Distribution:** people who have never heard of Pit Wall need a reason to install it.

The review proposes about 40% of the effort on product and 60% on distribution for the next two
months, and one positioning line to steer everything: **"Could you have made a better call?"**
Every step below is checked against that line.

---

## 1. How to use this document

- Work goes **one step at a time, top to bottom**. Each step is one release (or one store
  update) that can be reviewed, tested and shipped on its own.
- Every app release follows the usual loop: spec → plan → build in small reviewed tasks →
  final review → **phone pass** → Veet uploads or approves the Play submission.
- Store and website steps run in parallel with app work, because they don't touch the app.
- Marketing steps are **Veet's to publish**. Claude prepares drafts, clips and assets; it never
  posts on Veet's behalf.
- Dates are targets, not promises. Play review can take up to 7 days, and submitting a new
  version restarts a review already in progress, so store changes are batched with releases.
- Tick a step off here when it ships, with the version and date.

---

## 2. What already exists (so we extend, not rebuild)

The review was written from the PDF, so it couldn't see the code. Several of its "new" features
are partly built:

| Review recommendation | What the code already has | So the work is |
|---|---|---|
| What If as the hero feature | Debrief judges each call; **TRY ANOTHER PLAN** opens the What-If panel, which re-runs the race with an edited plan across several futures ("better in N", median and range) | Presentation and replay, not new simulation |
| Decision quality vs outcome | The multi-future evaluation already exists in the What-If panel | Use it to label calls ("good call, unlucky outcome") |
| Driver personalities | All 20 drivers have an archetype (rain master, tyre whisperer, qualifying specialist, aggressive overtaker...), bio and backstory, backed by facets in the sim | Surface them in races, radio and career |
| Rivalries | `rivalries.json` has written driver rivalries, but they only appear in grid stats | Make one rival persistent and visible |
| Race engineer radio | 15+ radio categories (cliff, gap closing, rain, pit entry...) | More variety and context, plus a few new moments |
| Daily challenge | Exists, deterministic from the date, inside Jump In | Redesign, shorten, promote, share |
| Challenge a Friend | MAKE A START saves a race moment as a code; MY STARTS imports a friend's code | Rename, add links, a web page and better sharing |
| Career headlines | One summary line per result (e.g. "Charged through the field to take P1", currently wrong after a pole win) | Fix, then expand into headlines and share cards |
| Next Decision speed | **Doesn't exist** (only an engine fast-forward used by scenarios) | New |
| 60-second first challenge | Scenario engine exists | New flow, reusing scenarios and What If |

---

## 3. The steps

### Phase 0 — Clean up before anyone new looks (week 1)

#### Step 1 · Release 2.3 "Clean Lap" (app)

Fix what the review PDF's screenshots exposed, before any marketing sends people to the game.

- Tower shows gaps like "+-7.0" and keeps you at P1 while your car is in the pit lane.
- Badge pop-ups never dismiss: six stack over the first-win result screen and cover the buttons.
  Queue them, auto-dismiss, keep them out of the button area.
- Result line "Charged through the field to take P1" after leading from pole.
- Radio "0.2 tenths to close" while leading by 14 s.
- Scenario goal "FINISH P1 OR BETTER".
- Settings shows "Cloud save · Coming soon" and "Privacy policy · Coming soon" (check on the
  phone; the store listing says cloud save shipped in 1.3).
- Rename the team **"Halcyon F1"**: our own listing notes say "F1" is a trademark to keep out.

*Done when:* all seven fixed with tests; phone pass on a real race; no screenshot in the review
PDF still shows a bug.

#### Step 2 · Store listing, wave 1 (store, ships with 2.3)

Only claims that are true **today** (lesson: every line of copy must be true).

- **Title:** "Pit Wall: Racing Strategy" (25 of 30 characters). Keeps the brand, says the genre.
  *(Veet's call, §7.)* Avoid "Formula" in the name: it sits too close to the trademark.
- **Short description:** test "Master pit stops, outsmart rivals and win races. Offline. No ads."
  (65 characters; every claim is true now).
- **Full description:** reorder around the hook ("Your tyres are fading. Rain is coming...").
  Put "No ads. No purchases. No tracking." near the top. Mention the daily challenge, What If
  ("try another plan") and sharing a race with a friend, since all three exist.
- **Screenshots:** 8 new ones, each a real gameplay screen under a large headline readable at
  thumbnail size. Wave 1 uses only screens that exist:
  1. YOU CALL THE RACE
  2. BOX NOW OR STAY OUT?
  3. WHAT IF YOU HAD PITTED EARLIER?
  4. RAIN CHANGES EVERYTHING
  5. BEAT TODAY'S CHALLENGE
  6. BUILD A CHAMPIONSHIP TEAM
  7. RACE YOUR FRIEND'S RACE
  8. PLAY OFFLINE. NO ADS.

  Claude builds them with the capture pipeline used for the review PDF.
- **Icon:** the review read the current icon (three rising bars) as a finance or analytics app.
  Claude drafts 3 concepts, leading with a top-down yellow car on indigo; Veet picks.
- **Category:** the review saw "Racing"; `listing-copy.md` argues for Strategy. Check in Console
  and settle it.
- **Website field:** point it at the landing page once Step 8 ships; until then keep the
  privacy page.

*Done when:* the new listing is live. Record the before-and-after 28-day numbers (impressions,
listing visitors, installs, conversion).

#### Step 3 · Measurement baseline (Veet + Claude, week 1)

- Snapshot Play Console now: impressions, visitors, installs, conversion, search terms, sources,
  crashes. Repeat every Monday in a small table in `docs/store/metrics.md`.
- One Play link with UTM parameters per channel (Reddit, Instagram, YouTube, LinkedIn,
  WhatsApp, creators), so Console can show which channel works.

### Phase 1 — The hero feature, the first minute and the waiting (weeks 2–5)

#### Step 4 · Release 2.4 "What If" (app)

Turn the existing What-If panel into the hero moment.

- The debrief leads with **"The call that mattered"**: the decision with the biggest swing, and
  a small table (your call vs the alternatives, finish and gap).
- **Decision quality vs outcome:** judge a call across the futures the game already simulates,
  separately from what happened in this race: "Good decision, unlucky outcome: staying out was
  the stronger choice on that forecast; the shower cost you three places."
- **Replay from lap N:** watch your race and the alternative side by side (yellow and cyan on
  the lap chart and track), then take control from that lap.

- **Pit projection by difficulty** (Veet, 2026-12-23): on Pro the pit panel no longer shows the
  recovery estimate ("recovers to ~P1 by lap 35"); Rookie keeps it.

*Done when:* every judged call shows decision quality and outcome separately; replay matches
the original race exactly up to the branch point (determinism test).

#### Step 5 · Release 2.5 "First Call" (app)

The review's top product change: show why Pit Wall is interesting inside 60 seconds. Builds on
Step 4's What If presentation.

- **First launch** goes straight to one hand-picked, genuinely simulated situation: Bengaluru,
  lap 46 of 56, leading on dying tyres, a rival on fresh softs 13.9 s back and closing by about
  1.7 s a lap. BOX wins by about 1.4 s; STAY OUT is caught on lap 55. (Amended by ruling R7:
  the situation first planned here, at lap 49, does not exist in the simulation.)
  STAY OUT or BOX? The remaining laps play in about 20–30 seconds, then the game shows the
  result **and the other future** (reusing What If).
- Then three doors: start your career, try another challenge, play today's Daily.
- **Home screen as a headquarters:** a primary card (new player: First Call; returning player:
  the next round and what's at stake), a Daily card, a rival strip, then secondary actions.
- The current first-race coach marks stay, for the first career race.

*Done when:* a new install reaches its first decision in under 60 seconds; existing saves are
untouched; phone pass.

#### Step 6 · Release 2.6 "Next Decision" (app)

Answers the PDF's own question on decision density: not more decisions, less waiting.

- A **▶▶ NEXT** speed that runs fast until something worth a decision happens, then drops to
  1× (or pauses, as a setting). Triggers:
  - your tyres approach the cliff
  - a pit window opens or a rival pits near you
  - the safety-car chance jumps, or a safety car appears
  - the forecast changes meaningfully
  - a car is about to catch you, or you are about to catch one
  - a driver radio request
  - a failure or penalty
- UI-layer only: it decides how often to call the engine, so no engine change and no new
  random draws.

*Done when:* every trigger has a test; a full race on NEXT takes a fraction of the time with
every key decision still shown; phone pass.

### Phase 2 — Make every race an invitation (weeks 5–8)

#### Step 7 · Release 2.7 "Daily Call" (app)

- Identity: **DAILY CALL #N**, a short situation (60–120 seconds), on the home screen.
- Everyone gets the same race that day: identical car, no career upgrades.
- First attempt counts; practice is unlimited.
- After finishing: position, places gained, a **strategy score**, and a comparison against three
  reference strategies the game simulates itself (basic, aggressive, conservative). All offline.
- Share text with a small emoji result grid. No streaks, no rewards for showing up (standing
  ruling).
- No real-player percentiles: that needs a server (standing "no server leaderboards" ruling).

*Done when:* the same date gives the same Daily on every device; reference strategies are
deterministic and tested; share text fits WhatsApp.

#### Step 8 · Release 2.8 "Challenge a Friend" + landing page (app + web)

- **Rename:**
  - MAKE A START → CHALLENGE A FRIEND
  - MY STARTS → MY CHALLENGES
  - IMPORT → PLAY A CHALLENGE
  - TRY ANOTHER PLAN → TRY A DIFFERENT STRATEGY
- **Share message:** "Can you beat me? I took over in P14 with 12 laps left and finished P3.
  Same car. Same weather. Same race." It carries a link plus the code as a fallback.
- **The link** opens a small page on the existing GitHub Pages site showing the challenge, a
  Google Play button and the code. With Android App Links set up, it opens the game directly
  when Pit Wall is installed. *(Needs `assetlinks.json` at the github.io root, which may mean a
  user-site repo; verify first.)*
- **Better share cards:** the race headline, the situation, the result and the Play link.
- **Landing page:** a hero race moment, the Play button, screenshots, privacy. Plus the big
  opportunity the review spotted: **a strategy puzzle playable in the browser**. Pit Wall's
  engine is pure TypeScript and already runs in a browser, so the puzzle can be the real
  simulation, not a mock-up.
- Stretch: pass the challenge code through the Play install referrer, so it survives the install.

*Done when:* a link sent on WhatsApp opens the right race on a phone with the game installed,
and the web page on a phone without it.

### Phase 3 — Make people care (weeks 8–10)

#### Step 9 · Release 2.9 "Rivals and Radio" (app)

- **A persistent rival** each season, drawn from the written rivalries or the nearest
  championship threat. A rival card shows head-to-head and the points gap; the engineer
  mentions them in races.
- **Radio:** more variants and context (e.g. "He's taken eight tenths out of us in two laps",
  "That's worked. We're ahead", "Hold this and the title is ours"), plus first-win and title
  moments. Template-based; no LLM.
- **Headlines** after every race, also used on share cards: "VOSS WINS AFTER A PERFECTLY TIMED
  UNDERCUT".
- **Archetypes in view:** show each driver's archetype where you choose and race them.

*Done when:* a season produces a rival story you can follow; no radio line repeats twice in one
race; headlines are always true to the race (tested against race facts).

### Phase 4 — A longer career (weeks 10–12)

#### Step 10 · Release 3.0 "The Winter" (app, balance)

- Upgrade erosion stays, but becomes **a choice**: at season end, pay development points to
  protect what matters most, instead of losing tiers automatically.
- **Specialisation** at the top tier, e.g.:
  - aero: straight-line efficiency, high downforce, or dirty-air tolerance
  - driver: tyre management, wet weather, overtaking, or qualifying

  This gives teams an identity and lengthens the career. Maxing everything costs 275 points;
  a winning season earns about 160, so the current horizon is under two seasons.
- Balance lives in `upgrades.json`, measured against the usual gates.
- *Framing (Veet, 2026-12-23):* present it as **new regulations** each winter. This is framing
  for the erosion choice only; the simulation's rules don't change between seasons, so the
  2026-10-16 ruling against real rule changes still stands.

*Done when:* balance gates pass; a 5-season Monte-Carlo career shows a longer, still-winnable
horizon.

---

## 4. Distribution track (runs alongside, from week 1)

Veet publishes; Claude prepares the posts, clips and assets.

| When | Channel | What | Prepared by Claude |
|---|---|---|---|
| Week 1–2 | Reddit | One honest maker post ("I got tired of arguing with pit strategies, so I built a game to find out if I'd do better") with a short clip of a real decision. Check each subreddit's self-promotion rules first. | Post drafts per subreddit; a 20–30 s gameplay clip |
| Week 2 on | Instagram Reels / YouTube Shorts, on a separate Pit Wall account | 3–4 a week: "Box or stay out?" in 20 seconds (situation, countdown, outcome, Play link) | Scripts, hooks, screen recordings from the real sim. The deterministic engine lets us run "I simulated 100 races" experiments for content. |
| Week 3 on | Fan communities | A small competition: 20 people, one challenge code, same race | The challenge, the rules, a results card |
| After Step 8 | Small motorsport creators (5k–100k followers) | Offer each one their own challenge for their audience | Outreach note and a custom challenge per creator |
| Any time | LinkedIn | The maker story (Veet's choice how much to share) | A draft post with architecture and gameplay |
| Season start | Race-weekend series | Friday dilemma, Sunday challenge, Monday "what would have happened", using fictional teams and circuits | A weekly content kit |

Brand rule for all marketing copy: fictional teams, drivers and circuits; no trademarked names
in store assets.

---

## 5. Measurement without tracking

The no-tracking promise stays.

- **Play Console** is the main instrument (Step 3), with UTM links per channel.
- **Observed playtests:** 10–15 people, watched in person or on a call, after Step 5. At this
  scale, watching beats percentages.
- **Optional on-device Playtest Report** (small, after Step 6): a summary the player can choose
  to share through the share sheet. It never leaves the phone otherwise. Contents: time to first
  decision, races started and finished, overrides, replays, Daily attempts, use of NEXT/4×,
  challenges shared.

Working targets (internal, not benchmarks):

| Metric | Target |
|---|---:|
| First challenge completed | 85% |
| First full race completed | 70% |
| Starts a second race | 60% |
| Back next day | 30% |
| Back after 7 days | 12% |
| Store conversion | 25% |

Aspirational milestone: **1,000 installs and 100 genuinely engaged players**.

---

## 6. Not doing (and why)

| Item | Why |
|---|---|
| Running both cars, practice sessions, driver market, team orders, the mid-race planner | Ruled out earlier by Veet |
| Rule changes between seasons | Ruled out 2026-10-16 (see Step 10 framing) |
| Streaks, daily rewards, idle cash collection | Dark patterns; against the game's promise |
| Server leaderboards, real-player percentiles, real-time multiplayer | Need a server and a crowd; challenges and the Daily are async and offline instead |
| Ads, purchases, usage analytics | They're the game's selling point |
| Real teams, drivers or circuits; "F1"/"Formula" in names | Licensing and trademark risk |
| LLM commentary | Cost, latency, needs a connection |
| More circuits or compounds, 3D racing, complex car setup | Not where the gaps are |
| Tablet/landscape, translations | Ruled out 2026-10-23 |
| Community-made scenarios, highlight videos, team customisation | Later, if the growth steps work |

---

## 7. Veet's calls (answered 2026-12-23)

1. **Title:** yes, rename to "Pit Wall: Racing Strategy". (Step 2)
2. **Icon:** yes, draft concepts starting from a top-down yellow car. (Step 2)
3. **Halcyon F1:** Claude proposes new names. (Step 1) Veet chose **Halcyon Racing Works**,
   shipped in 2.3 (display name only; id `halcyon` unchanged).
4. **The Winter framing:** "new regulations" is fine. (Step 10)
5. **Pit projection on Pro:** yes, hide the recovery estimate. (Step 4)
6. **Landing page and links on `veetrag.github.io`:** yes. (Step 8)
7. **Order:** bring What If earlier. It is now Step 4, before First Call, which reuses it.
8. **Marketing voice:** use very little of the maker story.

## 8. Progress

| Step | What | Status |
|---|---|---|
| 1 | 2.3 Clean Lap | sent to Play production review 2026-12-23 (versionCode 16); superseded in review by 2.4 on 2026-12-25 (Veet's call), so 2.3 ships inside 2.4 |
| 2 | Store listing wave 1 | sent to Play review 2026-12-23 with 2.3, review restarted 2026-12-25 with 2.4: title, descriptions, helmet icon, feature graphic, 8 screenshots, category Strategy |
| 3 | Measurement baseline | baseline snapshot 2026-12-23 (funnel, sources, search terms, countries, crashes, ratings) + campaign links in `docs/store/metrics.md`; weekly Monday rows ongoing |
| 4 | 2.4 What If | merged 2026-12-25; live on Play (versionCode 17) by 2026-12-29 |
| 5 | 2.5 First Call | merged 2026-12-29; on-device check passed (BOX path, 0.4 s tap-to-playout, 95th pct frame 10 ms); sent to Play production review 2026-12-29 (versionCode 18, full rollout) |
| 6 | 2.6 Next Decision | not started |
| 7 | 2.7 Daily Call | not started |
| 8 | 2.8 Challenge a Friend + landing page | not started |
| 9 | 2.9 Rivals and Radio | not started |
| 10 | 3.0 The Winter | not started |
