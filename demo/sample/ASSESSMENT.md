# Assessment: DayTrader

Date: 2026-12-27
Code: `legacy/DayTrader`

## Executive Summary

DayTrader 7 is IBM's sample stock-trading application, built to benchmark Java EE 7 servers: about 20,900 lines of application code, 10,400 of them Java. The code is small, but **the risk is high**: there are no automated tests, and the application contains two brokerage implementations that behave differently. It also has security holes that let anyone who can reach it wipe the database or read a user's password. **Recommendation: rewrite it piece by piece on Java 21, Spring Boot and React (`transform`)**, using the shipped default configuration as the definition of "works as today". Several of today's behaviors are defects, so before the build a person must decide which to keep.

## How to read this

Findings come from reading the code; nothing was built or run in this stage. Where preflight saw something on the running application, the text says so. "Inferred" marks a conclusion that needs a runtime test.

| Prefix | Path under `legacy/DayTrader/` |
|---|---|
| `EJB/` | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/` |
| `WEB/` | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/` |
| `APP/` | `daytrader-ee7-web/src/main/webapp/` |
| `LIB/` | `daytrader-ee7/src/main/liberty/config/` |

## System Inventory

### Size

`scc` and `cloc` are not installed. A script counted code lines (no blanks or comments) and Java decision keywords (`if`, `for`, `while`, `case`, `catch`, `&&`, `||`, `?`), so the figures are approximate.

| Language | Files | Code lines |
|---|---|---|
| Java | 108 | 10,442 |
| JSP | 24 | 4,337 |
| JSF XHTML | 15 | 3,591 |
| HTML | 19 | 1,744 |
| SQL and DDL | 5 | 532 |
| CSS | 2 | 265 |
| **Application total** | **173** | **20,911** |
| JMeter load tests | 2 | 5,220 |
| WebSphere admin scripts (Python) | 3 | 1,425 |
| XML | 17 | 1,253 |
| JCL, YAML, properties | 13 | 469 |

The benchmark primitives (`WEB/prims`) are half of the Java files (54 of 108) but only 27% of the Java code lines.

### Most complex files

| File | Decision points | Code lines |
|---|---|---|
| `EJB/direct/TradeDirect.java` | 151 | 1,439 |
| `EJB/ejb3/TradeSLSBBean.java` | 58 | 526 |
| `EJB/TradeAction.java` | 48 | 308 |
| `WEB/TradeConfigServlet.java` | 47 | 233 |
| `EJB/util/TradeConfig.java` | 44 | 474 |
| `WEB/TradeServletAction.java` | 35 | 238 |

All Java together has 835 decision points, about 80 per 1,000 lines. `TradeDirect` alone holds 18% of them.

### Technology

| Area | Found | Evidence |
|---|---|---|
| Language | Java 8 | `daytrader-ee7-ejb/pom.xml`, `daytrader-ee7-web/pom.xml` |
| Platform | Java EE 7 on Open Liberty: EJB 3.2, JPA 2.1, JSF 2.2, Servlet 3.1, MDB 3.2 and JMS, CDI 1.2, WebSocket 1.1 | `LIB/server.xml:2-16` |
| Vendor lock-in | No WebSphere API imports in the code; the coupling is in configuration. 92 of 108 Java files import `javax.*` | `LIB/server*.xml`, `ibm-*-bnd.xml` |
| Build | Maven, 3 modules, packaged as an EAR. The Liberty version is not pinned | `pom.xml`, `daytrader-ee7/pom.xml` |
| Data | 6 tables, 5 JPA entities. Embedded Derby 10.14.2.0 by default; DDL also for DB2, DB2 for i and Oracle | `APP/dbscripts/*/Table.ddl`, `EJB/entities/` |
| Integration | One JMS queue (orders), one JMS topic (price changes), one WebSocket (market summary). No REST or SOAP endpoints | `LIB/server.xml`, `WEB/websocket/` |
| User interfaces | JSP under `/app`, an image-based JSP variant, and JSF under `*.faces` | `APP/` |
| Tests | None: no JUnit dependency and no test directory. Two JMeter load plans exist | `jmeter_files/` |

