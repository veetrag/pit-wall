# Store listing — wave 1 (ships with 2.3)

**Status:** applied in Play Console and sent for review with 2.3 on 2026-12-23. Source: `docs/ROADMAP.md` Step 2,
from the 2026-12-23 external review. Every line below is true of the 2.3 build; nothing describes
a feature that hasn't shipped. Older sections below are kept as history.

**Positioning line:** "Could you have made a better call?"

### Title (Veet approved 2026-12-23)

```
Pit Wall: Racing Strategy
```
25 / 30. Keeps the brand and says the genre. No "F1" or "Formula" (trademark).

### Short description

```
Master pit stops, outsmart rivals and win races. Offline. No ads.
```
65 / 80. Replaces the live "Call the pit stops, pick the tyres, win the race from the pit wall."
It keeps "pit stops" and adds the two things the review found buried: offline, no ads. Compare the
28-day numbers before and after (see `docs/store/metrics.md`); experiments need ~8,000+ install
clicks, which Pit Wall won't reach.

### Full description

```
Your tyres are fading. Rain is coming. Your closest rival has just pitted.

Do you cover the stop, stay out, or gamble on the weather?

Pit Wall is a motorsport strategy game. You never drive: you are the strategist on the pit wall, and the race is decided by the calls you make.

── MAKE THE CALL ──

• PIT NOW: see where you would rejoin, and who is around you, before you commit
• TYRES: soft, medium, hard, intermediate and wet
• PACE: push for lap time and pay in tyre life, or save and stretch the stint

That is the whole control surface. It is small on purpose, and every call changes the race.

── A RACE THAT IS NEVER SCRIPTED ──

Every race runs on a sector-by-sector simulation. The undercut works because fresh tyres are genuinely faster, not because the game decided you deserved it. Tyres warm up and wear out, rubber builds on the racing line, DRS trains form, and safety cars, virtual safety cars and red flags arrive when the race produces them.

── DISCOVER WHAT COULD HAVE BEEN ──

After the flag, the debrief judges your calls. Try another plan and the game reruns the race across eight simulated futures: would an earlier stop, or a different tyre, have won it?

── TODAY'S CHALLENGE ──

A new race situation every day, the same for everyone. Take over mid-race and hit the target.

── RACE YOUR FRIEND'S RACE ──

Save any moment of a race as a code and send it. Your friend takes over in exactly the same spot, with the same car and the same weather. Can they beat you?

── A CAREER, NOT A DEMO ──

Fourteen circuits, ten fictional teams and twenty drivers. Qualify for your grid slot, then race a twelve-round season. Development points buy upgrades for your car and your driver, and your rivals develop too.

The top of your car is rented, not owned: the final tier of each upgrade erodes over the winter, and only a championship pays enough to hold all of it. Fifteen badges record what you actually did, from a wet win to a win from P10.

Also: handcrafted scenarios and classic races to jump straight into, sprint weekends, Rookie and Pro difficulty, high-contrast tyre colours, larger text and reduced motion.

── WHAT IT DOESN'T DO ──

No ads. No in-app purchases. No usage tracking. Nothing to buy, ever.

The whole game runs on your phone and plays fully offline. Sign in to Play Games and your career is backed up; stay signed out and everything works the same, minus the backup.
```
2412 / 4,000 characters.

Changes from the 1.3 text: opens on the dilemma instead of the premise; adds What If (TRY ANOTHER
PLAN, 8 futures), the Daily, and shared starts, which all exist but weren't mentioned; keeps the
"rented summit" career paragraph, which heads off "the game took my upgrades" reviews.

### Screenshots (8, 1080×1920, in this order)

`docs/store/assets/wave1/screenshots/`, captured on the 2.3 build and composed with
`docs/store/assets/wave1/compose.html` (headline, then the real screen in a phone frame).

| # | Headline | Screen |
|---|---|---|
| 01 | YOU CALL THE RACE | Race, L15, full timing tower |
| 02 | BOX NOW OR STAY OUT? | Pit panel: rejoin P3, out-lap costs |
| 03 | WHAT IF YOU HAD PITTED… | Debrief: L22 on Hards, P1 in 7 of 8 futures |
| 04 | RAIN CHANGES EVERYTHING | Monsoon Bay, wet, Inters vs Wets |
| 05 | BEAT TODAY'S CHALLENGE | Daily card |
| 06 | BUILD A CHAMPIONSHIP TEAM | The Factory |
| 07 | RACE YOUR FRIEND'S RACE | Make a Start sheet with share code |
| 08 | PLAY OFFLINE. NO ADS. | Team picker car art |

### Icon: B, the helmet (Veet, 2026-12-23)

Upload `docs/store/assets/wave1/icon-concepts/B-helmet.png` (512×512, no alpha) as the Play icon.
The app's launcher icon matches it from 2.3 (adaptive foreground inside the safe zone, background
`#120E2B`). The other two concepts stay in the folder for reference.

