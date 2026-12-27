# cldex release runbook

cldex is currently developed on `main`. Packaging and publishing require an explicit maintainer request. There is no automatic release, signing, package-registry or system-package submission workflow.

## Before packaging

1. Verify the working tree and requested version.
2. Run formatting, type checks, ESLint and relevant tests.
3. Confirm CI passes on Windows and Ubuntu.
4. Confirm private harness files, credentials and user data are excluded.
5. Verify cldex names, icons and repository update targets.

## Manual packaging

Use the platform-specific `package:win`, `package:mac` or `package:linux` npm script only when packaging is requested. Configure project-owned signing credentials when signed builds are required. Smoke-test the resulting application before distribution.

## Publishing

Upload artifacts only with explicit authorization. Do not reuse upstream telemetry, signing identities, registry names or package-manager identifiers. Retain the AGPL license and upstream copyright notices.
