# Agentic Modernisation Workflow

A visual tool that takes a legacy JSP/Java application through modernisation, from first analysis to a deployment plan. Each stage runs as its own Claude Code agent, and people approve the steps that matter.

**[Try the live demo](https://arunreaper.github.io/arun.portfolio.io/workflow-demo/)** in your browser, with nothing to install. Its runs are simulated: stages 1 to 7 show results of a real run on DayTrader 7, and stages 8 to 13 show invented examples.

![The full workflow on the canvas, during a dry run](docs/screenshots/workflow.png)

*The full workflow on the canvas, partway through a dry run (a simulation that starts no agents).*

[Why](#why) · [Stages](#stages) · [Screenshots](#screenshots) · [Status](#status) · [Prerequisites](#prerequisites) · [Start](#start) · [How it works](#how-it-works)

## Why

Many legacy applications still do their job but depend on old, insecure libraries, and their business rules often exist only in the code. Asking an AI to modernise such an application in one go does not work well: long sessions lose track, results vary, and nobody can tell whether the new code still behaves the same.

This tool splits the work up instead:

- **A fresh agent for each stage**, and for each phase of the build, so no session has to hold the whole project.
- **Results passed on as files** that a person can read and check.
- **Fixed code for exact work:** running order, file checks, reading the signed-off rules and recording approvals do not depend on a model.
- **People in control:** the client signs off the business rules, and named people approve the plan, each build phase but the last, the verification and the security fixes.
- **Checkpoints:** the generated code can be taken back to the state before any build phase.

The analysis and build commands come from Anthropic's `code-modernization` plugin for Claude Code. This project adds the visual builder, scheduling, sign-offs, security stages and checks around them.

## Stages

| # | Stage | What it does |
|---|---|---|
| 1 | Intent | Records what the new application should do |
| 2 | Tech-Spec | Records stack, scope and build details, and checks the environment |
| 3 | Assessment | Inventories size, complexity, technical debt and security |
| 4 | Map | Shows dependencies, data flow and entry points as an interactive page |
| 5 | Rules-Extraction | Turns the code into business rules in an Excel or CSV sheet |
| 6 | Rules-Submission | Reads the sheet the client signed off |
| 7 | Modernisation-Brief | Writes a phased plan for approval |
| 8 | Code-Generation | Builds the new code phase by phase: uplift, transform or reimagine |
| 9 | Verification | Checks that old and new behave the same, module by module |
| 10 | SAST Report | Runs SpotBugs, SonarQube, Semgrep and OWASP Dependency-Check |
| 11 | DAST Scan | Runs OWASP ZAP against a test instance |
| 12 | Security-Fix | Fixes the findings and accounts for each one |
| 13 | Deployment | Writes the deployment plan; it deploys nothing |

After Security-Fix, Verification runs again. Stages can be added, removed, reordered, skipped and repeated, and custom agents and If/Else branches can be added.

## Screenshots

These show results of a real run on [DayTrader 7](https://github.com/WASdev/sample.daytrader7), IBM's open-source sample of a stock trading application.

**Map:** how the parts of the legacy application connect.

![Interactive map of the DayTrader modules](docs/screenshots/map.png)

**Rules-Extraction:** 46 business rules, each with its place in the source code, ready for sign-off.

![List of extracted business rules](docs/screenshots/rules.png)

**Modernisation-Brief:** the phased plan (first three phases shown).

![Phases of the modernisation plan](docs/screenshots/brief.png)

**Assessment:** the report opens inside the tool.

![Assessment report](docs/screenshots/assessment.png)

## Status

This is a working prototype for one person on their own computer.

- **Run for real:** stages 1 to 7, on DayTrader 7. These cost about $31 at API prices.
- **Not yet run for real:** stages 8 to 13. Their scheduling, checkpoints and sign-offs are covered by automated tests with stand-in agents.
- **Supported legacy applications:** JSP/Java only.
- **Do not put it on the internet.** It has no login and starts agents that run commands. The [live demo](https://arunreaper.github.io/arun.portfolio.io/workflow-demo/) is a separate static page that starts none.

## Prerequisites

These steps start from a computer with nothing installed. Run the commands in a terminal, and skip any tool whose check in step 5 already works.

| Tool | Needed for |
|---|---|
| Git | Downloading this repository |
| Node.js 22.18 or newer (npm is included) | Running this tool |
| Claude Code, signed in | Every real run: each stage is a Claude Code agent |
| `code-modernization` plugin | Most stages use its commands |
| JDK and Maven | Building and testing the application (Code-Generation, Verification, SAST) |
| Docker | The security scanners (SAST and DAST stages) |

To look around and do a **Dry run**, Git and Node.js are enough.

| Your computer | What to follow |
|---|---|
| macOS | Step 1a |
| Windows 10 or 11 | Step 1b: the tool runs in Ubuntu inside Windows (WSL) |
| Linux | Step 1c |

Steps 2 to 5 are the same for everyone. On Windows, run them in the Ubuntu terminal.

### 1a. Basic tools on macOS

Install [Homebrew](https://brew.sh). It also installs Apple's Command Line Tools, which include Git:

    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

When it finishes, run the commands it prints under "Next steps", so that `brew` is found. Then:

    brew install git node maven
    brew install --cask temurin@21 docker-desktop

Open Docker Desktop once from Applications and finish its setup. It must be running during the scan stages.

### 1b. Basic tools on Windows

Do not run the tool directly in PowerShell or Command Prompt. Stopping an agent and protecting the legacy code from edits rely on macOS/Linux behaviour. Use WSL, which runs Ubuntu inside Windows. The tool has not been tested on WSL yet.

1. Open PowerShell as administrator, install Ubuntu, and restart the computer:

       wsl --install -d Ubuntu

2. Open **Ubuntu** from the Start menu and choose a user name and password when asked.
3. In PowerShell, install Docker Desktop:

       winget install Docker.DockerDesktop

   Start it, then turn on Ubuntu under **Settings > Resources > WSL integration**. It must be running during the scan stages.
4. In the Ubuntu terminal, follow **Ubuntu or Debian** in step 1c, but skip its Docker part.

Keep this repository and the legacy copy in the Ubuntu home folder, not under `/mnt/c`, which is much slower. Your Windows drive is visible in Ubuntu as `/mnt/c`, so you can copy the code over:

    cp -r /mnt/c/Users/<you>/code/payroll-sanitized ~/payroll-sanitized

In the tool, enter the Ubuntu path (`/home/<you>/payroll-sanitized`), not a `C:\` path. Open the tool in your normal Windows browser.

### 1c. Basic tools on Linux

**Ubuntu (22.04 or newer) or Debian (13 or newer)**

    sudo apt update
    sudo apt install -y git curl openjdk-21-jdk maven

The distribution's own Node.js can be too old, so install it from NodeSource:

    curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
    sudo apt install -y nodejs

**Fedora**

    sudo dnf install -y git curl maven adoptium-temurin-java-repository
    sudo fedora-third-party enable
    sudo dnf install -y temurin-21-jdk
    curl -fsSL https://rpm.nodesource.com/setup_24.x | sudo bash -
    sudo dnf install -y nodejs

If your distribution has no JDK 21 package, install one from [Adoptium](https://adoptium.net/installation/linux/).

**Docker, on any of these**

    curl -fsSL https://get.docker.com | sudo sh
    sudo systemctl enable --now docker
    sudo usermod -aG docker $USER

Log out and in again for the last command to take effect. Members of the `docker` group effectively have administrator rights on the computer.

On other distributions, install the same tools with your package manager, and Docker from its [install guide](https://docs.docker.com/engine/install/).

**Every system:** JDK 21 suits a Java 21 target. If your legacy or target application needs another Java version or build tool (such as Ant or Gradle), install that too.

### 2. Install Claude Code

    curl -fsSL https://claude.ai/install.sh | bash

Open a new terminal, then start it and follow the prompts to sign in:

    claude

You need a Claude plan that includes Claude Code, or an Anthropic Console account with API credit. Real runs use that plan or credit. For problems, see the [setup guide](https://code.claude.com/docs/en/setup).

### 3. Install the plugin

Leave Claude Code with `/exit`, then run:

    claude plugin install code-modernization@claude-plugins-official

If the marketplace is not found, add it and repeat the command above:

    claude plugin marketplace add anthropics/claude-plugins-official

### 4. Prepare the legacy application

Make a copy of the JSP/Java application and work only with that copy. Remove these, or replace them with dummy values:

- passwords, keys, tokens and certificates, including those in config files
- personal and client data in SQL scripts, dumps, test data and logs
- internal server names, IP addresses and URLs
- the `.git` folder, whose history can still hold removed secrets

Check that the copy still builds.

The DAST stage also needs a running test instance of the modernised application. Never scan production.

### 5. Check the installation

    git --version
    node --version       # v22.18 or newer
    claude --version
    claude plugin list   # lists code-modernization
    java -version
    mvn -version
    docker info          # fails if Docker is not running

## Start

    git clone https://github.com/ArunReaper/agentic-modernisation.git
    cd agentic-modernisation
    npm install
    npm start

Then open http://127.0.0.1:4400. Try **Dry run** first: it walks through the workflow without starting any agent.

`npm run dev` serves the UI with hot reload on port 5173. `npm test` and `npm run typecheck` run the checks.

### Demo for a website

`npm run build:demo` builds a static page that shows the tool with simulated runs, without a server or an AI. It is the page behind the [live demo](https://arunreaper.github.io/arun.portfolio.io/workflow-demo/). See [demo/README.md](demo/README.md).

## How it works

- `shared/stages.ts`: the stage catalog (command, instructions, form fields, expected files) and templates. Add or change stages here.
- `shared/graph.ts`: layout, validation, branching rules.
- `server/engine.ts`: decides which stage runs next; pause, stop, retry, approve, reply.
- `server/agent.ts`: starts one `claude -p` process per stage and reads its event stream.
- `server/sheet.ts` and `server/results.ts`: fixed-rule steps that no model takes part in: making the rules sign-off sheet, reading it back, reading verdicts and findings, and recording sign-offs.
- `server/checkpoints.ts`: saves and restores the generated code around each build phase.
- `src/`: the React UI. `src/stages/` holds one screen per stage (double-click a stage, or choose **Open stage**).

Stages share a workspace, `workspaces/<workflow id>/`, and pass results on as files. The legacy code is linked there, not copied, and Claude's file tools are denied edits to it. Shell commands are governed by the stage's permission mode, so always use a sanitized copy.
Workflows, run state and logs are in `data/`. Both folders are git-ignored.

The Modernisation-Brief starts only when Rules-Submission has finished or is marked as skipped. If the rule answers change later, its screen says so and offers to update the brief.

Code-Generation runs one agent session per phase of the brief. After each phase the tool checks that the agent wrote a phase report, saves `modernized/` as a checkpoint and waits for a named person to approve. A failed phase can be resumed or repeated without touching finished ones, and **Go back and rebuild** returns the code to the state before a phase. Checkpoints are kept in `data/checkpoints/`, without installed packages and build output. If the brief has no readable phases, one session builds everything.

A stage succeeds only if the agent reports completion and every file listed for the stage exists.

## Licence

[MIT](LICENSE). The `code-modernization` plugin, Claude Code and DayTrader 7 have their own licences and are not included here.
