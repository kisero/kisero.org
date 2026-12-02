# Logbook v2 design and behavior verification

Reference: `kisero-v2-brief.zip` / `design/v2-trip.png` and
`design/v2-editor.png`. Reviewed 2 December 2026.

## Visual checks

Compared source and implemented screenshots side by side, normalized to the
same 1280 CSS-pixel trip viewport and 560 CSS-pixel editor viewport.

- Header, four stats, map, timeline, chart, comparison table, wind matrix and
  editor follow the supplied order, typography, colours and card treatments.
- Intentional differences: actual API GPS trace/map tiles and statistics replace
  the mock track; the classic trip selector and sustained speed remain available;
  the sample-plan notice identifies illustrative configuration data. All six
  required wind bins are present, including empty bins omitted in the mockup.
- Editor adds an editable recorded datetime and explicit local-draft/export
  guidance. The example checkbox prevents the sample being mistaken for an
  actual configuration record.
- Fixed a phone-width grid sizing defect: at 390 CSS pixels the document is now
  390 pixels wide; only the table/matrix scroll internally. Controls wrap/stack,
  and the editor fits without page overflow.
- Matrix empty rows use compact heights. Fixed colours differ in lightness and
  stay consistent across the map, timeline, chart and analytical views.

No unresolved P0/P1/P2 visual or usability findings in the checked layouts.

Code review also found and corrected three P2 edge cases: missing TWA entering
the matrix as zero degrees, retiming silently resetting selected sails, and a
failed published-plan request hiding a valid browser draft. Verified a simulated
HTTP 503 still shows all four saved changes and the load warning; retiming a
reef event earlier retains its chosen sails. Missing and non-numeric TWA do not
enter matrix cells (signed angles and 180 degrees remain valid).

## Behavior checks

- Both logbooks show the same latest-trip distance, duration, average/sustained/
  maximum SOG and wind statistics. Classic map tiles and selectable charts load.
- V2 Speed/Sails/Wind modes, timeline selection, chart keyboard tooltip, chart
  point-to-editor and numbered map marker-to-editor work on actual data.
- Editor prefill, save, sorted list, delete, jib/kite warning, draft reload and
  JSON export checked. Download validated as the requested trip, four ordered
  changes and the illustrative flag; temporary verification event removed.
- Matrix cells open configuration/tack breakdowns. All trips loads available
  plans and tolerates missing plan files. A trip with no plan stays in Speed mode
  with links to add one. Other plan-load failures remain visible as an error.
- English, Spanish, Croatian and Slovak controls checked, including mobile.
- Bounded calculation examples checked settling-period clipping, speed threshold,
  GPS gaps, change ordering/state, signed tack minutes and wind-bin boundaries.
- All changed JavaScript and inline scripts pass Node syntax checks; diff has no
  whitespace errors. No new dependencies, backend writes or Pi changes.
