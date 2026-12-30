# Modernization Brief: DayTrader

Date: 2026-12-29. Status: **approved by Sample Approver on 2026-12-29, full plan**. The questions in section 7 are still open.

**Approved:** rewriting DayTrader on Java 21, Spring Boot and React in 5 phases, plus an optional sixth for the benchmark pages. Phase 1 is a pilot. The build cannot start until section 7, group A, is answered.

| Input (in `analysis/DayTrader/`) | Last changed |
|---|---|
| `INTENT.md` | 2026-12-27 21:21 |
| `PREFLIGHT.md` | 2026-12-27 21:27 |
| `ASSESSMENT.md` | 2026-12-27 21:34 |
| `topology.json` and the `.mmd` diagrams | 2026-12-28 22:22 |
| `BUSINESS_RULES.md` | 2026-12-28 22:31 |
| `RULE_REVIEWS.json` (46 confirmed, see question A1) | 2026-12-29 00:10 |

No `DELTA_CATALOG.md` is needed: this is a move to a different stack, not a version upgrade.

## 1. Objective

Move DayTrader 7 from Java 8 and Java EE 7 on Open Liberty, with JSP and JSF pages, to **Java 21, Spring Boot and React**. Login, portfolio, quotes, buying and selling must work "exactly as they do today", and all other functions must keep working (`INTENT.md`). No deadline or business driver was given. The technical reasons to act now are that the bundled database, Apache Derby, was retired in October 2025 and gets no more fixes, that there are no automated tests, and that the assessment found three critical security holes. The code is small (about 20,900 lines), and it builds and runs on this machine, so old and new can be compared directly.

**What "as today" means here:** the shipped default settings (EJB3 mode, synchronous orders, JSP pages, order alerts on, long run on). The other modes give different results. Any difference from legacy behavior needs a person's approval; none is made silently.

## 2. Target Architecture

One Spring Boot application, one React application and one database. The system is too small to gain from being split into services, and a trade must update cash, order and holding in one transaction.

```mermaid
C4Container
  title DayTrader, end state
  Person(investor, "Investor", "Trades and follows the market")
  Person(admin, "Administrator", "Changes settings, resets and loads data")
  System_Ext(jmeter, "JMeter", "Load tests over HTTP")
  System_Boundary(dt, "DayTrader") {
    Container(web, "Web client", "React 19, TypeScript", "All customer and administration pages")
    Container(app, "DayTrader application", "Java 21, Spring Boot 4.2", "Accounts, quotes, trading, market summary, administration")
    Container(broker, "Order queue", "Artemis, embedded", "Only if asynchronous orders are kept, question D1")
    ContainerDb(db, "Trading database", "PostgreSQL 18, question A4", "Accounts, profiles, holdings, orders, quotes")
  }
  Rel(investor, web, "Uses", "HTTPS")
  Rel(admin, web, "Uses", "HTTPS")
  Rel(web, app, "Calls", "JSON over HTTPS")
  Rel(app, web, "Pushes live prices", "WebSocket")
  Rel(jmeter, app, "Drives", "HTTP")
  Rel(app, db, "Reads and writes", "JPA")
  Rel(app, broker, "Queues and completes orders", "JMS")
```

| Legacy component | Target component |
|---|---|
| Servlet and JSP pages, JSF pages (`dom:ui`, `dom:jsf`) | One React client, following the JSP flow (question A3) |
| `TradeAppServlet`, `TradeServletAction`, JSF beans | REST controllers; Spring Security session login |
| `TradeAction`, `TradeServices`, `TradeSLSBBean` | Account, quote and trading services in the application |
| `TradeDirect`, `KeySequenceDirect` | No second implementation (question C1). Reset moves to the administration service, table creation to Flyway scripts, IDs to database sequences |
| `MarketSummarySingleton` | Scheduled market summary service, every 20 seconds |
| `DTBroker3MDB`, `CompleteOrderThread`, `TradeBrokerQueue` | Queue listener and background completion, if kept (question D1) |
| `DTStreamer3MDB`, `TradeStreamerTopic`, `MarketSummaryWebSocket` | In-process events published after the transaction commits, sent over a WebSocket |
| `TradeConfig` statics, `daytrader.properties` | Typed Spring settings; one service holds the values that can change while running |
| Entities and 6 tables | JPA entities and 5 tables with the same names and columns; `KEYGENEJB` is replaced by sequences |
| `TradeConfigServlet`, `TradeBuildDB`, `TradeScenarioServlet`, `runStats.jsp` | Administration service and pages |
| `server*.xml`, Docker, Kubernetes and WebSphere scripts | Runnable JAR and container image (question E2) |
| `Ping*` primitives (`dom:prims`) | Phase 6, only if in scope (question A5) |