## Architecture at a Glance

The diagram is in `ARCHITECTURE.mmd`.

| # | Domain | Main files | Role |
|---|---|---|---|
| 1 | Servlet and JSP UI | `WEB/TradeAppServlet.java`, `WEB/TradeServletAction.java`, `WEB/OrdersAlertFilter.java`, `APP/*.jsp` | Default interface, driven by `/app?action=...` |
| 2 | JSF UI | `WEB/jsf/*`, `APP/*.xhtml` | Second interface over the same services |
| 3 | Service facade | `EJB/TradeAction.java`, `EJB/TradeServices.java` | Picks the implementation; changes the quote price after each trade |
| 4 | EJB3/JPA brokerage | `EJB/ejb3/TradeSLSBBean.java`, `MarketSummarySingleton.java` | **Default** implementation |
| 5 | Direct JDBC brokerage | `EJB/direct/*` | Alternative implementation. Also runs table creation and reset in **every** mode |
| 6 | Async orders and streaming | `EJB/ejb3/DT*MDB.java`, `EJB/util/CompleteOrderThread.java`, `WEB/websocket/*` | Queue, topic, managed thread, live prices |
| 7 | Data model | `EJB/entities/*`, `EJB/beans/*`, `APP/dbscripts/*` | Accounts, profiles, holdings, orders, quotes, key table |
| 8 | Admin and load generation | `WEB/TradeConfigServlet.java`, `WEB/TradeBuildDB.java`, `WEB/TradeScenarioServlet.java` | Runtime switches, database build and reset, simulated users |
| 9 | Global configuration | `EJB/util/TradeConfig.java`, `APP/properties/daytrader.properties` | JVM-wide settings read everywhere |
| 10 | Web primitives | `WEB/prims/*`, `APP/Ping*` | Stand-alone micro-benchmarks |
| 11 | Packaging and deployment | `LIB/server*.xml`, `Dockerfile`, `Containerfile_db2`, `deploy/*.yaml`, `scripts/*.py` | Liberty, container and Kubernetes setup |

**The shipped default** (`APP/properties/daytrader.properties`): EJB3 mode, synchronous orders, JSP interface, order alerts on, long-run mode on. **Use this path as the reference for "exactly as today"**, because the other modes give different results.

**Two behaviors that are easy to miss:**
- Cash moves when an order is **placed**. Completing it only creates or removes the holding and closes the order (`EJB/ejb3/TradeSLSBBean.java:146,203,290,304`).
- JMS is used even with synchronous orders, because every price change is published to the topic.

## Production Runtime Profile

No telemetry available. Preflight found no monitoring source, so there are no response times to report and no domain can be ranked by runtime variance.

## Technical Debt

Ranked by what matters most for the rewrite.

