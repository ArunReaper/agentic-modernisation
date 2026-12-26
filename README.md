# Modernisation Workflow Builder

A visual builder that takes a legacy JSP/Java application through modernisation stages. Each stage runs as its own Claude Code agent.

## Start

Needs Node 22.18+, Claude Code (signed in) and the `code-modernization` plugin.

    npm install
    npm start        # http://127.0.0.1:4400

`npm run dev` serves the UI with hot reload on port 5173. `npm test` and `npm run typecheck` run the checks.

## How it works

- `shared/stages.ts`: the stage catalog (command, instructions, form fields, expected files) and templates. Add or change stages here.
- `shared/graph.ts`: layout, validation, branching rules.
- `server/engine.ts`: decides which stage runs next; pause, stop, retry, approve, reply.
- `server/agent.ts`: starts one `claude -p` process per stage and reads its event stream.
- `server/sheet.ts` and `server/results.ts`: fixed-rule steps that no model takes part in: making the rules sign-off sheet, reading it back, reading verdicts and findings, and recording sign-offs.
- `src/`: the React UI. `src/stages/` holds one screen per stage (double-click a stage, or choose **Open stage**).

Stages share a workspace, `workspaces/<workflow id>/`, and pass results on as files. The legacy code is linked there, not copied, and Claude's file tools are denied edits to it. Shell commands are governed by the stage's permission mode, so always use a sanitized copy.
Workflows, run state and logs are in `data/`. Both folders are git-ignored.

A stage succeeds only if the agent reports completion and every file listed for the stage exists.
