# Kisero.org

A responsive sailing log for KISERO, a Beneteau First 27 SE sailing out of Puerto Banús, Spain. The site includes boat status, season summaries, a trip list, and detailed trip pages.

## Files

- `index.html` — boat status and sailing log
- `trip.html` — existing detailed sample trip page
- `logbook.html` — API-backed public exact-track logbook (classic, default)
- `logbook-v2.html` — optional sail-plan map, timeline, chart and wind matrix
- `assets/trip-data.js` — shared trip loader and statistics for both logbooks
- `assets/sail-plan.js` — sail-plan validation, configuration lookup and analysis
- `assets/sail-plans/{tripId}.json` — published sail configuration changes
- `styles.css` — legacy responsive styling retained for reuse
- `favicon.svg` — browser icon
- `amplify.yml` — AWS Amplify Hosting configuration
- `assets/home-snapshot.js` — shared cache and browser fallback for the homepage
- `scripts/refresh-home-seed.mjs` — refreshes the public fallback during an Amplify build
- `site-deploy.zip` — `index.html`, `trip.html`, `styles.css`, and `favicon.svg`, retained for manual deployment or backup

## Publish with AWS Amplify Hosting

AWS Amplify is connected to this repository's `main` branch. Every push to `main` starts a build and deploys the site automatically. Amplify refreshes the bundled public homepage snapshot at build time and publishes the repository root. These settings are in `amplify.yml`.

Make and commit changes in your local clone, then push them to `main`. The Amplify GitHub App is scoped to `kisero/kisero.org` for this deployment.

