# Store metrics (Roadmap Step 3)

One row per Monday, from Play Console, last 28 days. The point is the before/after around
each change, not the absolute numbers.

**Read with care:** at this volume one install moves conversion by 3 to 20 points. Treat a
single week as noise; look for a direction held over three or more rows, or wait for 100+
listing visitors before calling a listing change good or bad.

## Weekly funnel

| Snapshot | Console window | Impressions | Listing visitors | Install clicks | Click-through | Acquisitions | First opens | Active devices | Rating | Change in that window |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| 2026-12-05 | to Dec 4 | 644 | 24 | 8 | 33% | 6 | 4 | 8 | none | 2.1 live since Nov 16 |
| 2026-12-23 | Nov 23 to Dec 20 | 945 | 31 | 5 | 16% | 7 | 2 | 5 | none | 2.2 First Lap live Dec 14 |
| 2026-12-28 | | | | | | | | | | 2.3 + listing wave 1 (if live) |

Column sources, so every row means the same thing:

| Column | Where in Console |
|---|---|
| Impressions | Grow users → Reach → Device impressions |
| Listing visitors | Store presence → Store listings → "Your performance on Play" → Visitors |
| Install clicks | same panel → Unique user install clicks |
| Click-through | same panel → Click-through rate (install clicks ÷ visitors) |
| Acquisitions | Grow users → Acquire → Device acquisitions (all Play sources, not only the listing) |
| First opens, active devices | Grow users → Activate / Engage |
| Rating | Quality → Ratings → Average rating (last 28 days) |

The Store listings panel lags about three days (its window ended Dec 20 on Dec 23). The
"Default store listing" row below it uses a different window, so don't mix the two.

## Snapshot detail, 2026-12-23

Taken the day 2.3 and listing wave 1 went into review, so this is the "before" for wave 1.

- **Traffic sources (visitors):** Google Play explore 26 (+13%), ads and referrals 5 (+67%).
  No visitors came from Play search in a quantity Console will show.
- **Search terms:** all 26 search visitors are grouped as "Other" (below Google's privacy
  threshold). No terms to read yet.
- **UTM sources:** 5 referral visitors: 3 "Other", 2 with no UTM source. The campaign links
  below have not been used yet.
- **Countries:** 23 countries; the largest are the United Kingdom 4, Brazil 3, Germany 2 and
  South Korea 2. No market dominates.
- **Crashes and ANRs:** no issues reported in the last 28 days (Nov 25 to Dec 23). Vitals
  rates show "data unavailable" (too few users). Console's one suggestion is R8 optimisation
  for memory (release 15).
- **Ratings and reviews:** 0 ratings, 0 reviews.
- **7-day retention:** data unavailable.
- **Store listing experiments:** none running (not enough traffic; see the Step 2 notes).

**Reading:** people are seeing the game more (+44% impressions, nearly all from Explore), but
the listing still opens for about 3% of them, and fewer of those tapped Install (5, from 8).
Only 2 of 7 new devices opened the game. With these counts none of it is a trend yet. Wave 1
attacks the first gap (icon, feature graphic and title decide whether an Explore card gets
tapped), so the row to watch is listing visitors ÷ impressions.

## Campaign links (one per channel)

Console groups referral visitors and installs by `utm_source` and `utm_campaign`, passed in
the `referrer` parameter. Read them under Store listings → Visitors → by "UTM source" or
"UTM campaign".

| Channel | Link |
|---|---|
| Reddit | https://play.google.com/store/apps/details?id=com.veetrag.pitwall&referrer=utm_source%3Dreddit%26utm_medium%3Dsocial%26utm_campaign%3Dlaunch |
| Instagram | https://play.google.com/store/apps/details?id=com.veetrag.pitwall&referrer=utm_source%3Dinstagram%26utm_medium%3Dsocial%26utm_campaign%3Dlaunch |
| YouTube | https://play.google.com/store/apps/details?id=com.veetrag.pitwall&referrer=utm_source%3Dyoutube%26utm_medium%3Dsocial%26utm_campaign%3Dlaunch |
| LinkedIn | https://play.google.com/store/apps/details?id=com.veetrag.pitwall&referrer=utm_source%3Dlinkedin%26utm_medium%3Dsocial%26utm_campaign%3Dlaunch |
| WhatsApp | https://play.google.com/store/apps/details?id=com.veetrag.pitwall&referrer=utm_source%3Dwhatsapp%26utm_medium%3Dmessage%26utm_campaign%3Dlaunch |
| Creators | https://play.google.com/store/apps/details?id=com.veetrag.pitwall&referrer=utm_source%3Dcreator%26utm_medium%3Dpartner%26utm_campaign%3D<creator-name> |
| Landing page | https://play.google.com/store/apps/details?id=com.veetrag.pitwall&referrer=utm_source%3Dwebsite%26utm_medium%3Dweb%26utm_campaign%3Dlanding |
