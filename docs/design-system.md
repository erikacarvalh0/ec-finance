# Design System integration

Upstream: https://github.com/erikacarvalh0/erikacarvalho-ds-v1

EC Finance consumes `@erikacarvalho/react` from **erikacarvalho-ds-v1**. Components are imported through per-component entrypoints such as `@erikacarvalho/react/Button`, `/Card`, `/Chart`, `/Icons` and `/Sidebar`. Project adapters live in `src/components/ecds-v1`: `compat.tsx` exposes the field and layout primitives used by forms.

The package has not been published to a registry yet. `npm run setup:ds` runs `scripts/setup-design-system-v1.mjs`, which:

1. fetches the pinned upstream commit (`revision`) into a temporary directory;
2. applies the local patches the pinned revision still needs (icon barrel consolidation and SVG `title` prop types);
3. stamps the revision into the package version (`1.0.0-7a2e49e`). Upstream always says `1.0.0`, and webpack's persistent cache, which Vercel keeps between builds, treats a `node_modules` package as unchanged while its version is the same, so without the stamp a new pin could ship the previous code;
4. builds the package with `npm pack` and installs the tarball without saving it to `package.json`.

The same command runs in CI and in `vercel-build`. The `ECDS v1 setup validation` workflow checks that the installed package comes from erikacarvalho-ds-v1.

## Upgrade steps

1. Review the upstream commit and its changesets.
2. Change `revision` in `scripts/setup-design-system-v1.mjs`. Use a merged commit on upstream `main`, never a moving branch.
3. Run `npm run setup:ds && npm run typecheck && npm test && npm run build`.
4. Review visual differences, accessibility and peer dependency compatibility.
5. Drop any local patch in the setup script once upstream ships the fix; the script throws if a patch no longer applies.

## Future

Publish a semantically versioned package to npm or GitHub Packages and switch to a regular lockfile-tracked dependency.