**Layout, binding for every phase:** `modernized/DayTrader/backend` (Spring Boot, Maven) and `modernized/DayTrader/frontend` (React). Phases add to these two folders. Do not create a folder per legacy class. Each folder has one `TRANSFORMATION_NOTES.md` with a section per phase.

### Target versions

| Component | Version | Support ends | Checked (source, date) | Status |
|---|---|---|---|---|
| Java (Eclipse Temurin) | 21 LTS, latest 21.0.13.1+2 (person's choice) | 2031-09-30 | endoflife.date, 2026-12-29 | supported |
| Spring Boot | 4.2, latest 4.2.1 | 2027-12-31 | endoflife.date, Maven Central, 2026-12-29 | supported |
| React | 19, latest 19.3.1 | none published | endoflife.date, npm, 2026-12-29 | supported |
| Node.js (build tool only) | 24 LTS, latest 24.24.0 | 2028-04-30 | endoflife.date, 2026-12-29 | supported |
| PostgreSQL | 18, latest 18.7 | 2030-11-14 | endoflife.date, 2026-12-29 | supported |
| Vite (build tool only) | 8, latest 8.4.6 | none published | vite.dev/releases, npm, 2026-12-29 | supported |
| TypeScript (build tool only) | 7, latest 7.1.2 | none published | npm, 2026-12-29 | supported |

- **Spring Boot 4.2** loses free support about a year from now. Plan one minor upgrade in 2027.
- **PostgreSQL 18, not 19:** Spring Boot 4.2.1 manages Flyway 12.11.0, whose code is checked only up to PostgreSQL 18.
- **Node.js 24, not 26:** both are LTS. Preflight tested 24.
- **This machine:** Node.js 25.2.1 is out of support. Java 21.0.9 and PostgreSQL 18.4 work but are behind on patches.

## 3. Phased Sequence

```mermaid
flowchart LR
  P1["Phase 1: Baseline, data and quotes (pilot)"] --> P2["Phase 2: Sign-in and account"]
  P2 --> P3["Phase 3: Buy, sell and portfolio"]
  P3 --> P4["Phase 4: Market summary, live prices and queued orders"]
  P3 --> P5["Phase 5: Administration, load tools and cutover"]
  P4 --> P5
  P5 -.->|only if in scope| P6["Phase 6: Benchmark primitives"]
```

- **Order:** fewest dependencies first. Quotes only read data; trading comes after sign-in because it needs a logged-in customer.
- **One cutover, at the end of Phase 5.** The legacy application keeps its data in an embedded Derby database, which only one running application can open. Sharing live traffic between old and new is therefore not practical. Until cutover the old system stays untouched and in use, so going back costs nothing.
- **Some legacy classes span phases.** `TradeAction`, `TradeSLSBBean` and `TradeServletAction` hold login, quotes and trading together. They are listed in Phase 3, where their last part is replaced. Earlier phases build only the rules named for them in section 5.
- **Not migrated:** `MarketSummaryJSF`, `daytrader.sql`, `docs/documentation.html`, `leftMenu.html` and `sample.jsp`. The map found nothing that uses them, although the three pages can still be opened by typing their address.
- **Scale** is each phase's share of the mapped code: S under 10%, M 10–14%, L 15–25%, XL above. It ranks phases and is not a duration.

**Phase 1 is a pilot, and this plan is a hypothesis.** The pilot will probably reveal things the analysis missed, such as a database difference or a prerequisite that changes the order. That is expected. Regenerating this brief after the pilot is the normal path, not a failure.

**How to steer the build:** edit this file. The build commands treat an edited criterion as binding; a chat message is not. They may tick a box or add a note, and must put any proposed change on a `Proposed revision:` line for you.

#### Phase 1 — Baseline, data and quotes (pilot)
Command: /code-modernization:modernize-transform
Modules: FinancialUtils, TradeConfig, Log, TradeWebContextListener, QuoteDataBean, AccountDataBean, AccountProfileDataBean, HoldingDataBean, OrderDataBean, Table.ddl (derby), QuoteJSF, QuoteData, displayQuote.jsp, quote.jsp, quoteImg.jsp, quote.xhtml
Scale: M
Risk: Medium; (1) no legacy tests exist, so a wrong baseline would hide errors: record it from the running application and have a person review it. (2) Derby and PostgreSQL may round or sort differently: compare stored values, not only pages
Entry criteria:
- [ ] Every question in section 7, group A, is answered in this file
- [x] The approval block is filled in by a person
- [ ] Node.js 24 LTS is the version on the build path
- [ ] The legacy application starts on this machine from a scratch copy, with Open Liberty pinned to 26.0.0.11 and the shipped default settings
- [ ] First slice agreed: quote lookup from the React page to the database (`QuoteDataBean`, `quote.jsp`)
Exit criteria:
- [ ] The baseline for the four flows in section 4 is recorded in `analysis/DayTrader/BASELINE.md`, including stored data before and after each step
- [ ] Repeating the baseline run gives the same result, apart from listed fields such as dates, IDs and random prices
- [ ] The legacy data set loads into the new database with equal row counts and equal money totals per table
- [ ] Quote lookup gives the same data in old and new for valid, unknown, too long and multiple symbols
- [ ] RULE-004, RULE-017, RULE-029 and RULE-033 are proven equivalent, or their approved differences are recorded
- [ ] At least one deliberate error in the new code makes a test fail
- [ ] The person has reviewed the pilot's findings and confirmed or regenerated this brief

#### Phase 2 — Sign-in and account
Command: /code-modernization:modernize-transform
Modules: TradeAppServlet, TradeAppJSF, JSFLoginFilter, LoginValidator, AccountDataJSF, ExternalContextProducer, TradeActionProducer, welcome.jsp, welcomeImg.jsp, welcome.xhtml, register.jsp, registerImg.jsp, register.xhtml, account.jsp, accountImg.jsp, account.xhtml, tradehome.jsp, tradehomeImg.jsp, tradehome.xhtml, error.jsp, index.html, index.xhtml, header.html, footer.html, contentHome.html
Scale: L
Risk: Medium; (1) today's login exposes real passwords: settle the security decisions first and test the error pages. (2) The JSP and JSF pages follow different rules: use the JSP rules and list each JSF difference
Entry criteria:
- [ ] All Phase 1 exit criteria are ticked
- [ ] Every question in section 7, group B, is answered in this file
Exit criteria:
- [ ] RULE-005, RULE-011, RULE-013, RULE-015, RULE-016, RULE-036 and RULE-038 are proven equivalent, or their approved differences are recorded
- [ ] RULE-019, RULE-028 and RULE-041 are covered by tests
- [ ] No response, page or log contains a stored password, if the fix for RULE-013 is approved
- [ ] A person has walked through registration, login, profile update and logout in the React client

#### Phase 3 — Buy, sell and portfolio
Command: /code-modernization:modernize-transform
Modules: TradeServices, TradeAction, TradeSLSBBean, TradeSLSBLocal, TradeSLSBRemote, TradeServletAction, OrdersAlertFilter, PortfolioJSF, HoldingData, OrderData, OrderDataJSF, order.jsp, orderImg.jsp, order.xhtml, portfolio.jsp, portfolioImg.jsp, portfolio.xhtml
Scale: L
Risk: High; (1) wrong cash or holdings: compare balances, orders and holdings in the database after every trade. (2) Random price changes make runs differ: make the factor replaceable in the new code and feed it the factor observed in the legacy run
Entry criteria:
- [ ] All Phase 2 exit criteria are ticked
- [ ] Every question in section 7, group C, is answered in this file
Exit criteria:
- [ ] The 14 P0 rules listed for Phase 3 in section 5 are proven equivalent, or their approved differences are recorded
- [ ] RULE-008, RULE-039, RULE-042 (synchronous) and RULE-043 are covered by tests
- [ ] Cash, orders and holdings match the legacy system after the same sequence of trades
- [ ] Simultaneous trades on one account lose no balance update
- [ ] A person has walked through buying, selling and the portfolio in the React client

#### Phase 4 — Market summary, live prices and queued orders
Command: /code-modernization:modernize-transform
Modules: MarketSummarySingleton, MarketSummaryDataBean, DTBroker3MDB, DTStreamer3MDB, CompleteOrderThread, WebSocketJMSMessage, ActionDecoder, ActionMessage, MarketSummaryWebSocket, RecentStockChangeList, MDBStats, TimerStat, marketSummary.jsp, marketSummary.html, marketSummary.xhtml
Scale: S
Risk: High; (1) a failed queued order can keep the customer's money today: decide the correct outcome first, then test failures on purpose. (2) Timing makes tests unreliable: control the clock in tests
Entry criteria:
- [ ] All Phase 3 exit criteria are ticked
- [ ] Every question in section 7, group D, is answered in this file
Exit criteria:
- [ ] RULE-021, RULE-022 and RULE-023 are proven equivalent, their approved differences are recorded, or they are marked out of scope by the answer to D1
- [ ] RULE-007, RULE-027, RULE-040, RULE-042 and RULE-044 are covered by tests, or marked out of scope by the answer to D1
- [ ] The market summary gives the same index, volume, gainers and losers as the legacy system for the same quotes
- [ ] A price change made by one customer appears in another customer's open page

#### Phase 5 — Administration, load tools and cutover
Command: /code-modernization:modernize-transform
Modules: TradeDirect, KeySequenceDirect, KeyBlock, RunStatsDataBean, TestServlet, TradeBuildDB, TradeConfigServlet, TradeScenarioServlet, config.jsp, runStats.jsp, config.xhtml, configure.xhtml, configure.html, TradeConfigJSF, dbtable.jcl, dbbind.jcl, RUNSTAT.JCL, daytrader_SILENT_singleServer.py, resource_scripts.py, tuneDayTrader.py, Table.ddl (db2), Table.ddl (db2i), Table.ddl (oracle), docs/benchmarking.html, docs/glossary.html, docs/rtCharacterisitics.html, docs/tradeFAQ.html, docs/tradeversion.html, docs/tradeFAQ.xhtml
Scale: L
Risk: High; (1) reset and rebuild delete data and are open to anyone today: restrict them as decided and test that access is refused. (2) Cutover is a single step: rehearse the data move and the way back
Entry criteria:
- [ ] All Phase 4 exit criteria are ticked
- [ ] Every question in section 7, group E, is answered in this file
Exit criteria:
- [ ] RULE-020 and RULE-037 are proven equivalent, or their approved differences are recorded
- [ ] RULE-009, RULE-018, RULE-030, RULE-045 and RULE-046 are covered by tests
- [ ] The JMeter plans run against the new system, unchanged or changed as decided in A3
- [ ] A security scan of the new code shows no open critical or high finding that a person has not accepted
- [ ] The data move and the return to the legacy system have both been rehearsed once
- [ ] A named person has approved the cutover

#### Phase 6 — Benchmark primitives (optional)
Command: /code-modernization:modernize-transform
Modules: dom:prims
Scale: L
Risk: Low for customers; (1) effort without business value: confirm the need first. (2) EJB, JNDI and CDI features have no direct Spring equivalent: agree what "the same" means per page
Entry criteria:
- [ ] Question A5 is answered "in scope"
- [ ] For each of the 70 parts of `dom:prims`, a person has approved the replacement or its removal
Exit criteria:
- [ ] Every page kept in the approved list answers at its agreed address
- [ ] Every page removed is listed with its reason in `TRANSFORMATION_NOTES.md`

`dom:prims` is the topology's own ID for all 70 `Ping*` and helper files. If they are out of scope, this phase is deleted.

## 4. Business Walkthroughs

These four flows come from `topology.json`. Phase numbers show where each step is replaced.

### Sign in and review the portfolio (returning investor)

| What happens | Legacy modules | Phase |
|---|---|---|
| Opens the site and chooses to trade | `index.html`, `header.html`, `TradeAppServlet`, `TradeServletAction`, `welcome.jsp` | 2 |
| Enters user ID and password; finished orders are looked up first | `OrdersAlertFilter`, `TradeAction`, `TradeSLSBBean` | 2, alerts in 3 |
| The password is checked and the login recorded | `TradeSLSBBean`, `AccountDataBean`, `AccountProfileDataBean` | 2, data in 1 |
| Sees balance and holdings on the home page | `TradeServletAction`, `TradeSLSBBean`, `tradehome.jsp` | 2 |
| Opens the portfolio with current prices | `TradeServletAction`, `TradeSLSBBean`, `portfolio.jsp` | 3 |

### Buy shares (active investor)

| What happens | Legacy modules | Phase |
|---|---|---|
| Looks up a stock price | `quote.jsp`, `displayQuote.jsp`, `TradeAction`, `TradeSLSBBean` | 1 |
| Enters a quantity and places the order | `displayQuote.jsp`, `TradeServletAction`, `TradeAction`, `TradeSLSBBean`, `OrderDataBean` | 3 |
| Cost and fee are taken from the cash balance | `TradeSLSBBean`, `TradeConfig`, `AccountDataBean` | 3 |
| Shares are added and the order closes | `TradeSLSBBean`, `HoldingDataBean` | 3 |
| The trade moves the stock price, and the change is announced | `TradeAction`, `TradeSLSBBean`, `TradeStreamerTopic` | 3, announcement in 4 |
| Sees the order confirmation | `TradeServletAction`, `order.jsp` | 3 |

### Sell a holding (active investor)

| What happens | Legacy modules | Phase |
|---|---|---|
| Chooses Sell next to a holding | `portfolio.jsp`, `TradeServletAction`, `TradeAction`, `TradeSLSBBean` | 3 |
| The order is recorded; the proceeds less the fee are added to cash | `TradeSLSBBean`, `OrderDataBean` | 3 |
| The holding is removed and the order closes | `TradeSLSBBean` | 3 |
| Sees the order confirmation | `TradeServletAction`, `order.jsp` | 3 |
| The next page shows an alert; the finished order is then deleted | `OrdersAlertFilter`, `TradeAction`, `TradeSLSBBean` | 3 |

### Follow the live market (market watcher)

| What happens | Legacy modules | Phase |
|---|---|---|
| Opens the market summary | `marketSummary.jsp`, `marketSummary.html` | 4 |
| The page connects and asks for the latest figures | `MarketSummaryWebSocket`, `TradeAction`, `TradeSLSBBean` | 4 |
| Index, top gainers and losers are recalculated every 20 seconds | `MarketSummarySingleton` | 4 |
| Another investor's trade announces a price change, which appears on the open page | `DTStreamer3MDB`, `MarketSummaryWebSocket`, `RecentStockChangeList` | 4 |

## 5. Behavior Contract

These 28 P0 rules must be proven equivalent, or their difference approved, before their phase ships. They become the regression suite. The rule cards in `BUSINESS_RULES.md` hold the exact examples to test.

**All 46 rules are confirmed as today's behavior.** Whether each one is also to be kept is question A1. Only RULE-002 and RULE-035 are free of open points.

- **Blocker:** a rule with Medium confidence. Its phase cannot start until the question named in the table is answered.
- **Recommendation:** what I advise for each suspected defect. It applies only if you approve it in question A2; otherwise the behavior stays as it is today.

| Rule | Behavior today | Phase | Confidence | Recommendation |
|---|---|---|---|---|
| RULE-001 | A buy costs quantity × price + $24.95, taken when the order is placed | 3 | High | Keep. Protect the balance when two trades run at once |
| RULE-002 | A sell pays quantity × price − $24.95 when the order is placed | 3 | High | Keep |
| RULE-003 | Each trade moves the price and adds to the volume; high, low and open never change | 3 | High | Keep |
| RULE-004 | Gain percent is rounded to whole percents (17.65% shows as 18.00%) | 1 | High | Fix: show the true value |
| RULE-005 | The home page values holdings at purchase price; some fractional quantities cause an error | 2 | High | Keep the valuation, fix the error |
| RULE-006 | The portfolio values holdings at market price | 3 | High | Keep; its percentage follows RULE-004 |
| RULE-010 | Selling a holding that is gone gives a "cancelled" order and moves no money | 3 | High | Keep (EJB3 result) |
| RULE-011 | A user ID can be registered once | 2 | **Medium, blocker (B1)** | Keep, enforced by the database |
| RULE-012 | Buying an unknown stock stores no order and moves no cash | 3 | High | Keep, with a clear error message |
| RULE-013 | The password must match exactly; a wrong one can reveal the real one | 2 | High | Fix: never show it, and store passwords hashed |
| RULE-014 | Any number is accepted as quantity; a negative buy adds cash | 3 | High | Fix: refuse zero and negative. Fractions: see A6 |
| RULE-015 | New users choose their own opening balance, even a negative one | 2 | High | Keep the free choice, refuse negative |
| RULE-016 | On the JSF page, a user can overwrite another user's profile | 2 | High | Fix: always use the logged-in user |
| RULE-020 | Reset deletes test users, cancelled orders and orders without a holding | 5 | High | Keep, but do not delete open orders |
| RULE-021 | A failed queued order keeps the customer's money | 4 | **Medium, blocker (D2)** | Fix: return the cash and cancel the order |
| RULE-022 | A queued order gets one attempt only | 4 | High | Fix: retry safely, then cancel with a refund |
| RULE-023 | A holding being sold can be sold again before the first order completes | 4 | **Medium, blocker (D3)** | Fix: refuse the second sell |
| RULE-024 | Completing a buy creates the holding; completing a sell removes it | 3 | High | Keep (EJB3 result) |
| RULE-025 | Closed orders are shown once, then deleted; anyone can trigger this for another user | 3 | High | Fix: keep the history, mark as shown, only after login |
| RULE-026 | Finished orders cannot be completed again, but "closed" is not covered | 3 | High | Fix: include "closed" |
| RULE-031 | A buy is accepted without enough cash | 3 | High | Fix: refuse it. This is a business choice |
| RULE-032 | Any logged-in user can sell anyone's holding and get the cash | 3 | High | Fix: only the owner can sell |
| RULE-033 | Money has two decimals, rounded half-up | 1 | **Medium, blocker (A6)** | Keep |
| RULE-034 | $0.01 stocks are multiplied by 600; stocks above $400 are halved without giving more shares | 3 | High | Keep: it is part of the simulation |
| RULE-035 | Every order costs a flat $24.95 | 3 | High | Keep |
| RULE-036 | Only logged-in customers can trade; no protection against forged requests | 2 | High | Keep the rule, add the protection |
| RULE-037 | Anyone can change settings, reset or wipe the database | 5 | High | Fix: administrators only |
| RULE-038 | Roles are declared but appear not to be enforced | 2 | **Medium, blocker (B2)** | Do not carry over; use customer and administrator |

Where the EJB3 and Direct versions differ, the table follows EJB3, the shipped default (question C1).

## 6. Validation Strategy

| Phase | Tests of today's behavior | API contract tests | Old and new side by side | Property-based tests | Person tries it |
|---|---|---|---|---|---|
| 1 | Yes | Quotes | Yes: quotes and stored data | Rounding and gain percent | Review of the baseline |
| 2 | Yes | Accounts | Yes: pages' data and stored data | Registration input | Yes |
| 3 | Yes | Trading | Yes: after every trade | Cash and holdings always balance | Yes |
| 4 | Yes | WebSocket messages | Market summary only; queued orders by forced failures | No | Yes |
| 5 | Yes | Administration | Yes: reset and run statistics | No | Yes, including the rehearsal |
| 6 | Per page kept | No | Per page kept | No | No |

- **How the comparison works:** both systems start from the same data and get the same actions. We compare the values shown and the rows stored, not the HTML, because React pages will differ.
- **Safe data only:** everything runs on this machine with made-up passwords.
- **Limits:** DB2 cannot be tested here now (no DB2 server, and Docker is not running). No performance target was given, so speed is not compared.
- **Known unknowns to test in Phase 1:** whether Derby and PostgreSQL round stored fractions the same way, and how the legacy application stores a fractional trade.

## 7. Open Questions

Write the answer after the box and tick it.

### A. Before Phase 1

- [ ] **A1. What does "yes" mean in the signed-off rules sheet?** All 46 rules say "yes", with no clarifications and no changed text. Please say whether that means only "this is how it works today" (my reading) or also "keep it that way".
- [ ] **A2. Which defects may be fixed?** You asked for "exactly as today". Recommendation: approve the column "Recommendation" in section 5, and list any rule you decide differently.
- [ ] **A3. Does React replace both the JSP and the JSF pages, and must the old addresses keep working?** The JMeter plans call `/daytrader/app` and the `.faces` pages. Recommendation: one React client; no old addresses; adapt the JMeter plans in Phase 5.
- [ ] **A4. Which database, and must existing data move?** Derby is retired. Recommendation: PostgreSQL 18, with a one-time copy of existing data. This gives up today's "runs without installing a database"; H2 would keep that, but is a less realistic choice for production.
- [ ] **A5. Are the 70 `Ping*` benchmark files in scope?** They test Java EE features the new system will not have. Recommendation: leave them out and delete Phase 6. This narrows "all the functionalities", so it needs your explicit yes.
- [ ] **A6. (RULE-033) May customers trade fractions of a share, how are such totals rounded, and is the DECIMAL(14,2) table script the one in real use?** Recommendation: whole shares only for new orders; existing fractions are kept.
- [ ] **A7. Are the proposed versions accepted?** You named only Java 21, Spring Boot and React. The version numbers and the other products in section 2 are proposals.

### B. Before Phase 2

- [ ] **B1. (RULE-011)** Does the existing data contain accounts without a profile, or several accounts for one user ID?
- [ ] **B2. (RULE-038)** Is role security switched on in any real installation, and what may each role do?

### C. Before Phase 3

- [ ] **C1. (RULE-039)** May the Direct (JDBC) version be dropped, with EJB3 as the reference where they differ? Recommendation: yes. This also removes one of the modes your intent covers.
- [ ] **C2. (RULE-041)** Were both versions ever used on one database, and were there duplicate-key errors at multiples of 1000? This decides where the new ID sequences may start.

### D. Before Phase 4

- [ ] **D1. (RULE-027, RULE-042)** Must the queued and background-thread order modes survive? In EJB3, the background mode probably never worked. Recommendation: keep only synchronous orders; then the queue and rules 021, 022, 023 and 027 drop out.
- [ ] **D2. (RULE-021)** If queued orders stay: when an order fails after the cash has moved, must cash and fee be returned and the holding released? Who repairs such orders today?
- [ ] **D3. (RULE-023)** If queued orders stay: should a holding with a pending sell be locked against further sells?

### E. Before Phase 5

- [ ] **E1. (RULE-037)** Who may change settings, reset and rebuild the database?
- [ ] **E2.** Where will the new system run, and are the Docker, Kubernetes, DB2, z/OS and WebSphere files still needed? Recommendation: runnable JAR plus container image; drop the rest.

## 8. Approval Block

```
Approved by: Sample Approver  Date: 2026-12-29
Approval covers: Full plan
```

The approver gave no answers to the questions in section 7. Approving the full plan does not answer them. Each phase still waits for its own group.

## Suggested build path

**Transform** (`/code-modernization:modernize-transform`), for every phase.

- **Why transform:** the business functions stay while the platform changes, and the brokerage logic already sits behind one interface (`TradeServices`). Building module by module lets each part be compared with the running legacy system.
- **Why not uplift:** it would keep the EJB, JSP and JSF code. It reaches neither Spring Boot nor React.
- **Why not reimagine:** it designs a new system from the extracted intent. That fits poorly with "exactly as today", because it gives up the close link to the old code.
