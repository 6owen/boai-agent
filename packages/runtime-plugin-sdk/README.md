<!--
[INPUT]: BOAI ACP declaration and host callback types.
[OUTPUT]: Private SDK package and standalone project instructions.
[POS]: Also included in the local SDK tarball.
[PROTOCOL]: Keep spec 26/04 and package exports aligned.
-->
# BOAI Runtime Plugin SDK

External employees implement standard ACP over stdio in an independently selected program. Declare `"driver": { "kind": "builtin", "id": "acp" }` in the manifest. BOAI uses Mastra to connect to the verified executable. Existing module manifests remain readable for inventory and removal. The host no longer imports provider code.

- `@boai/runtime-plugin-sdk/manifest` exports manifest and configuration schemas.
- `@boai/runtime-plugin-sdk` exports host data types and the declaration version. The manifest uses API version 2. ACP protocol negotiation is separate.
- Model credentials for bundled adapters stay private to the host. External agents manage their own model access.

From BOAI, run `pnpm plugin:create /absolute/new-directory` to generate the Text Inspector example with a local SDK tarball. Run `pnpm install --ignore-scripts`, `pnpm build` and `pnpm check` inside it. Install the generated declaration directory and select its sibling executable in the launch profile. Preflight never executes the program. This SDK remains private.
