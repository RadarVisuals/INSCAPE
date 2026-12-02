# Inscape · Back-up en Gallery

Deze tabel vergelijkt de bestanden met de lokale werkstand waarmee deze wijziging begon. De regelnummers links gelden vóór de wijziging en de nummers rechts erna. Een streep betekent dat er aan die kant geen regels zijn. Andere lopende wijzigingen in de checkout vallen buiten deze vergelijking.

## Controle op de lokale preview

- Bij een appvenster van 1510 × 802 px meet het kader bij het referentiewerk 793 × 674 px. De haarlijn is 1 CSS-pixel. De zoom- en infoknoppen staan direct onder het kader.
- De Gallery neemt een kleurstaal van 24 × 24 per werk. Een decoratief canvas van 128 × 128 rekt de vier randen en hoeken uit. De browsertest controleert verschillende lokale kleuren, hun overgang, transparantie en het hergebruik van het staal bij zoomen en slepen.
- Studio biedt **New composition** en **Manage compositions**. In het werkmenu staan **Remove from Gallery** en, bij de lokale draft, **Delete from Studio**. De eerdere meervoudige **Select works**-actie is vervallen.
- De productiebuild en de bundelcontrole slagen. Alle 1794 unittests, de 16 back-up- en opslagtests en de vijf gerichte beheer- en verwijdertests slagen. De publicatietests gebruiken een gesimuleerde wallet.
- De afzonderlijke scrolltest voor SVG-miniaturen in de oneindige grid vond ook in de lokale bronversie van vóór deze wijzigingen tijdelijk ontbrekende beelden. De algemene lintcontrole meldt daar eveneens al een overbodige hookafhankelijkheid in OwnerSystemWorkflowReconciliationBoundary.jsx op regel 36.

## Gewijzigde bestanden en regels

| Bestand | Regels vóór | Regels na |
| --- | --- | --- |
| `browser-tests/measureGalleryScroll.mjs` | 14 | 14 |
| `browser-tests/profile-overview-fixture.jsx` | 35, 179, 190–196 | 35–36, 55–57, 152–158, 190, 201 |
| `browser-tests/published-gallery.browser.mjs` | 160, 255, 259–260, 407, 412, 414–441, 443, 561, 699 | 160–161, 256, 260–261, 278–286, 417, 422, 424–463, 474–535, 644, 782 |
| `browser-tests/published-works-editor.browser.mjs` | 128, 132–134, 140, 142, 542–543, 581, 651, 891, 907–910, 920, 924, 964–967, 985–988, 993–1085, 1087, 1103 | 128, 138, 538–539, 577–579, 649–651, 877–890, 919, 921, 931, 935, 955, 976–977, 995, 1000–1036, 1038, 1054–1055 |
| `browser-tests/workspace-idb-fixture.js` | 142 | 142 |
| `browser-tests/workspace-idb.browser.mjs` | 271, 436, 466, 477 | 271–272, 307–350, 481, 511, 522 |
| `design-system/tokens.generated.json` | 8–9, 9591, 9692–9693, 9697, 9699–9700, 9704–9705, 9707, 9709, 9712, 9716–9717, 9719–9720, 9722, 9724, 9741, 9743, 9745–9748, 9773, 9914–9922, 9934, 9951, 9954, 9965–9966 | 8–9, 9591, 9692–9693, 9697, 9699, 9703–9704, 9706, 9708, 9710, 9712–9713, 9717–9718, 9720, 9722, 9724–9725, 9744, 9760–9762, 9772, 9919, 9953 |
| `docs/INSCAPE_ACTIVE_CONTRACT.md` | — | 5953–5964 |
| `src/App.jsx` | 287–288 | 241 |
| `src/profileDocument/components/ProfileDocumentV9Preview.jsx` | 12, 24 | 12, 24 |
| `src/profileDocument/components/ProfileOverview.jsx` | 19, 56 | 19, 56 |
| `src/profileDocument/components/PublishedCanvasGallery.jsx` | 12, 39 | 12, 39 |
| `src/profileDocument/components/PublishedProfileBoundary.jsx` | 1, 12, 14, 88–109, 112, 130–133 | 1, 105 |
| `src/profileDocument/storage/ownerDraftReconciliation.js` | 62–73 | 25–40, 78 |
| `src/public/ownerSystemWorkflow/OwnerSystemWorkflowReconciliationBoundary.jsx` | — | 146–147 |
| `src/public/workbenchOverview/CanvasExplorer.jsx` | 8, 15 | 3, 9, 16, 45 |
| `src/public/workbenchOverview/CompositionIndex.jsx` | 12–14, 16, 94–97, 113–114, 116, 139–140 | 12–13, 15, 93, 109–110, 112, 122, 136–137 |
| `src/public/workbenchOverview/GalleryEdgeBackground.jsx` | — | 1–136 |
| `src/public/workbenchOverview/GallerySelection.jsx` | 1–44 | — |
| `src/public/workbenchOverview/OverviewNavigation.jsx` | 5, 23 | 5, 23 |
| `src/public/workbenchOverview/OwnerWorkbenchOverview.jsx` | 2, 24, 28, 40–42, 46, 48–52, 60, 63, 66–67, 71, 74, 79 | 2, 15–20, 30, 34, 46–54, 58, 60–75, 83, 86–93, 96–97, 101, 104, 109 |
| `src/public/workbenchOverview/WorkbenchOverview.jsx` | 5–6, 48, 50, 101, 104, 195, 201–202, 205, 210, 219–230, 239–241, 243, 252, 262–263 | 5, 47, 101, 192, 198–199, 214–219, 228–229, 231, 240, 250–251 |
| `src/public/workbenchOverview/WorkbenchOverviewCard.jsx` | 5, 13–16, 35 | 5, 13, 24, 33 |
| `src/public/workbenchOverview/WorkbenchOverviewGrid.jsx` | 9, 16, 178 | 9, 16, 178 |
| `src/public/workbenchOverview/useCanvasViewport.js` | 8, 10, 16 | 6–7, 10, 12, 18, 41–46 |
| `src/public/workbenchOverview/visitorWorksList.css` | 63, 121, 126, 129, 185, 187–188, 192–194, 196–197, 200, 202–203, 205–216, 219, 222, 224, 226–227 | 63, 121, 126, 129, 185, 187–191, 194–200, 202–204, 206–207, 210, 212, 214–215, 218, 221–222, 224, 226–228, 230–234 |
| `src/public/workbenchOverview/workbenchOverview.css` | 21, 103, 131–153 | 21, 130–131 |
| `src/systemWorkflow/WorkbenchBackupControls.jsx` | 27–29, 34, 97 | 16–17, 29–31, 36–39, 102, 119 |
| `src/systemWorkflow/workbenchBackup.js` | 13, 88, 142, 146, 156, 174, 185, 189, 221, 239, 246 | 1–2, 15, 90, 144, 148–158, 168, 186, 197–202, 204–213, 216, 218, 248–264, 266, 270–271, 286, 293 |
| `src/systemWorkflow/workspaceBackupMerge.js` | 19, 21, 26, 40, 44, 54–59, 62–64, 131, 133 | 19, 21, 26, 37–48, 52, 56–59, 62–77, 85–88, 157, 159 |
| `docs/audits/2026-12-01-backup-gallery-wijzigingen.md` | — | 1–47 |
