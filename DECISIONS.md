# Decisions

Choices made while building Bolpen, with the reason for each. Newest at the bottom of each section.

## Repository and build

- **One `package.json` at the root, no workspaces.** `shared/`, `server/` and `web/` are folders in one TypeScript project. This keeps one lockfile, one `npm ci` in Docker, and one test runner.
- **The server is bundled with esbuild** into `dist/server/index.mjs`, with npm packages kept external. The runtime image only needs `express` and `@noble/ed25519` (`npm prune --omit=dev`). All browser libraries are dev dependencies because Vite bundles them.
- **The web app is built by Vite into `dist/web`** and served by Express on the same port (3000), with every non-API path falling back to `index.html`.
- **The maths grammar is generated at build time** (`npm run gen`, Peggy) and not committed. `build`, `test` and `typecheck` all generate it first.
- **Latest stable versions** of every library at the time of writing (Vite 8, Vitest 5, Preact 11, TypeScript 6, Express 5). The lockfile is committed and includes the Linux (glibc and musl) native binaries, so `npm ci` works in `node:22-alpine`.

## Trust layer

- **SHA-256 uses WebCrypto (`crypto.subtle`)** in both the browser and Node 22, so the exact same `shared/` code hashes on both sides.
- **The server signs with Node `crypto` (Ed25519); everyone verifies with `@noble/ed25519`.** Browser support for Ed25519 in WebCrypto varies, so a small audited pure-JS verifier keeps the in-browser verify page working everywhere.
- **`chainHead` in the signed payload is the genesis hash** (the SHA-256 of the session header). The signature therefore binds the session header, the final event hash, the submission id and the submission time.
- **The answers are bound to the chain through the `submit` event**, which records `answersHash = SHA-256(canonicalJSON(answers))`. Changing the answers after submission breaks verification even if the events are left alone.
- **The paper is bound through `header.paperHash`.**
- **Storage is plain files** under `DATA_DIR/submissions/<id>/` with no database. A re-upload of the same session (same final hash) returns the existing submission instead of creating a duplicate.
