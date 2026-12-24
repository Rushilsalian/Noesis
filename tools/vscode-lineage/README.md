# Lineage by Noesis for VS Code

See what breaks if you change the SQL object you have open. The extension reads a `lineage.json` from your workspace and shows the upstream and downstream impact of the procedure, view, function, trigger or table in the active `.sql` file.

It is free (Apache-2.0), works offline, and sends nothing anywhere: no network calls, no telemetry.

## What you get

- **Impact tree.** The Lineage view in the activity bar lists what the open object depends on (upstream) and what depends on it (downstream), several hops deep.
- **CodeLens.** Above each `CREATE` or `ALTER` statement: `3 readers · 1 writer · impacts 12` for a table, `reads 2 · writes 1 · impacts 7` for a procedure, view or function.
- **Status bar.** The object at the cursor and how many objects it impacts. Click it to open the tree.
- **Hover.** Hover an object name in any `.sql` file to see its kind and its readers and writers.
- **Column impact.** Pick a column in the tree toolbar to trace where it comes from and what it feeds, through views, procedures, variables and parameters.
- **Open in viewer.** The full graph in a VS Code tab, using the same offline viewer as the Lineage CLI. It cannot reach the network (Content-Security-Policy `connect-src 'none'`).

## Get started

1. Create `lineage.json` with the free CLI, from your `.sql` files or a database:

   ```bash
   uvx noesis-lineage scan-files ./db --dialect tsql -o lineage.json
   ```

   Or run **Noesis Lineage: Rebuild lineage.json with the CLI** from the Command Palette.
2. Open a `.sql` file. The file is matched to a graph object by its `CREATE`/`ALTER` header, or by the object's source file and line when the graph records them.
3. Open the **Lineage** view in the activity bar.

The extension watches `lineage.json` and reloads when it changes.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `noesisLineage.graphPath` | `lineage.json` | Path to the graph. If it is missing, the workspace is searched. |
| `noesisLineage.cli.command` | `["uvx", "noesis-lineage"]` | Program and arguments that start the CLI. User settings only. Use `["noesis-lineage"]` if you installed it yourself. |
| `noesisLineage.scan.sourceFolder` | `.` | Folder of `.sql` files for the rebuild command. |
| `noesisLineage.scan.dialect` | `tsql` | `tsql`, `postgres`, `mysql`, `oracle`, `snowflake` or `ansi`. |
| `noesisLineage.scan.rescanOnSave` | `false` | Rebuild the graph when a `.sql` file is saved. |
| `noesisLineage.impact.maxDepth` | `8` | How many hops the counts and the tree follow. |
| `noesisLineage.codeLens.enabled` | `true` | Show the CodeLens. |
| `noesisLineage.statusBar.enabled` | `true` | Show the status bar item. |

## Privacy and safety

- The extension makes no network requests and collects no telemetry.
- It runs the CLI only when you run the rebuild command (or turn on scan on save), in a trusted workspace, without a shell. The first run of `uvx` may download the CLI from PyPI; that is `uv`, not this extension. Install the CLI yourself to avoid it.
- In an untrusted workspace the extension only reads `lineage.json`; running the CLI is disabled.
- Impact comes from the graph only. Objects used by application code or dynamic SQL may not appear.

## Links

Lineage by Noesis: https://lineage.usenoesis.dev. Licence: Apache-2.0.
