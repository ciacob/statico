# PLAN — built-in interceptors

Agreed 2026-12-02 (maintainer, having read it in full): the direction, `marked`, `relativize-links`, the suspect
first with `original` kept. Started as a stub the same day. **Done 2026-12-02:** every item but the localised build date (not
taken); the music portfolio uses the built-ins.

## Intent

statico ships a few capabilities of its own, Markdown first. Each is **completely loose**: nothing changes for a site
that does not use it. And each is **trivial to instrument** from a site's own code: one line in an interceptor, one
expression in a template (maintainer, 2026-12-02).

**Scope rule** (maintainer): besides Markdown and `relativize-links`, anything else the music portfolio uses that is of
general interest comes in too, provided generalizing it takes reasonable effort.

## What there is

- **Interceptors are step-triggered only** (`copy`, `resolve`, `output`), loaded from `<site>/_interceptors/` alone.
  A transform gets `args` (per step: `source-path`/`target-path`, `template`/`value`, `content`/`file-path`),
  `output` (`response`: `true` to go on, `false` to skip, or a replacement value) and `tools`, which holds only
  `log`. The `statico` name prefix is reserved, but statico ships no interceptor.
- **Explicit triggering** (`"interceptBy"` in any JSON node) was designed, then dropped on 2026-05-22 (03a8f3c): the
  engine validated `interceptBy` references but never ran them. The music portfolio's `md-to-html`, an explicit
  interceptor, was reverted the same day. What it promised, a call from content, is what a resolver already does
  (`{{fn:ns.fn(args)}}`).
- **Markdown lives in the music portfolio's `resolve-piece-content`** (`marked`, 270 lines and 334 of tests). It
  takes a field as inline HTML (any tag but `<br>`: passed through), a path to an `.html` file (read in), a path to
  an `.md` file (read, rendered), or else inline Markdown (rendered); external links open in a new tab; a path that
  leaves the site is refused. Its own logic is only the choice of fields (`pieceSummary`, `pieceNotes` on piece
  pages).
- **The portfolio's `relativize-links`** (output step: root-relative `href`/`src`/`action` rewritten relative to the
  written file) is generic as it stands: a second candidate.
- **The portfolio's resolvers** (`_resolvers/utils.js`, 835 lines) mostly build its own HTML; of general interest:
  `t(field, lang)` (a localised field, falling back to English, then to the first value),
  `getLangSwitcherScript(languages)` (the language switch by cookie and path segment; the scaffold carries an older
  one), `loadPieces(dir)` (every JSON file of a folder, as an array) and `buildDate(lang)` (the build date, localised).
- **A suspect, from reading only:** `runStepInterceptors` passes a later interceptor the original `args` once an
  earlier one has returned a string, so two interceptors on one step would not compose (the second sees the
  unaltered value, and its answer replaces the first's). Not seen to happen; one site has never had two on a step.
  Built-ins next to a site's own interceptors make it reachable. **Confirmed and fixed 2026-12-02:** the test saw
  `page+b` written where two output interceptors should give `page+a+b`.
- **Interceptors are not told the output folder** (found 2026-12-02): `relativize-links` finds it by looking for an
  `_out` segment in the written file's path, so since `--out` a build elsewhere leaves its links root-relative (the
  default build is unaffected). The copy and output steps' args should carry it (`out-dir`); the built-in
  `relativize-links` needs it anyway.

## Proposed

1. **One module per built-in**, `src/builtins/<name>.js`: pure functions, no step of their own, tested on their own.
   Markdown first: `render(text)`, `renderFile(path)` (bound to the site), `auto(content)` (the portfolio's four-way
   detection, the "HTML over Markdown" the maintainer remembers), with the portfolio's link rule (external links in
   a new tab) as an option, on by default.
2. **Reached from interceptors through `tools`:** `tools.markdown.auto(value)` in any transform. Nothing runs unless
   a site's interceptor calls it: the portfolio's `resolve-piece-content` would keep only its choice of fields.
3. **Reached from templates through a reserved resolver namespace, `statico`:**
   `{{fn:statico.markdown(contents/bio.md)}}`. statico registers it before the site's resolvers; a site that exports
   `statico` is refused, as an interceptor named `statico…` is today. This is the loose path explicit triggering
   meant to be.
4. **No built-in step interceptors at first:** which values a site wants rendered is the site's own call (the
   portfolio wants two fields of one kind of page); turning one on for every resolve would render what it should
   not. A ready-made step interceptor (enabled in `_interceptors/config.json`) can come later, if a pattern repeats.
5. **Markdown through `marked`**, pinned to an exact version: statico's first dependency (`npm install` in its
   folder; the README says so). Writing a renderer of our own is out: CommonMark is large, and `marked` is what
   the portfolio already trusts.
6. **The suspect first:** a test of two interceptors on one step, seen to fail if the suspect is real; then the fix:
   each interceptor gets the step's args with the value so far in its usual key (`source-path`, `value`, `content`),
   and `original`, a frozen copy of the args the engine started with (an interceptor that wants the untouched value:
   a log, a comparison, a copy that needs the real source after another redirected it; maintainer).
7. **Then the portfolio:** `resolve-piece-content` calls `tools.markdown.auto`; its own copy of the Markdown code
   and its `marked` go; its 334 lines of tests shrink to the choice of fields, the rest moving to statico's tests.
   Its built output must not change (compared file by file).
8. **Then `relativize-links`** as a second built-in (`tools.links.relativize(html, filePath, outDir)`), the
   portfolio's copy removed the same way (maintainer).
9. **Then the portfolio's general resolvers**, estimated one by one (maintainer, 2026-12-02), in this order:
   - **a. Resolvers get the built-ins:** the portfolio calls its helpers from its own resolver code (`t` 67 times),
     where nothing of statico reaches. A resolver file may export a function, `module.exports = tools => ({ utils:
     ... })`; statico calls it with the same `tools` interceptors get. Opt-in: a function export is refused today.
   - **b. A JSON folder loader** (`loadPieces`, generalized): a file that does not parse fails the build, naming it;
     skipping it with a warning (today's behaviour, and an empty list for a missing folder) is an option. Sorting
     by a field of the data or by a function, either direction; by file name, lexicographic, by default. The
     portfolio takes the default failure (maintainer).
   - **c. `t(field, lang)`**, a localised field with its fallback.
   - **d. The language switch:** the portfolio's (a click stores the language and goes to the same page in it) and
     the scaffold's (on arrival, a redirect to the stored language) are two halves of one feature; merged, their
     conventions options, the portfolio's script unchanged.
   - Not taken: the localised build date (saves four lines, its output depends on the day; the portfolio keeps its
     own).
10. **Docs:** the README's interceptor and resolver sections, `docs/interceptors-proposal.md` (its header still says
   an interceptor's definition holds a "trigger"), the scaffold's info files.

Each step: tests first, seen to fail; mutants (`node <legacy>/scripts/mutate.js --tool <statico> <mutants.js>`).

## Order of work

1. The suspect (item 6).
2. `src/builtins/markdown.js` and `tools.markdown`.
3. The `statico` resolver namespace.
4. The portfolio moved onto them; its output compared.
5. `relativize-links`.
6. The general resolvers.
7. Docs.

## After this plan

SONATUM's website may redo some of its HTML as Markdown (maintainer, 2026-12-02): `website/` would use
`{{fn:statico.markdown(...)}}`.