| # | Debt | Evidence | What to do |
|---|---|---|---|
| 1 | **Two implementations that disagree** (details below) | `EJB/direct/TradeDirect.java` (2,120 lines), `EJB/ejb3/TradeSLSBBean.java` | One service that follows the EJB3 behavior; turn each difference into a test or a signed-off change |
| 2 | **Settings and the active service are shared, mutable statics.** One request to `/config` or `/TestServlet` changes the mode for all users | `EJB/util/TradeConfig.java`, `EJB/TradeAction.java:64`, `WEB/TestServlet.java:79` | Immutable configuration and injected services |
| 3 | **Failed async orders keep the money.** The account is debited or credited first; if completion fails, the order stays `open`, with no refund. The retried message is dropped because the code assumes the order was cancelled | `EJB/ejb3/DTBroker3MDB.java:73-76`, `EJB/ejb3/TradeSLSBBean.java:299-302`, `EJB/direct/TradeDirect.java:438-441,1915-1926` | Decide whether async modes are needed; if so, make completion reliable and reversible |
| 4 | **Balance changes can be lost.** The default mode reads, calculates and writes the balance with no lock or version check. Two trades at once on one account could lose one (inferred) | `EJB/ejb3/TradeSLSBBean.java:144-146,201-203` | Lock the account row or update it atomically |
| 5 | **Errors are swallowed or shown as success.** JSF registration reports success after an exception; JSF buy can show the previous order. 131 broad `catch` lines outside the primitives | `WEB/jsf/TradeAppJSF.java:115-125`, `WEB/jsf/QuoteJSF.java:98-102` | Defined error responses, agreed before the React client is built |
| 6 | **Money arithmetic has visible quirks.** Gain percent is always a whole number, because rounding happens before multiplying by 100. A fractional quantity can make the home page fail | `EJB/util/FinancialUtils.java:32,40,55` | One money utility; fix today's displayed values in tests before changing anything |
| 7 | **Viewing pages deletes order history.** With default settings, closed orders are deleted once shown as alerts. This happens even when the login fails | `EJB/ejb3/TradeSLSBBean.java:385-387`, `WEB/OrdersAlertFilter.java:73-81` | Ask whether this is intended; make it an explicit action after login |
| 8 | **Two ID generators share one table.** They may hand out the same ID when modes are mixed (inferred). A JDBC allocation also commits the caller's unfinished transaction | `EJB/direct/KeySequenceDirect.java:60-98`, `EJB/entities/OrderDataBean.java:65` | Database sequences starting above every existing ID |
| 9 | **Java EE coupling.** 92 files use `javax.*`; JNDI names are hardcoded; the build targets Java 8 | `EJB/TradeAction.java:115-116` | Replaced by the rewrite; rebuild only what is in scope |
| 10 | **Three copies of each main screen, with logic inside the pages.** They already behave differently | `APP/portfolio.jsp:177-196`, `APP/displayQuote.jsp:22-24` | One React interface; calculations stay on the server |

### Where the two implementations differ

| Operation | EJB3 (default) | Direct JDBC |
|---|---|---|
| Wrong password | Error page | Back to the welcome page with a message |
| Selling a holding that is gone | A `cancelled` order | Fails with a null pointer error (`EJB/TradeAction.java:302`) |
| Order history | All orders | First 5, in no defined order |
| Closed orders shown as alerts | Deleted (default settings) | Marked `completed` |
| List all quotes | Works | Never returns the rows: the loop condition is inverted (`EJB/direct/TradeDirect.java:848`) |
| Market summary | Refreshed every 20 seconds, fixed | Configurable interval; starts with random data |

**Probably broken today (inferred):** EJB3 mode with managed-thread orders. It casts the looked-up service to a class that the container does not expose (`EJB/util/CompleteOrderThread.java:53`).

## Security Findings

The credential inventory is kept in a separate, private file.

**Is a login needed to reach these?** `web.xml` asks for one on every page, but no server file enables a security feature. Preflight opened pages, including configuration, without a server login. "No login" below rests on that.

