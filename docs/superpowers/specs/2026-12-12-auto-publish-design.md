# Automatic publishing with an editor check

## Why

The user wants the five websites to post on their own, with no human approval, and wants the
articles to read as if a person wrote them.

## Approaches

1. **Publish right after writing.** Simplest, but a wrong fact or a too-close copy goes live.
2. **An automatic editor check, then publish (chosen).** A second Claude pass checks every draft
   against its source. Passing drafts go live; failing ones stay on the Review page.
3. **Publish after a delay unless stopped.** Still needs someone watching, so not fully automatic.

## Design

- **Human tone.** The writing instructions ask for a reporter's voice: news first, plain specific
  words, varied sentence length, no stock AI phrases, no generic closing paragraph, few dashes.
  `PROMPT_VERSION` changes.
- **Editor check** (`automation/lib/editor.ts`). One Claude call per draft, structured output with
  four yes/no answers: every fact is in the source, the wording is the writer's own, it reads like
  a person wrote it, it fits the site. A draft passes only when all four are yes. A refusal, a
  cut-off answer, unusable output or an API error counts as a fail. A short list of stock AI
  phrases is also checked in code; a hit fails the draft without calling Claude.
- **Publishing.** For a passing draft the automation inserts an approval with no reviewer and
  the comment "Automatic: passed the editor check", then sets the article to `published`. The
  database rules are unchanged: publishing still needs a current approval, and the 5-day window
  is set by the database. A failing draft stays `pending_review`; the editor's problems are saved
  in `generation_meta.editor_check`.
- **Limits.** Per site, `autoPublish` (default `true`) and `maxPublishedPerDay` (default 8),
  counted over the last 24 hours across automation articles. When a site is at its limit the run
  skips it without calling Claude. A run never drafts more than the room left under the limit.
- **Dry run** also runs the editor check and prints the verdict. It writes nothing.
- **Turning it off.** Set `autoPublish: false` for a site in `automation/config/sources.ts`; its
  drafts then wait for approval as before.

## Left to the builder

Names, the exact phrase list, log wording and the summary line format.
