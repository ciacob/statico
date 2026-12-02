# PLAN — built-in interceptors

Stub, 2026-12-02. To be extended and implemented after SONATUM's website frame is done.

## Intent

statico ships a few interceptors of its own, under the reserved `statico.` prefix, Markdown first. Each is inert
until a site opts in, and trivial to call from a site's own interceptors and resolvers (one line).

## What there is

- Interceptors are step-triggered only (`copy`, `resolve`, `output`); a transform gets `args`, `output`, and
  `tools`, which holds only `log`. statico loads interceptors from `<site>/_interceptors/` alone; it reserves the
  `statico` prefix but ships none.
- Explicit triggering (`"interceptBy"` in any JSON node) was designed, then dropped on 2026-05-22 (03a8f3c): the
  engine validated `interceptBy` references but never ran them. The music portfolio's `md-to-html`, an explicit
  interceptor, was reverted the same day.
- Markdown lives in the music portfolio's `resolve-piece-content` (`marked`): a field taken as inline HTML (passed
  through), an `.html` or `.md` file, or inline Markdown; piece pages only.

## Open questions

- How a site opts in, and how its code reaches a built-in (`tools`, a required module, a resolver namespace).
- Markdown rendering: `marked` (statico's first dependency) or a renderer of statico's own.
- Which other built-ins earn their keep (the portfolio's `relativize-links` is a candidate).
