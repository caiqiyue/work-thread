# Contributing to cldex

Use Node.js 22 or newer and npm. Clone [work-thread](https://github.com/caiqiyue/work-thread), run `npm ci`, then `npm run dev`.

## Development

- Develop on `main` and submit pull requests against `main`.
- Keep changes focused and add regression tests for behavior changes.
- Reuse existing helpers described in [CLAUDE.md](CLAUDE.md).
- See [ARCHITECTURE.md](ARCHITECTURE.md) and [BUILDING_WINDOWS.md](BUILDING_WINDOWS.md) for implementation and platform guidance.

## Verification

Before submitting, run formatting, `npm run lint`, `npm run lint:eslint`, and relevant tests with `npm test -- <test paths>`. GitHub CI runs tests on Windows and Ubuntu.

## Releases

This project is under development. Packaging is manual and is performed only when requested. Upstream release branches, signing credentials, telemetry configuration and registry publishing workflows are not used.

## Attribution

Preserve [LICENSE](LICENSE), existing copyright notices and [UPSTREAM.md](UPSTREAM.md) when redistributing source.
