# Studio document unification — implementation and verification

26 November 2026. This report records the implementation of the thread goal;
`INSCAPE_ACTIVE_CONTRACT.md` remains the product authority.

## Result and scope

Studio now edits one canonical document. Its root contains the ordinary module
records, their saved Workbench geometry, artwork order, cells and cell layout.
Canvas and Bento select initial content only. Adding the first cell or removing
the last cell changes that content without replacing the editor or its document.
Groups, stacks, camera Index, Keeper, linked Text frames and paginated Text no
longer depend on which document format was opened.

The shared store owns persistence, generation checks, editor access, history and
cell reconciliation. `createCompositionEditorScope` adds cell operations and
temporary editing/slide focus over that same scope. Its snapshot is the exact
root snapshot, not a projected copy. Module sessions create their own default
saved placements. The root reconciles cell membership and geometry once, and
checks cell-member locks as well as ordinary artwork locks before saving.

Checkout: `remediation-2026-10-19-shared-checkpoint/work`, branch
`codex/navigation-paint-20261125`, HEAD
`23e4a9bf6cd96c4333b479a33c977ffb191d0a8e`. Changes are local and uncommitted.
The current-HEAD GitHub query returned no workflow runs or combined statuses;
this report does not claim CI approval or deployment.

## Replaced paths

- Removed `enableStudioCells`, `canvasModuleDraft`, `studioCellsUnavailableReason`,
  `enableCurrentCanvasModules`, `beginFirstCell`, and the Use canvas modules UI.
- Removed the separate `acquireCompositionScope` ownership mode, `editorTarget`,
  `initialStudio`, `historyComposition`, and the nested-to-module write translator.
- Removed editor switching based on saved format/cell conversion, format-based
  Groups/Index/Keeper/Text restrictions, the separate composition backup and
  departure paths, and the separate Preview input path.
- Removed the native-mode grid/snap override. Saved editor preferences now apply
  consistently. Canvas size and Bento layout settings remain distinct controls.
- Updated current tests, browser fixtures and the design-lab editor fixture to
  use the canonical document. Actual prior saved-shape tests remain only at the
  explicit read boundary.

Searches in current `src`, `browser-tests` and `design-system` find no remaining
references to the replaced conversion/acquisition APIs. Historical reports were
not rewritten to pretend that the old implementation never existed.

## Opening current work and preserving boundaries

`currentStudioDraft` accepts the two shapes written by the existing application:
sparse top-level module drafts and drafts with a nested composition. It combines
current records, geometry, layer order and cell data into the canonical root.
The old free-layer path's matching layout cache is read for each work in a
collection. Conflicting IDs fail explicitly and preserve the stored bytes.
Opening does not write: the next successful ordinary operation saves the
canonical form, and Undo restores content without restoring the old format.
Tests cover failed writes, raw-byte preservation on open, every collection work,
exact geometry, conflicts and idempotence. This is not a general historical
schema migration or a reset of the founder's data.

Profile-wide identity and Keeper records still belong to the collection's shared
section; each composition owns its content and placement. Temporary focus,
camera/UI preferences, workspace leases and wallet authority retain separate
responsibilities. Layout caches remain for UI presentation; they are not a
second editable artwork model. This change does not claim to remove all caches
or all shared host/module coupling.

New public v9 snapshots project the canonical artwork fields directly. Private
cells and their contents are excluded. Local restoration tests preserve private
members, saved windows, slides, constraints, locks and links. Linked frames and
paginated Text use the common Text reading implementation in Preview/public paint.
Individual publication candidates receive structural validation; the assembled
publication still receives full authority and cross-composition link validation,
including retained published sources and cyclic links.

Already-published current v9 snapshots with a nested v3 composition remain readable
without changing their signed bytes. Fresh recovery adopts them into the canonical
authoring shape. The small v3 field projector/validator and initial-layout helper
remain as pure boundary helpers, not another editable store or authoring mode.
No general v1–v8 compatibility layer was introduced.

## Verification and fixes found

The new tests exercise capabilities both before and after cell insertion, shared
snapshot identity, first/last cell edits, Undo/Redo, reload, document/profile
switches, recovery and private/public projection. Browser tests also assert the
same document/host survives first-cell editing and verify real linked-frame flow
and page navigation with cells, groups, Keeper and Index present.

The implementation checks caught and corrected duplicate cell reconciliation,
premature cross-work link validation, and a workspace validation shim that returned
draft bytes for layout-cache keys. Browser checks caught a cell-editing notice
covering tool controls; it now belongs outside the header stacking context and
below tool windows. Obsolete fixture assumptions were updated without forced
clicks, skipped tests, relaxed geometry tolerances or increased bundle limits.

- Complete `npm test`: **1,793/1,793**, no skipped/cancelled/todo tests.
  `output/studio-unification-acceptance-units.log`.
- Lint passed across 536 source files, retaining the 10 recorded existing hook
  observations. Strict contracts passed, including 40 invalid-call and 9 mutation
  rejection checks. `output/studio-unification-final-lint.log` and
  `output/studio-unification-acceptance-types.log`.
- Production build and unchanged bundle budgets passed: **730,840 initial JS
  bytes**. `output/studio-unification-final-build.log` and
  `output/studio-unification-final-budget.log`.
