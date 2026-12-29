# Publishing the extension (founder steps)

One-time setup, then a tag per release. Nothing here has been done yet.

## 1. Create the Marketplace publisher

1. Sign in at https://marketplace.visualstudio.com/manage with a Microsoft account (an Azure DevOps organisation is created for you if you have none).
2. Create a publisher with ID `noesis` (the `publisher` field in `package.json`). If `noesis` is taken, choose another ID and change `publisher` in `tools/vscode-lineage/package.json`.

## 2. Create the token (`VSCE_PAT`)

1. In Azure DevOps (https://dev.azure.com), open User settings, then Personal access tokens, then New token.
2. Organization: **All accessible organizations**. Scope: Custom defined, then **Marketplace: Manage**. Expiry: up to one year; put a reminder in your calendar.
3. Copy the token once. Do not paste it into the repo, a file or chat.

## 3. Add it to GitHub

1. In the GitHub repo (Rushilsalian/Noesis), Settings, Environments, New environment: `vscode-marketplace`.
2. Turn on **Required reviewers** and add yourself, so each publish needs your approval.
3. Add the environment secret `VSCE_PAT`.

## 4. Optional: Open VSX

For VSCodium and other editors. Create an account at https://open-vsx.org, claim the `noesis` namespace, create an access token, and add it as environment secret `OVSX_PAT` in `vscode-marketplace`. Without it that job is skipped.

## 5. Release

1. Update `version` (major.minor.patch) and `CHANGELOG.md` in `tools/vscode-lineage`.
2. Merge to main, then tag:

   ```bash
   git tag vscode-lineage-v0.1.0
   git push origin vscode-lineage-v0.1.0
   ```
3. The workflow `vscode-lineage-release.yml` checks the tag against `package.json`, runs typecheck, lint and tests, builds the `.vsix`, checks its contents, then waits for your approval on `vscode-marketplace` before publishing.

## Local check before tagging

```bash
cd tools/vscode-lineage
pnpm build
pnpm exec vsce package --no-dependencies
```

Install the `.vsix` with **Extensions: Install from VSIX...** and open a folder with a `lineage.json` and `.sql` files.

## Notes

- The standalone viewer in the package is copied from `tools/lineage-cli/src/noesis_lineage/viewer/` at build time and checked against its SHA-256. Sync the viewer first if it changed.
- If the Marketplace publisher is not `noesis`, update the publisher in `package.json` and the README links.
