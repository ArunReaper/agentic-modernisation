# Preflight: DayTrader

Date: 2026-12-27
Source: `legacy/DayTrader`
Target checked: Java 21, Spring Boot, React

**Result: ready.** The legacy application builds and runs here, and so does the target stack. The gaps below do not block `assess`.

## Answers

Recorded verbatim from the person.

**1. Scope: is this the complete system, or one slice of a larger codebase?**
> This is the whole system.

**2. Build and test locally: can this environment restore, build and run the tests? How long does the full CI pipeline take?**
> Yes you can.

Open item: the CI duration was not given.

**3. Bespoke build infrastructure: is there organization-specific build or dependency machinery?**
> No

**4. Prior attempts: has anyone tried to modernize this before? What went wrong?**
> No

**5. Off limits: is anything not allowed to change in this pass?**
> No

Also given: application name "DayTrader"; current stack "Java 8, JSP"; target stack "Java 21, Spring boot, React".

## Scope boundary (Check 6)

Standalone. There is no repository, parent POM or solution above the folder, and no symlink or POM path inside it points outside. This agrees with answer 1. No inbound consumers were found in the source.

## React is new since INTENT.md: settle this in the brief

`INTENT.md` names Java 21 and Spring Boot only, and its default is to keep the same URLs, form fields, page content and flow. The target stack now includes React. The two pull apart, because the legacy pages are rendered on the server (24 JSP, 15 JSF XHTML, 19 HTML files).

A person must decide, no later than the brief:

1. Does React replace both web interfaces (JSP under `/app` and JSF under `*.faces`), or only one?
2. Must the old URLs and form posts keep working? The JMeter scripts drive the application over HTTP.
3. Are the `Ping*` pages, which exist to exercise servlets, JSP and JSF, also rebuilt in React?

Default until then: React replaces both interfaces with the same content and flow. Because the HTML will differ, `verify` would compare data and behavior, not markup.

## Checks

| # | Check | Status | Found | Fix |
|---|---|---|---|---|
| 1 | Stack | ✅ | Java 8 / Java EE 7 on Open Liberty, Maven, EAR with 3 modules. 108 Java files (18,252 lines), 24 JSP, 15 XHTML, 19 HTML | None |
| 2 | Analysis tools | ⚠️ | `python3` 3.14.3 present. `scc`, `cloc` and `lizard` missing | `brew install scc` and `python3 -m pip install lizard` |
| 3a | Build definition | ⚠️ | `.travis.yml` is stale: it uses a Maven profile (`online-its`) that no POM defines. Dependencies come from Maven Central | Follow the README (`mvn install`, then `mvn liberty:run`) |
| 3b | Legacy toolchain | ✅ | Compiles, packages and runs on JDK 8 (details below) | None |
| 3c | Target: Java 21 and Spring Boot | ✅ | Throwaway project built on Spring Boot 4.2.1; 1 of 1 tests passed on Java 21.0.9 | Update the JDK: 21.0.13.1 is the latest |
| 3d | Target: React | ⚠️ | Throwaway project built and 1 of 1 tests passed, but the installed Node.js 25.2.1 is out of support | Install Node.js 24 or 26 (LTS) |
| 4 | Source completeness | ✅ | Descriptors, DDL and entity mappings present; nothing missing that the build needs | None |
| 5 | Optional context | ⚠️ | No telemetry source and no git history | Optional: supply a clone with history |
| 6 | Scope boundary | ✅ | Standalone | None |
| 7 | Source protection | ✅ | Deny rules cover the link and its target | None |

### Check 2: what is lost

- Without `scc` or `cloc`, line counts and complexity fall back to `find` and `wc`, and the COCOMO index is coarser.
- `lizard` matters only for `assess --portfolio`. Use pip: the Homebrew formula called `lizard` is an unrelated compression tool.

### Check 3: legacy, run on a scratch copy

