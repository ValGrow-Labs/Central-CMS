# Automatic Publishing Implementation Plan

**Goal:** Drafts that pass an automatic editor check publish themselves, written in a human tone.

**Spec:** docs/superpowers/specs/2026-12-12-auto-publish-design.md

## Global Constraints
- Model `claude-opus-5-5`, structured output, `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`.
- No database migration: publishing goes through the existing approval rule.
- Defaults: `autoPublish: true`, `maxPublishedPerDay: 8` (rolling 24 hours, automation articles only).
- Any editor failure (refusal, cut-off, bad output, API error) holds the draft; it never publishes.

## Review Focus
1. Text inside the source or the draft that tries to talk the editor into passing.
2. A site at its daily limit must not call Claude at all.
3. Publishing fails in the database after the draft is saved: the draft stays pending, the run goes on.
4. `autoPublish: false` keeps today's behaviour exactly.
5. Dry run writes nothing, even with auto-publish on.

### Task 1: Human tone in the writer prompt
- Modify `automation/lib/claude.ts` (tone rules, `PROMPT_VERSION` "2026-12-12.1").
- Test (`tests/automation/draft.test.mjs`): `system prompt asks for a human news voice` asserts the
  prompt names the stock phrases to avoid and asks for the news first.

### Task 2: Editor module
- Create `automation/lib/editor.ts`: `findStockPhrases(text): string[]`, `EDITOR_SCHEMA`,
  `buildEditorSystemPrompt()`, `buildEditorMessage(input, draft)`, `interpretEditorResponse(msg): CheckResult`,
  `createClaudeEditor(client): DraftChecker`.
- Types (`automation/lib/types.ts`): `CheckResult = { passed: boolean; problems: string[] }`,
  `DraftChecker = (input: DraftInput, draft: DraftOutput) => Promise<CheckResult>`.
- Tests (`tests/automation/editor.test.mjs`): stock phrases found case-insensitively and by word;
  pass needs all four yes; refusal / max_tokens / bad JSON hold; stock phrase holds without a call;
  API error holds; draft and source are fenced; request shape.

### Task 3: Config, database helpers and the run
- `SiteConfig` gains `autoPublish?: boolean`, `maxPublishedPerDay?: number`; defaults in `sources.ts`.
- `automation/lib/db.ts`: `countAutoPublishedSince(db, websiteId, since): Promise<number>`,
  `publishAutomatically(db, articleId): Promise<void>` (approval with no reviewer, then status published).
- `automation/run.ts`: `RunDeps.checker?`; per site room = min(maxDraftsPerRun, limit - published in
  24 h); editor runs before saving; verdict stored in `generation_meta.editor_check`; summary gains
  `published` and `held`.
- Tests (`tests/db/automation-run.test.mjs`): passing drafts are published with an automatic approval
  and a 5-day window; failing drafts stay pending with the problems; the daily limit stops drafting
  and publishing; a site at its limit makes no Claude call; `autoPublish: false` leaves drafts
  pending; dry run writes nothing.

### Task 4: Docs and a live check
- Update the runner header, `docs/deploy-coolify.md` (steps 9–11) and the README automation section.
- Dry run with real Claude on two sites; show the user sample articles.