### Category: Strategy (Veet, 2026-12-23)

Move from Racing to **Strategy** in Console → Store settings. It's the honest shelf for a game with
no driving, and it's reversible.

---

# Play Store listing — 1.2 (versionCode 3)

**Status:** final. Every field below is decided and ready to paste into the
console. Alternatives have been cut rather than left open — where a judgement
was close, the reasoning is in a note so you can overrule it with the argument
in front of you.

**Play's limits:** title ≤ 30 chars, short description ≤ 80, full description
≤ 4000, release notes ≤ 500 per language.

---

## Title

```
Pit Wall: Race Strategy
```
23 / 30 characters.

**Trademark, and it is not a formality.** "F1" and "Formula 1" are registered
trademarks of Formula One Licensing BV and are enforced aggressively, including
against listings that only use them as search terms. Keep them out of the title,
the short description, the full description and the graphics. The game's teams,
drivers and circuits are all fictional, which is exactly what keeps it safe.
"Race strategy" and "open-wheel" carry the meaning with none of the exposure.

---

## Short description

**Live on Play (checked 2026-12-05; last edited in Console 2026-10-23):**

```
Call the pit stops, pick the tyres, win the race from the pit wall.
```
67 / 80 characters. This was changed in Play Console and differs from the line this file
used to record ("You don't drive. You make the calls that win the race."). It already carries
search words (pit stops, tyres, race, pit wall), so 2.2 left it alone.