- **Level 1:** `javac` on `Log.java` with JDK 1.8.0_471: passed.
- **Level 2:** `mvn package` on all three modules: passed in 28 s, producing `daytrader-ee7.ear`.
- **Beyond level 2:** `mvn liberty:run` started the application on port 9082. Seven sampled pages (JSP, JSF, servlet, configuration, static) returned HTTP 200. Login as `uid:0`, the portfolio page and a quote lookup worked against the bundled Derby database. Buying, selling, the asynchronous order modes and WebSocket were not tried.
- **There are no tests to run.** The build runs zero tests, so all equivalence tests must be written.
- **A dual run is possible:** JDK 8 and JDK 21 are both here, so old and new can be compared live.
- **The Liberty version is not pinned.** The plugin downloaded the newest, 26.0.0.11. Pin that version in the comparison setup so the baseline does not move.
- **Known weakness, confirmed on the running application:** a wrong password returns an error page containing the stored password (`Incorrect password-->uid:0:****`). This is open item 5 in `INTENT.md`.

### Check 3: target versions

| Component | Version | Support ends | Checked (source, date) | Status |
|---|---|---|---|---|
| Java (Eclipse Temurin) | 21 LTS (latest 21.0.13.1+2) | 2031-09-30 | endoflife.date, 2026-12-27 | supported |
| Java (Microsoft build, installed here) | 21.0.9 (latest 21.0.13.1) | 2028-09-30 | endoflife.date, 2026-12-27 | supported, patches behind |
| Spring Boot | 4.2 (latest 4.2.1) | 2027-12-31 | endoflife.date, Maven Central, 2026-12-27 | supported |
| React | 19 (latest 19.3.1) | none published | endoflife.date, npm, 2026-12-27 | supported |
| Node.js (build tool) | 24 LTS (latest 24.24.0) | 2028-04-30 | endoflife.date, 2026-12-27 | supported |
| Node.js (installed here) | 25.2.1 | 2026-06-01 | endoflife.date, 2026-12-27 | out of support |

- Node.js 26 is a newer LTS (until 2029-04-30). Only 24 was tested.
- On Node 25, `vitest` 5.1.2 and `jsdom` 31.3.0 warn that the version is unsupported, although the test passed. On Node 24.24.0 the same project built and passed with no warning.
- The person named no version for Spring Boot or React; these are proposals.
- The Spring Boot proof covered a web endpoint only, not database, messaging or WebSocket.

### Check 4: details

- **Present:** `web.xml`, `ejb-jar.xml`, `persistence.xml`, `faces-config.xml`, IBM binding files, three Liberty `server*.xml` files, Kubernetes files, z/OS DB2 JCL, and DDL for Derby, DB2, DB2 for i and Oracle.
- **Missing:** 3 files linked only from the documentation pages: `WEBSPHERE_18P_UNIX.GIF`, `tradeTech.pdf`, `tradeUML.pdf`.
- **Binary only:** `db2jars/db2jcc4.jar` (IBM's DB2 driver) and the prebuilt Derby database in `daytrader-ee7/resources/data/tradedb`.
- **`web.xml` declares login roles, but `server.xml` enables no security feature.** Pages opened without a container login in the run above. The target must not start enforcing those roles by accident.
- **DB2 cannot be tested here now:** no DB2 server was found and the Docker daemon is not running. Start Docker if DB2 support must be proven.

### Check 5: details

- Connected services are document and calendar tools; none is a monitoring source.
- Without git history, risk ranking cannot use change frequency.

### Check 7: details

`.claude/stage-settings.json` in the workspace denies `Edit(/legacy/**)` and the same rule for the folder it links to. The standard project settings files do not exist, so a session started without the stage settings would not have these rules.

These rules cover Claude's file tools and the shell commands it recognizes, not a script that opens files itself. The hard guarantee is the operating system: a read-only mount or a sandbox. Managed organization settings were not read.

## Verdict per command

| Command | Verdict | Why |
|---|---|---|
| `assess` | Ready-with-gaps | No `scc` or `cloc`, so metrics are coarser |
| `map`, `extract-rules` | Ready | Python and complete source are present |
| `brief` | Ready | Once the discovery files exist; it must settle the React questions |
| `transform`, `reimagine` | Ready-with-gaps | The target builds here; move to Node.js 24 or 26 first |
| `harden` | Ready-with-gaps | No security scanner found (`semgrep`, `spotbugs`, `trivy`, `dependency-check`), so findings come from code reading |
| `uplift` | Not the chosen route | This is a rewrite. Both runtimes are present and there are no inbound consumers, but OpenRewrite was not found |

## Fix first

Nothing is red. The most useful fix is replacing Node.js 25 with an LTS version (24 or 26) before the React build. For better metrics in the next stage, run `brew install scc`.

Next step: `/code-modernization:modernize-assess DayTrader`