- LUKSO standards: **5/5**. `output/studio-unification-final-lukso.log`.
- Complete affected browser run: **73/73** (native editor 62, storage 10,
  text-create 1), no skipped/cancelled/todo tests. All suites and aggregate passed;
  owned-process cleanup was verified. Source-bound evidence:
  `.browser-test-runtime/run-1795724038058/browser.json` and suite logs.
- Added direct DOM identity checks for first-cell creation and Undo. The focused
  storage test passed **1/1** in
  `.browser-test-runtime/focused-studio-1795724808196/`; it keeps the original
  editor host connected through both transitions.
- Final `git diff --check` passed. No production budget or test tolerance changed.

Wide and narrower computer screenshots were inspected for artwork, cell content,
tool overlays, linked Text continuation, pagination and clipping. The focused
1440/900 px capability run passed 4/4 tests in
`.browser-test-runtime/focused-studio-1795723646733/`. Its screenshot names are
`studio-unified-reading-1440.png` and `studio-unified-reading-900.png`.
The final focused storage regressions passed 2/2 in
`.browser-test-runtime/focused-studio-1795723988698/`.

Earlier failed attempts are retained as diagnostic evidence, not reported as
passes. The initial main replacement run found the workspace shim/tool overlap
and stale fixture assumptions. A scratch focused runner also initially supplied
the wrong test-origin variable and failed before application navigation; its
corrected run above passed. The first final unit run passed 1792/1793 and identified
the CSS inventory update needed after moving the notice. That generated update
changes only the two affected CSS-source entries and preserves prior changes.

The browser runs use the existing owned-process runner and installed Chrome
through `INSCAPE_BROWSER_EXECUTABLE`, with runtime/source identities and verified
process cleanup. Evidence is local. After the broad browser run, only type-declaration cleanup, test cleanup and
additional diagnostics/assertions, the generated inventory and this report changed;
no executed application code changed. The final focused browser run includes the
updated declarations, tests and inventory. Each recorded source hash identifies
its checkpoint, not a later complete release artifact.

The additional host-identity test initially timed out waiting for the first
cell-drawing preview while the unit suite was also running. It had not reached
the new identity assertion. The subsequent standalone run passed; failure-only
screenshot/state capture was added without changing the interaction or timeout.
The cause of this intermittent timing failure is not established. Keep that
limitation visible rather than treating the earlier attempt as a pass. The broad
73-case run had already passed this first-cell workflow.

## Change size and limits

Production: **+395 / −506 lines across 37 files** (net −111), including the new
cell-lock guard. Tests and browser fixtures: **+847 / −379 across 35 files**,
including the three new document/adoption/publication test files. Design-lab
fixture: **+1 / −1** in one file. Generated inventory: **+5 / −3** beyond the
pre-existing changes, confined to two CSS-source entries. This report is separate.
The production additions provide explicit read adoption, common validation,
private-content restoration and shared Text reading; the removed branches and
translation code account for the net reduction. Exact file counts are recorded
in `output/studio-unification-delta.json`.

Pre-existing changes in the two published Gallery/editor browser suites,
`src/index.css`, navigation motion, VisitorHeader/public CSS and generated tokens
are excluded from these counts and preserved. The existing untracked `undefined/`
directory is untouched. The protected continuation handoff was not used.

No founder draft was opened or rewritten. Browser work used isolated fixtures.
No upload, signature, transaction, commit, push or deployment was performed.
This verifies the affected local workflows and production build, not live wallet
publication, deployed reader compatibility, every app browser suite, or measured
performance of a production artwork corpus.

## Follow-up: interaction with the flicker fixes

The founder asked whether this refactor could affect the work in the chat
"Flitsen Verhelpen Inscape". Its recent messages describe Studio resume versus
editing a selected Gallery work, retaining the outgoing screen until Studio is
ready, and the Profile/Gallery/Writing crossfade with a stable header.

SHA-256 comparison against the earlier checkpoint manifest in
`.browser-test-runtime/run-1795719607244/source-manifest.json` confirms that
`galleryStudioMotion.js`, `VisitorHeader.jsx`, `visitorProfile.css`, `src/index.css`
and both `published-gallery`/`published-works-editor` browser suites are unchanged.
The refactor did change adjacent Studio activation, layout inputs and overview
projection, so preserved animation files alone do not establish preserved behavior.

Eight existing focused browser checks now pass on the current local source:
- Six Studio/Gallery checks: active versus selected work, cold loading, waiting
  for the fitted camera, revised artwork in both directions, pixel continuity
  at 1440/960 px with dark/light cases, and waiting for SVG document paint.
  Evidence: `.browser-test-runtime/focused-studio-1795727779625/`.
- Two public-navigation checks: header alignment and Profile/Gallery/Writing
  crossfades, including reduced motion.
  Evidence: `.browser-test-runtime/focused-studio-1795727876000/`.

Both reports have source hash
`52a78beec2d3304af363b37399fb541118a0135ee359dde28ea3c2d18acd6345`, exit code 0
and verified owned-process cleanup. Initial sandbox attempts failed at dependency
resolution before application checks; the subsequent approved local runs passed.
No application or test source was edited for this follow-up. These targeted
checks found no regression; the earlier 73-case run alone did not cover them.
This is local fixture evidence, not a new claim about the served preview or a
deployed build. This report-only addition follows the recorded source checkpoint.