**Proposed alternative (not applied; Veet's call):**

```
Motorsport strategy game. You don't drive: you make the calls that win the race.
```
80 / 80 characters. It adds "motorsport strategy game" (genre words people search for) and says
up front that this is not a driving game. It loses "pit stops" and "tyres". Play's search reads
the short description, and 644 impressions turned into only 24 listing visits in 28 days, so it
may be worth an A/B test with a store listing experiment rather than a straight swap.

---

## Full description

```
You are not the driver. You are the strategist on the pit wall, and the race is
decided by what you call.

Tyres go off. Weather turns. A rival dives into the pits and suddenly you have
fourteen seconds to decide whether to cover them or hold track position. Pit
Wall is a race-strategy game about reading a race in progress and making a small
number of decisions that actually matter.

── THE RACE ──

Every race runs on a sector-by-sector simulation. Nothing is scripted. The
undercut works because fresh tyres are genuinely faster, not because the game
decided you deserved it. When you lose a position on the exit of a pit stop, you
can trace exactly why.

Watch it unfold on a live timing tower, with the gaps ticking in real time and
the tyre wear gauge shifting from teal to amber to red as the cliff approaches.

── THE CALLS ──

• PIT NOW — with a projection showing where you would rejoin before you commit
• COMPOUND — soft, medium, hard, and the wet tyres when the sky opens
• PACE — push for lap time and pay in tyre life, or save and hope the window holds

That is the whole control surface. It is small on purpose. Every one of them
changes the race.

── QUALIFYING ──

Grid position is earned. Choose how hard to attack your lap: conserve and bank a
safe time, or push and risk a scrappy one. Starting at the front is worth real
time, not just a better view.

── A CAREER, NOT A DEMO ──

Twelve races a season, then a winter. Development points buy upgrades across the
car and your driver. Your rivals develop too, and the champion's rivals develop
hardest — hold on to a title and the grid comes after you.

The top of your car is rented, not owned: the final tier of each upgrade erodes
over the winter, and only a championship pays enough to hold all of it. Finish
on the podium and you fund next year. Finish fourth and you choose what to let
go. Your stats and your seat carry over, and unspent points bank rather than
expire.

Fifteen badges track what you actually did: a wet win, a win from P10, a season
without a single retirement.

── AND WHAT IT DOESN'T DO ──

No ads. No in-app purchases. No usage tracking. Nothing to buy, ever.

The whole game runs on your device — the simulation, your season, your career.
Sign in to Play Games and your career is backed up and your achievements
unlock; stay signed out and everything works exactly the same, minus the
backup. It plays identically on a plane.
```

2,425 characters, comfortably inside 4,000.

**On the closing section, rewritten for 1.3.** The 1.2 version said "Pit Wall
makes no network requests at all — it does not even request permission to use
the internet." Cloud save made that false, and it had to go: a listing claim
that a sceptical reader can disprove from the permissions list on the same
page is worse than no claim at all.

What survives is what is still true and still unusual — no ads, nothing to
buy, no usage tracking — plus the thing that replaces the old promise: the
game is whole without signing in. That is the honest version of "works on a
plane", and it is a real differentiator against games that open to a login
wall.

**On the career paragraph.** It changed for 1.2 and the change is deliberate:
the erosion economy is the most likely thing to generate a confused one-star
review ("the game took my upgrades"). Saying plainly that the summit is rented
and the podium pays for it turns a perceived bug into the stated premise.

---

## What's new — 2.5

New to Pit Wall? Your first launch now opens on one race-deciding call: lap 46 of 56 at Bengaluru, and you're leading. Stay out or box? Watch it play out, see the other future side by side, then watch both. The home screen now leads with what's next, today's Daily and your championship neighbours. Already have a season or career? You won't be sent into it; find First Call in Scenarios.

388 / 500 characters.

---

## What's new — 2.4

What if you'd boxed a lap earlier? After each race the debrief now leads with the call that mattered most, and judges it on the forecast you had, separately from luck. Watch a replay of your race against the same race with the other call, then take control from that lap and try it yourself. On Pro, the pit panel no longer shows the recovery estimate.

352 / 500 characters.

---

## What's new — 2.3

A cleaner race, and a new icon. Backing out of race setup mid-season no longer ends your season. While you're in the pit lane the timing tower now shows the real order, with no more "+-" gaps. Badge pop-ups combine into one and clear after a few seconds. Race headlines and radio calls now match what actually happened, and win goals read WIN THE RACE. Settings shows that cloud save is on and links to the privacy policy.

422 / 500 characters.

---

## What's new — 2.2

A smoother first race. The lap counter is no longer hidden on smaller phones: the safety-car meter now sits on the track map. Team select opens on a team, and qualifying starts you on the right tyre for the conditions. Share cards now say where to find Pit Wall. After a podium, the game may ask once for a rating; it really helps a small game get found.

---

## What's new — 2.1

Tyres have a temperature. Fresh slicks leave the pits cold; the pit panel prices each out-lap. Hards take longer to switch on — on cool tracks they may never reach the window. Push on a hot track and they overheat, wearing faster. Softs and mediums can grain after a safety car. The tyre meter shows COLD / IN WINDOW / HOT. DRS trains: smoother brackets, truer pit note. Scenarios and shared starts no longer replay old radio calls. Dailies and shared starts made before 2.1 may play out differently.

499 / 500 characters (the dash counts as one).

---

## What's new — 2.0

Deeper race strategy. Rubber lays down on the track as the race runs, and rain washes it away: watch TRACK GRIP. DRS opens passing chances, and slow cars build DRS trains. A safety-car meter shows the chance and why. Both cars pitting? BOX BUSY, one waits. Stewards now punish track limits and unsafe releases: serve the time at your stop, or take it at the flag.

---

## What's new — 1.3

```
Your career now follows you. Sign in to Play Games and it is backed up, so a
new phone picks up where the old one left off.

Eight achievements for the races worth remembering: a wet win, a win from the
back, a one-stop victory, a championship.

Crash reporting, so the ones that slip through get fixed rather than guessed
at. Nothing else is tracked.
```
351 / 500 characters, counted with newlines — as Play counts them.

---

## What's new — 1.2

```
Qualifying is here. Attack your lap or bank a safe one — grid position is now
earned, not assigned.

A full career: twelve races a season, upgrades for the car and your driver,
rivals who develop over the winter, and fifteen badges for the races worth
remembering.

Winning pays. The top tier of your car erodes each winter, and a championship
is what funds holding on to it.

The game's typefaces now ship inside the app, so it looks right offline.
```
449 / 500 characters, counted with newlines — which is how Play counts them.

The font line is last and stated as a feature rather than an apology. It is
worth including because anyone who installed 1.1 saw the wrong typeface
throughout and will notice.

---

## Category and tags

**Games → Strategy.** Simulation and Sports both describe the subject, but
Strategy describes the player. Someone browsing Sports wants to play the sport;
this game refuses to let them.

Tags: strategy, simulation, racing, management, single player, offline.

---

## Screenshots — shot list

Play requires at least 2 phone screenshots; supply all 8, strongest first,
because the first three are what appear before a scroll.

1. **Race HUD mid-race** — timing tower, tyre gauge in amber, gaps ticking.
   This is the game; it earns the first slot.
2. **Pit panel with the projection overlay open** — the centrepiece decision,
   showing where you would rejoin.
3. **Qualifying, attack choice on screen.**
4. **Race result with a badge toast landing**, if you can catch one.
5. **Championship standings** at the end of a season, with the championship
   bonus row visible.
6. **Development screen** — upgrades against rival development.
7. **Career record and the trophy case.**
8. **Main menu** — least informative, but it sets the tone.

**Shoot these on 1.2.** Screenshots taken before the font fix show the system
fallback typeface rather than the game's own, and screenshots taken before this
release have no qualifying, career or badges to show.

## Feature graphic — 1024 × 500

Dark ground, the teal accent, the circuit outline from the menu, the title. No
screenshot inside it: it gets scaled down hard and a shrunken HUD reads as
noise.

---

## Still outstanding before this can go live

- Privacy policy hosted at a public URL — Play requires a reachable link, and
  the drafted text in `privacy-policy.md` is not yet anywhere.
- Data safety form — answers drafted in `data-safety.md`.
- Content rating questionnaire — answers drafted in `content-rating.md`.
- Screenshots and the feature graphic, per the shot list above.