| CWE | Severity | Finding | Location |
|---|---|---|---|
| CWE-306 | **Critical** | Anyone can reset, rebuild or drop the database with one request; no login. The JSF configuration page has the same gap | `WEB/TradeConfigServlet.java:273-337`, `WEB/jsf/JSFLoginFilter.java:69-70` |
| CWE-209 | **Critical** | A wrong password returns an error page showing the user's **real** password. Confirmed by preflight on the running application | `EJB/entities/AccountDataBean.java:246-248`, `APP/error.jsp:73,98` |
| CWE-639 | **Critical** | Account takeover: the JSF account page lets a logged-in user change the user ID and overwrite someone else's password | `APP/account.xhtml:332`, `WEB/jsf/TradeAppJSF.java:128-142` |
| CWE-639 | High | A user can sell another user's holding and receive the money; ownership is never checked | `EJB/ejb3/TradeSLSBBean.java:174-203`, `WEB/TradeAppServlet.java:162-164` |
| CWE-639 | High | A failed login still deletes the named user's closed orders; no login | `WEB/OrdersAlertFilter.java:73-81` |
| CWE-840 | High | Buying a negative quantity adds cash. There is no check for sufficient funds | `EJB/ejb3/TradeSLSBBean.java:139-146` |
| CWE-256 | High | Passwords and card numbers are stored in plain text | `EJB/entities/AccountProfileDataBean.java:44-57` |
| CWE-1392 | High | All seeded users (15,000 by default) share one password, pre-filled on the login page | `WEB/TradeBuildDB.java:141`, `APP/welcome.jsp:75` |
| CWE-79 | High | Script injection through registration, error, account and home pages | `APP/register.jsp:27-32,73`, `APP/error.jsp:95-98`, `APP/account.jsp:280-334` |
| CWE-352 | High | No protection against forged requests: trades and profile changes work through a plain link | `WEB/TradeAppServlet.java:84-182` |
| CWE-522 | High | The account page sends the stored password back to the browser | `APP/account.jsp:297,315`, `APP/account.xhtml:347` |
| CWE-319 | High | Logins travel over unencrypted HTTP on all network interfaces | `LIB/server.xml:19` |
| CWE-250 | High | The DB2 container runs privileged, and the namespace's default account gets the same right | `deploy/tradedb.yaml:35`, `deploy/db2-role-n-sa.yaml:12-20` |
| CWE-798 | High | Credentials are committed to the source, including a DB2 password (`pa****`) | `deploy/db2-secret.yaml:8`, `scripts/daytrader_SILENT_singleServer.py:65,80` |
| CWE-306 | Medium | `/TestServlet` changes the mode for everyone and inserts quotes; no login | `WEB/TestServlet.java:32,79-82` |
| CWE-20 | Medium | New users choose their own opening balance | `WEB/TradeServletAction.java:543-545` |
| CWE-384, CWE-307 | Medium | The session ID is not renewed at login; login attempts are not limited | `WEB/TradeServletAction.java:309-349` |
| CWE-598, CWE-532 | Medium | Passwords appear in URLs and logs | `APP/register.jsp:64`, `EJB/direct/TradeDirect.java:1427-1428` |
| CWE-400, CWE-918 | Medium | Some primitives can exhaust memory or make the server call other hosts | `WEB/prims/PingSession3.java:108-131`, `WEB/prims/PingReentryServlet.java:65-108` |
| CWE-829 | Medium | Container images come from personal accounts, without pinned versions | `deploy/daytrader7-deploy.yaml:8`, `deploy/tradedb.yaml:43` |

**Not found:** SQL injection (queries use bound parameters), command injection, unsafe deserialization, private keys.

**Known vulnerabilities in dependencies.** Looked up by version in the OSV database on 2026-12-27; no full scanner was run.

| Component | Version | Known issues | Relevance here |
|---|---|---|---|
| Apache Derby | 10.14.2.0 | CVE-2022-46337 (critical) | Concerns LDAP login to Derby, which is not configured here |
| Dojo, loaded from a CDN | 1.7.12 | CVE-2020-5258 and CVE-2021-23450 (high), CVE-2015-5654 (moderate) | Used by the market summary and WebSocket pages; disappears with React |
| `taglibs:standard` | 1.1.1 | None listed under this name. The reviewer recalled CVE-2015-0254, **unverified** | Drop it in the rewrite |
| DB2 driver (bundled jar) | 4.31.10 | None listed. The reviewer recalled three 2023 CVEs, **unverified** | Check IBM's bulletins if DB2 stays |

Until these are fixed, keep the application off any shared network.

## Documentation Gaps

The five things a new engineer would need explained:

