# Intent: DayTrader

Date: 2026-12-27
Source: `intent.md` at the workspace root. This stage ran without pop-ups; anything the person did not say is an open item below, not a decision.

## The person's words (verbatim)

> Modernise DayTrader 7 to Java 21 and Spring Boot. Keep login, portfolio, quotes, and buying and selling working exactly as they do today. All the functionalities should keep working as they were in the legacy application.

## Goal

**Transform**: rewrite in a different technology, module by module.

The person did not use this word; it is this stage's reading. Java 8 to 21 alone would be an uplift, but the move from a Java EE 7 server to Spring Boot replaces the EJB, message-driven bean, JNDI and server configuration layers. It is not a "reimagine", because behavior must stay the same.

## From and to

| | From (read in the code) | To |
|---|---|---|
| Language | Java 8 (`maven.compiler.source` 1.8 in the ejb and web `pom.xml`) | Java 21 (person's choice) |
| Platform | Java EE 7 on Open Liberty, packaged as an EAR | Spring Boot (person's choice; version proposed below) |
| Features enabled in `server.xml` | EJB 3.2, Servlet 3.1, JSF 2.2, JPA 2.1, MDB 3.2 and JMS, CDI 1.2, WebSocket 1.1, Concurrency 1.0, JSON-P 1.0, Bean Validation 1.1 | Equivalents to be chosen in the brief |
| Database | Embedded Derby 10.14.2.0 by default; DB2 files are also present | Not stated (open item 3) |

Code: `legacy/DayTrader`, a link to the original folder. 108 Java files, 18,252 lines including comments and blanks; 24 JSP, 15 XHTML and 19 HTML files. Three Maven modules: `daytrader-ee7-ejb`, `daytrader-ee7-web`, `daytrader-ee7` (the EAR). No `test` directory was found.

## What must stay true

1. Login, portfolio, quotes, buying and selling work "exactly as they do today".
2. "All the functionalities should keep working as they were in the legacy application." Read literally, this covers everything, including:
   - registration, account and profile update, home page, market summary, logout;
   - both web interfaces: JSP/servlet (`/app`) and JSF (`*.faces`);
   - both runtime modes (`Full EJB3`, `Direct (JDBC)`) and all three order modes (`Sync`, `Async_2-Phase`, `Async_ManagedThread`);
   - the configuration page, database build and reset, and the load scenario servlet;
   - the market summary WebSocket, quote price publishing and order alerts;
   - the `Ping*` benchmark primitives (open item 1).

Working rule: any difference from legacy behavior, including known quirks, goes to a person to accept. It is not fixed silently.

## Target versions

| Component | Version | Support ends | Checked (source, date) | Status |
|---|---|---|---|---|
| Java (Eclipse Temurin builds) | 21 LTS (person's choice; latest 21.0.13.1+2) | At least September 2031 | adoptium.net/support and endoflife.date, 2026-12-27 | supported |
| Spring Boot | 4.2 (latest 4.2.1; proposed, the person named no version) | 2027-12-31 (free support) | api.spring.io, endoflife.date, Maven Central, 2026-12-27 | supported |

- They fit together: Spring's system requirements page says Spring Boot 4.2.0 needs at least Java 17 and works up to Java 27 (checked 2026-12-27).
- Support for Java 21 varies by vendor. Oracle JDK 21 is listed until 2028-09-30 (endoflife.date only).
- Java 25 is a newer LTS (Temurin until 2033-09-30, endoflife.date). Java 21 is kept because the person chose it.
- Spring Boot 3.5 is out of free support since 2026-06-30, and 4.0 ends on 2026-12-31, so neither is proposed.
- Database, messaging and JSF versions were not looked up; they depend on the open items.

## Open items

None of these blocks preflight, assess or map. Settle them no later than the brief.

| # | Not stated | Default until a person decides |
|---|---|---|
| 1 | Are the `Ping*` benchmark primitives in scope? The `prims` packages hold 54 of the 108 Java files, and some exist only to test Java EE features (EJB, JNDI, CDI). | In scope, as "all the functionalities" says. Where Spring Boot has no equivalent feature, the brief must propose what "the same" means. |
| 2 | Must the JSF pages stay JSF and the JSP pages stay JSP, or is the same look and behavior enough? | Same URLs (context root `/daytrader`), form fields, page content and flow; the view technology is left to the brief. |
| 3 | Which database: Derby, DB2 or another? Must existing data carry over? | Keep Derby as the default and keep the schema; treat DB2 support as in scope. |
| 4 | Must the old system keep running during the move? | Not assumed. The legacy code is left untouched either way. |
| 5 | Do known weaknesses stay? Example: login compares plain-text passwords, and a failed login puts the stored password in the error message (`AccountDataBean.java`, `login`, line 243). | Preserve behavior; list each weakness for a person to decide. |
| 6 | Should a security review come before the build? | Not requested. `harden` runs at the end. |
| 7 | Is Spring Boot 4.2 acceptable, or is another version required? | 4.2 |
| 8 | Is matching performance required? DayTrader is a benchmark and ships JMeter files. | No performance target; only behavior is compared. |
| 9 | Deployment form: runnable JAR, WAR or container? Do the Docker and Kubernetes files need to be carried over? | Left to the brief. |