Production is [kisero.org](https://kisero.org/), served by the Git-connected Amplify app.

## Local preview

Open `index.html` directly in a browser. The page has no build-time dependencies; the typefaces load from Google Fonts when a visitor is online and fall back to system fonts otherwise.

## Motion alarm

The hero's Alarm badge links to the live movement chart at `/#motion`.
`assets/alarm.js` loads the last 24 hours of actual events and subscribes to the
read-only AWS WebSocket feed. Reconnects refresh the chart history. The homepage shows the last confirmed Pi update time. The public motion timeline and recent activity list only show events recorded while armed; disarming closes any active movement segment and leaves subsequent time gray. Raw sensor events remain archived. Displayed on/off state is the
Pi's last confirmed setting; requested changes are shown as pending until applied.

`alarm.html` is unlinked and noindex. Its URL fragment must contain the private
control capability generated on the Pi; no secret is embedded in this repository.
The public page cannot arm/disarm. Keep the complete private link confidential.
The Pi implementation, AWS template, wiring and deployment instructions are in
`kisero/raspberry-pi-kisero`.

## Sustained sailing speed

The sailing table and logbook show **Avg / Sustained / Max SOG** in knots.
`assets/sailing-stats.js` derives sustained SOG from the original API GPS track,
before chart aggregation: take every overlapping sequence of three adjacent
readings, require exactly 15 seconds between each pair, average their SOGs, and
choose the highest unrounded mean. Round only for display to one decimal.
Three readings at t, t+15 and t+30 span 30 seconds between first and last.
Invalid/missing samples, duplicate timestamps and longer gaps break a sequence;
fewer than three valid consecutive readings yields an em dash. Average and
instantaneous maximum retain their existing definitions. The calculation applies
to existing and future trips without rewriting archived logs or changing the API.

## Languages, footer and sensor chart

Every HTML page includes the footer's GitHub links to the website and Raspberry
Pi repositories, plus an English / Español / Hrvatski / Slovenčina selector.
The choice persists in browser storage; `?lang=en|es|hr|sk` also sets the language
and works when storage is unavailable. Changing language preserves trip IDs and
private URL fragments. No translation service or new backend is used.

`assets/translations.js` contains the English source strings and all three
translations, including parameterised live messages. `assets/i18n.js` applies
these to text, chart SVGs, tooltips, page titles and accessibility labels,
including later live updates, without replacing interactive elements. Dates use
the selected locale; measurements use local decimal separators. Place names,
boat identifiers, GPS coordinates and standard nautical abbreviations retain
their original form. Add new user-facing copy to the catalog when editing pages.

The cabin chart supports pointer hover, touch and keyboard focus. Each position
selects the closest actual sample by timestamp and shows its date/time,
temperature and humidity, with a vertical guide and markers on both series.
Left/right arrows move between samples; Home/End select the first/last, Escape
hides the tooltip. It uses original samples, not interpolated measurements. Both cabin and wind charts show continuous lines with markers only for isolated
readings and the selected hover point, regardless of sample count. This keeps the weekly and monthly
trends legible while preserving recorded gaps.

The footer uses four flag buttons with accessible language names instead of a
select menu. Its GitHub text and links are 14px and share one desktop row with
the attribution and flags; smaller screens wrap naturally. The motion card lists
only the three latest events; its timeline still uses the full recent history.
The two status cards use the same desktop grid height so their bottom edges align.

The hero removes live wind and sea-temperature tiles. A compact right-aligned temperature/humidity badge sits immediately before the
moored and alarm badges and links to the cabin chart. The sensor freshness
report sits directly below all three badges, grouped together at the bottom right of the hero and links to the internet timeline. The boat name and description align to the upper left; smaller screens stack the identity above the telemetry. Its right-side boat button shows only
`Moored (location)` or `Sailing (location)` and opens the location map. The button uses the latest coarse GPS state from the public homepage
snapshot. The map uses the last recorded public trip endpoint.

## Internet timeline and compact telemetry

The freshness-report link scrolls to a 24-hour internet timeline matching the
combined width and outer edges of the two sensor cards above.
`assets/connectivity.js` uses the authenticated Pi heartbeat receipt history
included in `/v1/alarm` and its live WebSocket updates. Green means a successful
Pi→AWS contact within the 90-second grace period; red means no contact; gray
means no data, including time before monitoring began. Missing contact can also
mean the Pi is powered off. If the viewer loses its own live data feed, the
unobserved tail is unknown rather than fabricated as a Pi outage. No outage log
is shown. Backend storage and deployment live in `raspberry-pi-kisero`.

Temperature/humidity and movement cards share equal desktop heights, with only
three recent movement events. Extra last-contact, sensor-history and place-data
paragraphs were removed from the visible page; timestamps remain in tooltips
and the raw API data. Sensor sample age and internet reachability are separate.

## Status freshness
The hero uses the latest authenticated Pi heartbeat received by AWS. Historical
connectivity intervals use the timeline's existing 90-second grace period.
Cabin readings warn in red after ten minutes with their last observation time.
Connectivity never changes the observation time of a position or cabin reading.

The pages opt out of browser machine translation (`google=notranslate` and the `notranslate` root class). The site's flag selector owns the displayed language, including asynchronous readings; browser translation otherwise rewrites only parts of an already translated page back into the browser's preferred language. This class does not disable the site's own translation engine.

The motion timeline has the same custom tooltip styling as the cabin chart. Hover or tap anywhere for the local date/time and recorded activity; movement segments show their start/end, and siren markers show the exact trigger timestamp. Gray periods say no recorded alarm activity rather than claiming the sensor detected no movement. Keyboard focus supports five-minute left/right steps, Home/End and Escape.

## Homepage snapshot

The homepage renders the last confirmed cabin readings, boat state, alarm state,
and sailing totals from a snapshot saved by the browser or bundled with the
Amplify build. While the tab is visible, the browser checks the shared
`GET /v1/home` cache every 15 seconds. This refreshes the display from data
already stored in AWS. The detailed charts load when they come into view.

The homepage label shows the most recent Pi heartbeat timestamp received by
AWS, in the visitor's local time. The last readings and update time stay visible
if a refresh fails, and the label advances when a newer heartbeat arrives. The
Pi normally reports a heartbeat every 30 seconds and samples the cabin every
five minutes.

The private alarm page uses the live control API. See the
[backend snapshot documentation](https://github.com/kisero/raspberry-pi-kisero/blob/main/ARCHITECTURE.md#homepage-snapshot).

## Wind history

Boat Status pairs Temperature and humidity with True wind and direction. Wind
speed uses the left axis (knots); direction uses the right axis (0–360° from true
north). Both charts share pointer, touch and keyboard tooltips and the Today,
Last Week and Last Month selector. Direction lines break at the north crossing
to avoid drawing a false sweep through 180°. Gaps longer than 7.5 minutes stay
visible. Periods without wind data have no plotted line or hover reading; an
entirely empty period leaves the chart blank. Missing wind is expected when
instruments are off, so it does not display a stale-data warning. The movement timeline sits underneath at half width, beside the
power chart, and uses the same time axis. New labels are available in all four languages.

The Pi receives the gateway's existing RAW TCP stream every five minutes and
archives authenticated wind samples through `/v1/sensors`. The API returns these
as `windSamples`, separately from cabin `samples`. Wind history starts when this
collector is enabled; earlier missing readings are not invented. Instruments
being off produces no wind sample. See the Raspberry Pi repository for decoding,
durable uploads and service installation.

## Solar power and boat use

`assets/power-chart.js` reads the public `GET /v1/power` history every five
minutes. Both lines use one axis in watts. Solar power is the SmartSolar reading.

**Boat use is an estimate.** It is the combined output of the solar and shore
chargers, shown only while the shore charger is in float or storage. At that point
the battery is full, so nearly all of the output goes to the boat. While the battery
is charging the estimate would be too high, and with shore power unplugged the
battery supplies the boat unseen. The line has a gap in both cases. Continuous
figures need a battery monitor such as a SmartShunt.

## Battery voltage

`assets/battery-chart.js` draws the voltage the chargers measure, from the same
`/v1/power` response, so it adds no request. It is not a state of charge: while
shore power or solar supplies current, the voltage mostly shows what the chargers
are doing. The tooltip gives the chargers' combined current for that reason.

## Optional sail-plan logbook (v2)

The home trip rows still open the classic logbook. Their secondary **v2** links,
and the classic header's **Try v2** link, open `logbook-v2.html?id={tripId}`.
**Classic view** returns to the same trip. The `kisero.logbookView` browser
preference highlights links only; it never redirects a visitor. Both pages use
`assets/trip-data.js`, the same public trip API, and sustained-speed calculation.

V2 colours the real GPS track by speed, sail configuration or TWS. Numbered
sail-change markers, a selectable timeline, and a five-minute SOG/TWS chart share
the configuration colours. The comparison table and wind matrix can show the
current trip or every trip with a published plan. Missing plans (HTTP 404) are
empty, so existing trips remain usable. Other load errors are shown explicitly.

Add `&edit=1` to enter the sail editor. Pick a map/chart point or edit a listed
change, choose sails, and save. Changes are drafts stored **only in this browser**
under `kisero.sailPlanDraft.{tripId}`. **Export JSON** downloads `{tripId}.json`;
to publish it, commit that file to `assets/sail-plans/` and push `main`. There is
no new write API or backend. Export before clearing browser storage. A saved
draft takes precedence over that browser's published plan.

```json
{"tripId":"GPS_20261202T133618","changes":[
  {"time":"2026-12-02T13:40:00","main":"full","jib":"100",
   "staysail":false,"kite":"none","note":""}
]}
```

Allowed main states: `full`, `reef1`, `reef2`, `down`; jib: `none`, `100`, `80`,
`60`, `40`; kite: `none`, `A1.5`, `A2`. Events are sorted by recorded timestamp;
the latest event at or before a point applies. Times have no timezone and are
displayed as recorded. Notes are plain text. Simultaneous jib and kite selections
produce a warning without blocking a legitimate configuration.

`assets/sail-plans/GPS_20261202T133618.json` is an **illustrative example**, not a
claim about sails actually used. Its `example: true` flag displays a notice in
the trip and aggregate analysis. Replace the events with actual observations and
untick **Illustrative sail plan** in the editor before exporting an actual plan.

Analysis uses duration-weighted adjacent GPS intervals, excludes SOG below 1 kn,
and excludes three minutes after every change. It never spans a GPS gap longer
than 60 seconds. Constants are at the top of `assets/sail-plan.js`. Wind bins are
0–6, 6–10, 10–14, 14–18, 18–22 and 22+ kn; angle bins use absolute TWA at
0–50, 50–80, 80–110, 110–140 and 140–180 degrees. A boundary belongs to its
upper bin (180 degrees stays in the last bin). Negative TWA is port, positive is
starboard. Missing wind is omitted from wind statistics and matrix cells. Table
SOG/TWS uses the ratio of weighted averages over the same valid positive-TWS
intervals. Matrix cells choose the configuration with most time, with total time
and average SOG across all configurations; selecting one shows tack breakdowns.
Fixed configuration colours follow chronological first use. All new controls
have English, Spanish, Croatian and Slovak translations, keyboard focus states,
and phone layouts with internally scrolling tables/matrix.