1. **Long-run mode deletes data.** The configuration page says it only hides a query (`APP/config.jsp:225-227`). In the default mode it deletes closed orders (`EJB/ejb3/TradeSLSBBean.java:385-387`).
2. **"The order has been cancelled" is not true.** Comments in the message handler say so (`EJB/ejb3/DTBroker3MDB.java:75`), but failed async orders stay open and the balance is not restored. The FAQ also leaves out the managed-thread order mode.
3. **The market summary interval does nothing by default.** The configuration page explains the setting (`APP/config.jsp:181-184`), but EJB3 mode always uses 20 seconds (`EJB/ejb3/MarketSummarySingleton.java:54`).
4. **Permanent settings are documented in the wrong place.** The FAQ says `web.xml` (`APP/docs/tradeFAQ.html:91-93`); the code reads `properties/daytrader.properties` (`WEB/TradeWebContextListener.java:40`).
5. **SOAP access is documented but does not exist.** The FAQ describes a web services mode (`APP/docs/tradeFAQ.html:113-121`); the code has only an unused setting (`EJB/util/TradeConfig.java:45-47`).

Also: some files in `docs/` describe a Gradle build that is not there, and `ejb-jar.xml` lists permissions for `DirectSLSBBean`, a class that does not exist.

## Relative Scale

| Basis | KSLOC | Complexity index (2.94 × KSLOC^1.10) |
|---|---|---|
| Application code (Java, pages, CSS, DDL) | 20.9 | **83** |
| Java only | 10.4 | 39 |

The index only ranks this system against others measured the same way. It is not a timeline or a cost.

## Recommended Modernization Pattern

**Rearchitect, through `/code-modernization:modernize-transform`.**

The business functions stay, but the platform underneath them does not: Java EE services, server configuration and two server-rendered interfaces give way to Spring Boot services with a React client. A version upgrade (`uplift`) would leave the application on Java EE. A redesign from scratch (`reimagine`) conflicts with "exactly as today". The application is small and its brokerage logic already sits behind one interface (`EJB/TradeServices.java`), which suits a rewrite in pieces. Old and new can run side by side for comparison. That comparison comes first, because no tests exist.

**Suggested order for the brief:**
1. Record today's behavior in tests, using the default configuration.
2. Data model and database.
3. Login, account and quotes.
4. Buy, sell and portfolio.
5. Market summary and live prices.
6. Admin functions, and whatever else is in scope.

### Decisions for a person, no later than the brief

| # | Question | Recommendation |
|---|---|---|
| 1 | Which security holes may be fixed, given "exactly as today"? | Approve fixing all critical and high findings as listed exceptions |
| 2 | Must both runtime modes and all three order modes survive? | Keep only the default: one implementation, synchronous orders |
| 3 | Is deleting closed orders intended? | Keep the history, unless someone relies on the deletion |
| 4 | Do negative or fractional quantities and overdrafts stay possible? | Reject zero and negative quantities; ask the owner about fractions and overdrafts |
| 5 | Are the benchmark primitives in scope? | Leave them out: they test Java EE features the new system will not have |
| 6 | Does React replace both interfaces, and must old URLs keep working? | One React interface based on the JSP flow; old URLs only if something still calls them |

Recommendations 2 and 5 narrow the stated intent ("All the functionalities should keep working"), so they need explicit approval.

### Target versions

Reused from `INTENT.md` and `PREFLIGHT.md`, both checked today.

| Component | Version | Support ends | Checked (source, date) | Status |
|---|---|---|---|---|
| Java (Eclipse Temurin) | 21 LTS | 2031-09-30 | endoflife.date, 2026-12-27 | supported |
| Spring Boot | 4.2 | 2027-12-31 | endoflife.date, Maven Central, 2026-12-27 | supported |
| React | 19 | none published | endoflife.date, npm, 2026-12-27 | supported |
| Node.js (build tool) | 24 LTS | 2028-04-30 | endoflife.date, 2026-12-27 | supported |

## Limits of this assessment

- The primitives, JMeter plans, JCL and admin scripts were searched, not read in full. The four DDL variants were not compared column by column.
- There is no git history, so change frequency and past secrets could not be checked.
- Four points need a runtime test: ID collisions between modes, lost balance updates, EJB3 with managed threads, and two-phase commit on DB2.
