# Accessibility statement

Flowboard aims at WCAG 2.2 level AA.

## What has been checked

| Check                                                 | How                                                                                                                                                                                                                        | Where                                                        |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Automated rules, WCAG 2.0 to 2.2 AA and best practice | axe on every public and signed-in page, light and dark                                                                                                                                                                     | `apps/web/e2e/a11y.spec.ts`, `signed-in.spec.ts`             |
| Target size (24 px) and heading order                 | the 2.2 target-size rule of axe, plus a test that measures every button, link and field of the dashboard, and one that checks no heading level is skipped                                                                  | `apps/web/e2e/signed-in.spec.ts`                             |
| Colour contrast of the palette                        | computed from the theme                                                                                                                                                                                                    | `apps/web/src/theme.contrast.spec.ts`                        |
| Keyboard                                              | a browser test tabs from the page start: the skip link, then the sidebar links in reading order, and Enter opens one; the landing page's skip link is tested too; a card has a "Move to" menu that opens with the keyboard | `signed-in.spec.ts`, `a11y.spec.ts`, `kanban-board.spec.tsx` |
| Moving a card without dragging                        | each card has a "Move to" menu listing the other columns (WCAG 2.5.7)                                                                                                                                                      | `apps/web/src/features/boards/components/task-move-menu.tsx` |
| Reflow                                                | pages at 320 px wide (400 % zoom of a 1280 px screen) and 390 px do not scroll sideways                                                                                                                                    | `signed-in.spec.ts`                                          |
| Screen reader                                         | roles, names and live announcements are asserted in the browser accessibility tree (axe, role and name queries); the drag announcements are written in `board-announcer.ts` and unit tested                                | `kanban-board.spec.tsx`, `board-announcer.spec.ts`           |
| Without scripts                                       | a message says the app needs JavaScript                                                                                                                                                                                    | `a11y.spec.ts`                                               |

## Known gaps

- No person has yet gone through the pages with a real screen reader (NVDA, VoiceOver or TalkBack). The screen-reader row above is a check of the names and roles a screen reader reads, not a listening pass.
- The keyboard drag of a card (Space to pick up, arrows, Space to drop) is driven in a browser test (`apps/web/e2e/keyboard-drag.spec.ts`) in Chromium only; the "Move to" menu is the alternative.
- Signed-in pages are tested in Chromium only.
- Automated rules find only part of the problems, so the checks above do not prove the whole product conforms.

## Contact

To report a barrier, open an issue on the repository.
