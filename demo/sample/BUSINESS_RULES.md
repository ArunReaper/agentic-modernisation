# Business Rules — DayTrader

At extraction: 46 confirmed rules (28 P0); later steps may add or correct rules below. Three extractors proposed 72 overlapping candidates, which were merged into these rules. The cited lines were then read again in the main session; nothing was run. Behaviour marked "not run" needs a test. Extraction depth: standard.

| ID | Name | Category | Priority | Source | Confidence |
|---|---|---|---|---|---|
| RULE-001 | Buy order cost and cash debit | Calculation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-002 | Sell order proceeds and cash credit | Calculation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-003 | Quote price and volume update after a trade | Calculation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-004 | Gain and gain percent | Calculation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/Financi` | High |
| RULE-005 | Account summary on the home page | Calculation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/Financi` | High |
| RULE-006 | Portfolio valuation at market price | Calculation | P0 | `daytrader-ee7-web/src/main/webapp/portfolio.jsp:176-230` | High |
| RULE-007 | Market index, volume and top movers | Calculation | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/MarketS` | High |
| RULE-008 | Random price change factor | Calculation | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeCo` | High |
| RULE-009 | Benchmark run verification | Calculation | P2 | `daytrader-ee7-web/src/main/webapp/runStats.jsp:31-67` | High |
| RULE-010 | Sell of a holding that no longer exists | Validation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-011 | User ID must be unique | Validation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | Medium |
| RULE-012 | Buy requires a known account and symbol | Validation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-013 | Login credential check | Validation | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/Acc` | High |
| RULE-014 | Order quantity check | Validation | P0 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeSer` | High |
| RULE-015 | Registration checks and opening balance | Validation | P0 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeSer` | High |
| RULE-016 | Profile update checks | Validation | P0 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/jsf/Trad` | High |
| RULE-017 | Quote lookup by symbol | Validation | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/TradeAction.` | High |
| RULE-018 | Runtime configuration checks | Validation | P1 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeCon` | High |
| RULE-019 | JSF form limits | Validation | P1 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/jsf/Logi` | High |
| RULE-020 | Trade reset | Lifecycle | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/Trade` | High |
| RULE-021 | Failed completion and cancellation | Lifecycle | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/Trade` | Medium |
| RULE-022 | Queued order processing: one attempt only | Lifecycle | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/DTBroke` | High |
| RULE-023 | Holding marked as being sold | Lifecycle | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | Medium |
| RULE-024 | Order completion | Lifecycle | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-025 | Closed orders are shown once, then completed or deleted | Lifecycle | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-026 | Order statuses and the "already completed" guard | Lifecycle | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/Ord` | High |
| RULE-027 | Background-thread completion | Lifecycle | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/Complet` | Medium |
| RULE-028 | Logout | Lifecycle | P1 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeSer` | High |
| RULE-029 | New quote starting values | Lifecycle | P2 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-030 | Database build and population | Lifecycle | P2 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeBui` | High |
| RULE-031 | Buying on negative cash is allowed | Policy | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/Trade` | High |
| RULE-032 | Ownership of a sold holding is not checked | Policy | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/Trade` | High |
| RULE-033 | Money scale and rounding | Policy | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/Financi` | Medium |
| RULE-034 | Penny-stock recovery and $400 price split | Policy | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeCo` | High |
| RULE-035 | Flat order fee | Policy | P0 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeCo` | High |
| RULE-036 | Only logged-in customers can trade | Policy | P0 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeApp` | High |
| RULE-037 | Administration functions need no login | Policy | P0 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeCon` | High |
| RULE-038 | Declared roles that appear not to be enforced | Policy | P0 | `daytrader-ee7-web/src/main/webapp/WEB-INF/web.xml:160-306` | Medium |
| RULE-039 | Choice of EJB3 or Direct implementation | Policy | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/TradeAction.` | Medium |
| RULE-040 | Market summary refresh | Policy | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/TradeAction.` | High |
| RULE-041 | Allocation of account, holding and order numbers | Policy | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/KeySe` | Medium |
| RULE-042 | Order processing modes | Policy | P1 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSL` | High |
| RULE-043 | Order history shown to the customer | Policy | P1 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeSer` | High |
| RULE-044 | Live price ticker | Policy | P2 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/DTStrea` | High |
| RULE-045 | Simulated workload mix | Policy | P2 | `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeCo` | High |
| RULE-046 | Simulated trader behaviour | Policy | P2 | `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeSce` | High |

## Calculation

### RULE-001: Buy order cost and cash debit
**Category:** Calculation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:125-163`
**Also cited:** TradeDirect.java:197-275
**Plain English:** A buy costs quantity times the current quote price plus the order fee. The cash is taken when the order is placed, not when it completes.
**Specification:**
  Given an account with $1,000,000.00 cash and a quote at $25.50
  When  the customer buys 100 shares
  Then  the cost is $2,574.95 (100 x 25.50 + 24.95), cash becomes $997,425.05, and a "buy" order with status "open" is recorded at $25.50
**Parameters:** order fee $24.95 (RULE-035); order price rounded to 2 decimals, half-up
**Edge cases handled:** The holding is created only at completion; EJB3 reads the balance and writes a new one; Direct adds in the database (balance = balance + ?); On failure EJB3 raises an error and rolls back; Direct logs, rolls back and returns nothing or an order object that no longer exists
**Suspected defect:** EJB3 has no lock or version field on the account, so two simultaneous trades can lose one balance update. Code comments say cash moves at completion; the code moves it at placement.
**Confidence:** High

### RULE-002: Sell order proceeds and cash credit
**Category:** Calculation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:189-211`
**Also cited:** TradeDirect.java:328-348
**Plain English:** A sell always disposes of the whole holding at the current quote price, less the order fee. The cash is credited when the order is placed.
**Specification:**
  Given a holding of 100 shares and a quote at $30.00
  When  the holding is sold
  Then  cash rises by $2,975.05 (100 x 30.00 - 24.95) and a "sell" order with status "open" is recorded at $30.00
**Parameters:** order fee $24.95; no partial sells
**Edge cases handled:** When the fee exceeds the value, cash falls: 1 share at $10.00 changes cash by -$14.95; A comment at TradeDirect.java:287 says quantity x purchase price + fee; the code uses current price - fee, and the code is the rule
**Confidence:** High

### RULE-003: Quote price and volume update after a trade
**Category:** Calculation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:437-469`
**Also cited:** TradeDirect.java:1304-1353; TradeAction.java:252-307, 479-492
**Plain English:** After each buy or non-cancelled sell, the stock price moves by a random factor, its change is recalculated against the opening price, and its volume grows by the shares traded.
**Specification:**
  Given a stock at $50.00 that opened at $48.00, and a drawn factor of 1.05
  When  a trade of 100 shares is submitted
  Then  the price becomes $52.50 (rounded half-up to 2 decimals), change becomes +4.50 and volume rises by 100
**Parameters:** updateQuotePrices = true (no screen or property changes it); factor from RULE-008, unless RULE-034 applies
**Edge cases handled:** Runs when the order is submitted, not when it completes; An update error is logged and the trade still stands; If publishing the change fails, EJB3 undoes the price change; Direct has already committed it
**Suspected defect:** Low, high and open are never updated and volume never resets, so "change" is since the quote was created, not daily. In Direct mode a buy that failed silently on a valid symbol still moves its price.
**Confidence:** High

### RULE-004: Gain and gain percent
**Category:** Calculation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/FinancialUtils.java:32-42`
**Plain English:** Gain is the current value minus the opening value. Gain percent is the ratio of the two, minus one, times 100, with the ratio rounded to cents before it is multiplied.
**Specification:**
  Given a current value of $1,004,000.00 and an opening value of $1,000,000.00
  When  gain is computed
  Then  gain is $4,000.00 and gain percent is 0.00%; at $1,005,000.00 it is 1.00%
**Parameters:** gain% = (round(current / open, decimals of current, half-up) - 1.00) x 100.00
**Edge cases handled:** Opening value of zero gives 0.00%; A gain of zero is shown as positive (green, up arrow); Computing gain raises an error if the inputs carry more than 2 significant decimals
**Suspected defect:** Rounding the ratio first makes the result a whole percent although it is displayed with two decimals. Decision needed: keep this exactly, or show the true 0.40%?
**Confidence:** High

### RULE-005: Account summary on the home page
**Category:** Calculation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/FinancialUtils.java:44-56`
**Also cited:** tradehome.jsp:181-186; AccountDataJSF.java:132-146
**Plain English:** The home page shows the total of holdings at purchase price, that total plus cash, and the gain or loss against the opening balance.
**Specification:**
  Given an opening balance of $1,000,000.00, cash of $997,425.05 and 100 shares bought at $25.50 that now trade at $30.00
  When  the home page is shown
  Then  holdings total $2,550.00, cash plus holdings is $999,975.05 and gain is -$24.95
**Parameters:** holdings total = sum(purchase price x quantity); gain = cash + holdings total - opening balance
**Edge cases handled:** No holdings gives 0.00
**Suspected defect:** Holdings are valued at purchase price, so market moves never show and the figure disagrees with the portfolio page. A fractional quantity whose value has more than 2 decimals (1.5 x $10.25 = 15.375) raises an error, because no rounding mode is given.
**Confidence:** High

### RULE-006: Portfolio valuation at market price
**Category:** Calculation
**Priority:** P0
**Source:** `daytrader-ee7-web/src/main/webapp/portfolio.jsp:176-230`
**Also cited:** PortfolioJSF.java:71-102
**Plain English:** For each holding the portfolio shows cost basis, market value and gain, then totals and an overall gain percent.
**Specification:**
  Given 100 shares bought at $25.50 and now quoted at $30.00
  When  the portfolio page is shown
  Then  basis is $2,550.00, market value $3,000.00, gain $450.00 and total gain percent 18.00%
**Parameters:** basis = purchase price x quantity; market value = current price x quantity; gain = market value - basis; total percent uses RULE-004
**Edge cases handled:** Order fees are not part of the basis; A holding with zero basis is logged and gets 0%; An empty portfolio shows "Your portfolio is empty."
**Suspected defect:** The exact total gain here is 17.65%; 18.00% comes from the rounding in RULE-004. Gain percent per holding is computed but never displayed.
**Confidence:** High

### RULE-007: Market index, volume and top movers
**Category:** Calculation
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/MarketSummarySingleton.java:69-114`
**Also cited:** TradeDirect.java:101-191, 2000-2006; MarketSummaryDataBean.java:66
**Plain English:** The Trade Stock Index Average (TSIA) is the simple average price of all quotes. The summary adds the average opening price, total volume, index gain percent and the five biggest gainers and losers.
**Specification:**
  Given six stocks priced 10, 20, 30, 40, 50 and 60
  When  the market summary is built
  Then  TSIA is 35.00
**Parameters:** top 5 lists; ranking by price change in dollars, not percent; EJB3 averages rounded half-up to 2 decimals
**Edge cases handled:** With 5 or fewer quotes EJB3 returns zeros and empty lists; Direct still calculates; Direct leaves the precision of the averages to the database; A "loser" can have a positive change if all stocks rose
**Suspected defect:** EJB3 and Direct can show different index values and gain percent for the same data.
**Confidence:** High

### RULE-008: Random price change factor
**Category:** Calculation
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeConfig.java:372-387`
**Plain English:** Each trade moves the price by a random factor between -10% and +10%, up or down with equal chance, in whole-percent steps.
**Specification:**
  Given a random draw of 0.52 and the direction "down"
  When  a factor is drawn
  Then  the factor is 1 - 0.052 = 0.948, rounded half-up to 0.95
**Parameters:** range 0.1; direction probability 0.5; factor from 0.90 to 1.10 in steps of 0.01
**Edge cases handled:** A factor of zero or less would become 1.0, which cannot happen with these values
**Suspected defect:** A comment in the method says "+/- 20%". The code gives +/- 10%.
**Confidence:** High

### RULE-009: Benchmark run verification
**Category:** Calculation
**Priority:** P2
**Source:** `daytrader-ee7-web/src/main/webapp/runStats.jsp:31-67`
**Also cited:** runStats.jsp:236-360
**Plain English:** After a benchmark run, actual counts are compared with the counts expected from the workload mix and must be within 5%.
**Specification:**
  Given an expected count of 1,000 and an actual count of 1,050
  When  run statistics are shown
  Then  the deviation is +5% and the check passes; 1,051 fails
**Parameters:** check = actual / expected x 100 - 100; tolerance 5; expected holdings and orders = 5 per user
**Edge cases handled:** Expected or actual of zero shows "N/A"; Opening the page resets the scenario request counter to 0
**Suspected defect:** The page text promises a check within +/- 2% for total requests; no code performs it.
**Confidence:** High

## Validation

### RULE-010: Sell of a holding that no longer exists
**Category:** Validation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:174-187`
**Also cited:** TradeDirect.java:309-326; TradeAction.java:299-304
**Plain English:** If the holding was already sold, no money moves. EJB3 records and returns a "cancelled" order; Direct returns nothing.
**Specification:**
  Given holding 123 was already sold
  When  the customer sells holding 123 again
  Then  cash and quote price stay the same; EJB3 stores an order with status "cancelled"; Direct rolls back and the customer gets a server error
**Parameters:** none
**Edge cases handled:** The cancelled order in EJB3 has no account, stock, type or date, so it never appears in the customer's history; A missing or non-numeric holding ID gives a server error
**Suspected defect:** In Direct mode TradeAction.java:302 uses the missing order and fails. Decision needed: which of the two results is the one to keep?
**Confidence:** High

### RULE-011: User ID must be unique
**Category:** Validation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:580-606`
**Also cited:** TradeDirect.java:1493-1546; Table.ddl (derby):43-44
**Plain English:** A user ID can be registered only once. A duplicate gives "Registration operation failed;" with no reason.
**Specification:**
  Given user uid:5 exists
  When  someone registers uid:5 again
  Then  no account is returned and the registration page shows "Registration operation failed;"
**Parameters:** none
**Edge cases handled:** EJB3 looks for the user first; Direct has no check: it inserts the account, then relies on the primary key of the profile table to refuse the duplicate
**Suspected defect:** Direct catches the error without rolling back the account row it had already inserted. Whether that row stays depends on how the server cleans up the connection.
**Confidence:** Medium — Does the existing data contain accounts without a profile, or several accounts for one user ID?

### RULE-012: Buy requires a known account and symbol
**Category:** Validation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:650-667`
**Also cited:** TradeDirect.java:222-227, 263-275
**Plain English:** An order cannot be created for an account or stock that does not exist. No cash moves.
**Specification:**
  Given the symbol s:99999 does not exist
  When  a customer buys 100 shares of it
  Then  no order is stored and no cash moves; EJB3 raises an error ("Check that the symbol exists in the database"), Direct logs it and returns no order
**Parameters:** none
**Edge cases handled:** There is no explicit check: the missing record causes an internal failure that is rolled back
**Suspected defect:** In Direct mode the customer sees an order page without an order and without an error message.
**Confidence:** High

### RULE-013: Login credential check
**Category:** Validation
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/AccountDataBean.java:243-257`
**Also cited:** TradeSLSBBean.java:542-560; TradeDirect.java:1405-1454; TradeServletAction.java:309-349; TradeAppJSF.java:55-86
**Plain English:** The user must exist and the password must match exactly. A successful login records the time, adds 1 to the login count and opens a session for that user.
**Specification:**
  Given a user with login count 4
  When  the correct password is entered
  Then  the login count is 5, last login is now, and the home page shows "Ready to Trade"
**Parameters:** no lockout, attempt limit or password expiry
**Edge cases handled:** Wrong login on JSP with EJB3: error page; Wrong login on JSP with Direct: welcome page with "Could not find account for + <user>"; Wrong login on JSF: "Could not find account"
**Suspected defect:** Passwords are stored and compared in plain text. The EJB3 error text contains the stored password (lines 246-248), and error.jsp:70-98 prints the full stack trace, so a wrong guess may show the real password in the browser (not run). Direct writes the attempted password to the log.
**Confidence:** High

### RULE-014: Order quantity check
**Category:** Validation
**Priority:** P0
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeServletAction.java:195-218`
**Also cited:** QuoteJSF.java:86-103; quote.xhtml:246; displayQuote.jsp:39
**Plain English:** The only check on an order quantity is that it is a number. Zero, negative and, on the JSP pages, fractional quantities are accepted.
**Specification:**
  Given a stock at $50.00 and an account with $1,000.00
  When  the customer buys -100 shares
  Then  the order is accepted, the "cost" is -$4,975.05 and cash rises to $5,975.05
**Parameters:** default quantity 100; minimum, maximum and lot size: none
**Edge cases handled:** Text such as "abc" shows "illegal argument:" on the home page; A missing quantity gives a server error; The JSF page accepts whole numbers only, but also negative ones; Quantity 0 charges only the $24.95 fee
**Suspected defect:** A negative buy creates cash. After "illegal argument" the code continues and also outputs the order page. Decision needed: reject quantities of zero or less, and allow fractions?
**Confidence:** High

### RULE-015: Registration checks and opening balance
**Category:** Validation
**Priority:** P0
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeServletAction.java:537-569`
**Also cited:** TradeAppJSF.java:88-126; TradeSLSBBean.java:594-603; TradeDirect.java:1506-1522
**Plain English:** A new customer needs two matching passwords of at least one character and an opening balance of their own choice. Cash starts equal to that balance and the customer is logged in at once.
**Specification:**
  Given an unused user ID, matching passwords and an opening balance of 10000
  When  registration is submitted
  Then  the account has balance and opening balance $10,000.00, and the login count becomes 1
**Parameters:** minimum password length 1; no minimum or maximum opening balance
**Edge cases handled:** Different or empty passwords: "Registration operation failed, your passwords did not match"; Last login of a new account is empty in EJB3 and the creation time in Direct, until the automatic login; JSP does not check the other fields on the server
**Suspected defect:** Negative opening balances are accepted. A balance that is not a number gives a server error on JSP; on JSF the page flow reports success although no account was created.
**Confidence:** High

### RULE-016: Profile update checks
**Category:** Validation
**Priority:** P0
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/jsf/TradeAppJSF.java:128-158`
**Also cited:** TradeServletAction.java:139-170; TradeAppServlet.java:173-182; account.xhtml:332
**Plain English:** The new password must match its confirmation. On the JSP pages, password, name, address, card number and email must also be filled in.
**Specification:**
  Given a profile update on the JSP page with a blank email
  When  it is saved
  Then  nothing changes and the page shows "Update profile error: please fill in all profile information fields"
**Parameters:** JSF: password 1-12 characters, card number 1-30; no format check for card or email
**Edge cases handled:** JSP trims the values first; JSP updates the logged-in user; JSF updates the user ID in the form; The current password is never asked for
**Suspected defect:** On the JSF account page the user ID is an editable field and decides whose profile is saved. A logged-in user can overwrite another customer's password and card number. Decision needed: always use the logged-in user?
**Confidence:** High

### RULE-017: Quote lookup by symbol
**Category:** Validation
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/TradeAction.java:454-468`
**Also cited:** quote.jsp:150-163; QuoteJSF.java:52-84
**Plain English:** A symbol must have 1 to 10 characters. Otherwise a placeholder named "Invalid symbol" with zero prices is returned instead of an error. Several symbols can be entered, separated by spaces or commas.
**Specification:**
  Given the symbol "ABCDEFGHIJK" (11 characters)
  When  a quote is requested
  Then  a quote with symbol "Invalid symbol" and price 0.00 is returned
**Parameters:** maximum 10 characters; JSF default list s:0 to s:4
**Edge cases handled:** A symbol of valid length that does not exist returns nothing
**Suspected defect:** Buy does not apply this length check. In Direct mode the "all quotes" list has an inverted loop condition (TradeDirect.java:848) and comes back empty when quotes exist.
**Confidence:** High

### RULE-018: Runtime configuration checks
**Category:** Validation
**Priority:** P1
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeConfigServlet.java:90-270`
**Also cited:** TradeWebContextListener.java:35-66; TradeConfigJSF.java:60-177
**Plain English:** Settings load from a properties file at startup and can be changed live for all users. Mode settings must be a listed option; an invalid value keeps the current one. A box left unticked switches its option off.
**Specification:**
  Given order processing mode 0
  When  mode 7 is submitted
  Then  the mode stays 0
**Parameters:** shipped values: runtime mode 0, order mode 0, users 15000, quotes 10000, summary interval 20 s, websocket share 10%, long run, order alerts and price publishing on
**Edge cases handled:** Changes are held in memory and lost at restart; A missing or bad property stops the loading of all later ones, with the message "not found"
**Suspected defect:** Number settings have no range check, so negative values are accepted. Leaving "Use Remote EJB" unticked does not switch it off (line 113 sets the wrong option, which line 249-252 then overwrites).
**Confidence:** High

### RULE-019: JSF form limits
**Category:** Validation
**Priority:** P1
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/jsf/LoginValidator.java:30-54`
**Also cited:** welcome.xhtml:70-79; register.xhtml:91-185; account.xhtml:347-372
**Plain English:** The JSF pages limit field lengths, and the JSF login accepts only user IDs of the form "uid:" plus digits. The JSP pages have no such server checks.
**Specification:**
  Given the user ID "jsmith"
  When  login is submitted on the JSF page
  Then  it is refused with "Username validation failed. Please provide username in this format: uid:#"
**Parameters:** login: user ID 1-10 and password 1-10; registration: name 1-30, balance 1-20, other fields 1-40; profile: password 1-12, card 1-30; symbols 1-40
**Edge cases handled:** A user refused on JSF can still log in on JSP
**Suspected defect:** JSF registration accepts user IDs and passwords that JSF login then refuses. The validator shares one matcher between all requests, so simultaneous logins can get each other's result.
**Confidence:** High

## Lifecycle

### RULE-020: Trade reset
**Category:** Lifecycle
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/TradeDirect.java:1657-1846`
**Also cited:** TradeSLSBBean.java:608-616; TradeConfigServlet.java:66-84
**Plain English:** A reset deletes self-registered "ru:" users with their orders and holdings, sets the login counts of "uid:" users to zero, deletes cancelled orders and every order without a holding, and returns run statistics.
**Specification:**
  Given 3 "ru:" users and 5 cancelled orders
  When  reset runs
  Then  all of them are deleted and the statistics show 3 new users and 5 cancelled orders
**Parameters:** prefixes "ru:", "uid:" and "s:"; the full variant deletes all quotes, accounts, profiles, holdings and orders
**Edge cases handled:** EJB3 mode runs the same Direct code; Balances, prices, volumes and ID counters are not reset; A normal reset rolls back on error; the full variant only logs the error
**Suspected defect:** An open asynchronous buy has no holding yet, so a reset deletes it after its cash was taken. Because EJB3 and Direct clear holding links differently, the same reset deletes different buy orders in each mode.
**Confidence:** High

### RULE-021: Failed completion and cancellation
**Category:** Lifecycle
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/TradeDirect.java:423-448`
**Also cited:** TradeDirect.java:557-579, 1919-1929; TradeSLSBBean.java:299-302, 331-338
**Plain English:** When an order cannot be completed it is meant to become "cancelled". Cancelling changes only the status: cash is not returned and the "being sold" mark is not cleared.
**Specification:**
  Given an asynchronous buy that already took $2,574.95
  When  its completion fails
  Then  no holding is created and the $2,574.95 is not returned; the order stays "open", because the cancel step is not reached or is rolled back
**Parameters:** two-phase flag is always true for queued orders
**Edge cases handled:** Customers have no cancel function; When a cancel does happen, Direct sets a completion date and EJB3 does not
**Suspected defect:** Direct: in two-phase mode the rollback step raises the error again, so the cancel on line 441 is never reached. EJB3: the cancel is followed by an error that rolls it back. The customer has paid and has nothing.
**Confidence:** Medium — When an order fails after cash has moved, must the cash and fee be returned and the holding released, and who repairs such orders today?

### RULE-022: Queued order processing: one attempt only
**Category:** Lifecycle
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/DTBroker3MDB.java:66-148`
**Also cited:** server.xml:56-58
**Plain English:** Each "neworder" message completes one order. If that fails, the message comes back and is then ignored, so every order gets exactly one attempt.
**Specification:**
  Given an order whose first completion attempt failed
  When  the queue delivers the message again
  Then  the message is ignored and the order stays "open"
**Parameters:** attempts: 1; delivery NonPersistent; statistics logged every 10,000 messages
**Edge cases handled:** The message itself says which version (EJB3 or Direct) completes the order, whatever the current setting; "ping" only records timing; an unknown or missing command is logged and dropped
**Suspected defect:** A comment in the code assumes the order was already cancelled, which is not the case (see RULE-021). A short disturbance leaves the order open for good with the cash moved. Messages may also be lost when the server restarts.
**Confidence:** High

### RULE-023: Holding marked as being sold
**Category:** Lifecycle
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:189-203`
**Also cited:** TradeDirect.java:332-334, 1230-1238
**Plain English:** Placing a sell sets the holding's purchase date to 1 January 1970, meaning "being sold". Neither version checks that mark before accepting another sell.
**Specification:**
  Given an asynchronous order mode and a holding with a sell already pending
  When  the customer sells the same holding again before the first order completes
  Then  a second sell order is accepted and its proceeds are credited as well
**Parameters:** mark = timestamp 0
**Edge cases handled:** In synchronous mode (the default) the holding is deleted in the same request; The portfolio page shows the 1970 date and still offers the sell link
**Suspected defect:** The same shares can be paid out twice. The benchmark driver tries to skip marked holdings (TradeScenarioServlet.java:245), but compares two different date types, so that test should never match.
**Confidence:** Medium — Should a holding with a pending sell be locked against further sells, or must today's behaviour (a second credit in asynchronous modes) be kept?

### RULE-024: Order completion
**Category:** Lifecycle
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:254-328`
**Also cited:** TradeDirect.java:450-551
**Plain English:** Completing a buy creates a holding at the order's price and quantity. Completing a sell deletes the holding. The order becomes "closed" with a completion date. No cash moves at this point.
**Specification:**
  Given an open buy order for 100 shares at $25.50
  When  the order completes
  Then  a holding of 100 shares at $25.50 dated now exists, and the order is "closed" with a completion date
**Parameters:** none
**Edge cases handled:** Unknown order: EJB3 raises an error; Direct logs it and returns nothing; Sell whose holding is gone: EJB3 raises an error and rolls back; Direct closes the order as if it had succeeded; After a sell, EJB3 clears the holding link on the sell order only; Direct clears it on every order for that holding
**Suspected defect:** Direct reports a sell as successful although nothing was delivered. In EJB3 the original buy order keeps pointing to a deleted holding.
**Confidence:** High

### RULE-025: Closed orders are shown once, then completed or deleted
**Category:** Lifecycle
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:357-400`
**Also cited:** TradeDirect.java:694-725; OrdersAlertFilter.java:59-97; AccountDataJSF.java:83-103
**Plain English:** With order alerts on, the customer's next page shows all "closed" orders once. Reading them changes them: EJB3 deletes them when long run is on (the default), otherwise they become "completed".
**Specification:**
  Given one closed order, EJB3 mode, long run and order alerts on
  When  the customer opens the next page (any action except logout)
  Then  the order is shown once as an alert and permanently deleted
**Parameters:** displayOrderAlerts = true; longRun = true
**Edge cases handled:** Direct ignores long run, always marks the orders "completed" and overwrites the completion date; With alerts off, orders stay "closed"
**Suspected defect:** Trade history is destroyed by default. For the login action the alert is read for the submitted user ID before the password is checked, so anyone can use up or delete another customer's alerts. Decision needed: how long must executed orders be kept?
**Confidence:** High

### RULE-026: Order statuses and the "already completed" guard
**Category:** Lifecycle
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/OrderDataBean.java:282-309`
**Also cited:** TradeDirect.java:472-476
**Plain English:** An order is open when its status is "open" or "processing". It counts as completed, and may not be completed again, when its status is "completed", "alertcompleted" or "cancelled".
**Specification:**
  Given an order with status "cancelled"
  When  completion is attempted
  Then  it is refused as already completed
**Parameters:** statuses: open, processing, closed, completed, alertcompleted, cancelled (upper or lower case); normal path open -> closed -> completed
**Edge cases handled:** No code sets "processing" or "alertcompleted"; Nothing expires or retries an order that stays "open"
**Suspected defect:** "closed" is not in the guard: completing a closed buy again would create a second holding without charge. No current path was found that does this.
**Confidence:** High

### RULE-027: Background-thread completion
**Category:** Lifecycle
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/CompleteOrderThread.java:38-70`
**Plain English:** In managed-thread mode a background thread waits half a second, then completes the order in its own transaction, using the version (EJB3 or Direct) that is active at that moment.
**Specification:**
  Given order mode 2 and an order placed at 10:00:00.0
  When  the thread runs
  Then  completion starts no earlier than 10:00:00.5
**Parameters:** delay 500 ms, fixed in the code
**Edge cases handled:** If the order is not yet saved after 500 ms, it is not found and stays "open"; A failure is rolled back without a retry
**Suspected defect:** In EJB3 mode the code casts the bean reference to the bean class, although the bean offers only local and remote interfaces. This probably fails every time, which would leave every such order "open" (not run).
**Confidence:** Medium — Has the combination of EJB3 and Async_ManagedThread ever worked, and must the new system support it?

### RULE-028: Logout
**Category:** Lifecycle
**Priority:** P1
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeServletAction.java:372-411`
**Also cited:** AccountDataBean.java:255-257; TradeDirect.java:1465-1485; web.xml:48-50
**Plain English:** Logout adds 1 to the customer's logout count, ends the session and shows the welcome page.
**Specification:**
  Given a logged-in customer with logout count 2
  When  the customer logs out
  Then  the logout count is 3 and the session is gone
**Parameters:** session timeout 30 minutes
**Edge cases handled:** A session that times out does not change the logout count; The account itself has no "logged in" state
**Confidence:** High

### RULE-029: New quote starting values
**Category:** Lifecycle
**Priority:** P2
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:403-415`
**Also cited:** TradeDirect.java:731-768
**Plain English:** A new quote starts with price, open, low and high all equal to the given price, and with zero volume and zero change.
**Specification:**
  Given a new symbol at $25.00
  When  the quote is created
  Then  price, open, low and high are 25.00, volume is 0 and change is 0
**Parameters:** none
**Edge cases handled:** Direct rounds the price to 2 decimals first; EJB3 leaves it to the database
**Confidence:** High

### RULE-030: Database build and population
**Category:** Lifecycle
**Priority:** P2
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeBuildDB.java:97-175`
**Also cited:** TradeBuildDB.java:60-95; TradeConfigServlet.java:290-339
**Plain English:** Building the database deletes all data, then creates quotes and users and gives each user up to 10 starting holdings through real buy orders, fees included. A separate action drops and recreates the tables.
**Specification:**
  Given the default settings
  When  the database is populated
  Then  quotes s:0 to s:9999 and users uid:0 to uid:14999 exist, and uid:0 opened with $1,000,000
**Parameters:** price $1-$200 in whole dollars; other users open with $200,000-$299,999; 0-10 holdings of 1-200 shares; stops on the 11th error; seed password <credential — masked, see TradeBuildDB.java:141>
**Edge cases handled:** The buys use the current order mode; An unknown database product uses the Derby table script
**Suspected defect:** Direct swallows most errors, so the stop after 10 errors is rarely reached. The highest-numbered stock is effectively never chosen (TradeConfig.java:393).
**Confidence:** High

## Policy

### RULE-031: Buying on negative cash is allowed
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/TradeDirect.java:229-234`
**Also cited:** TradeSLSBBean.java:141-146; TradeDirect.java:1217-1226, 2008
**Plain English:** Nothing compares the cost of a buy with the available cash. The order is accepted and the balance can become negative without limit.
**Specification:**
  Given an account with $1,000.00 and a stock at $50.00
  When  the customer buys 100 shares
  Then  the order is accepted and the balance becomes -$4,024.95
**Parameters:** overdraft limit: none
**Edge cases handled:** EJB3 and Direct behave the same way; No database constraint prevents a negative balance
**Suspected defect:** The check for sufficient funds is missing. Decision needed: keep accepting such orders, or reject them?
**Confidence:** High

### RULE-032: Ownership of a sold holding is not checked
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/TradeDirect.java:307-340`
**Also cited:** TradeSLSBBean.java:174-203; TradeAppServlet.java:162-164
**Plain English:** A holding is found by its ID alone. The proceeds go to the logged-in user, whoever owns the holding.
**Specification:**
  Given holding 500 (100 shares, price $60.00) belongs to uid:2
  When  uid:1 sends a sell request for holding 500
  Then  uid:1 is credited $5,975.05 and the holding of uid:2 is removed
**Parameters:** none
**Edge cases handled:** The pages offer only the customer's own holdings, but a changed request address is enough; Holding IDs are handed out in sequence and easy to guess
**Suspected defect:** One customer can take another customer's assets. Decision needed: reject a sell by anyone but the owner?
**Confidence:** High

### RULE-033: Money scale and rounding
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/FinancialUtils.java:26-30`
**Also cited:** Table.ddl (derby):24-94; daytrader.sql
**Plain English:** Money has two decimals, rounded half-up. Quantities and volumes are floating-point numbers.
**Specification:**
  Given an amount of $47.245
  When  it is rounded by this rule
  Then  it is $47.25
**Parameters:** scale 2; half-up; money columns DECIMAL(14,2)
**Edge cases handled:** Order and quote prices are rounded explicitly; Trade totals and balances are not rounded in the code; with fractional shares the database decides
**Suspected defect:** daytrader.sql defines money as DECIMAL(10,2), unlike the table scripts the application uses.
**Confidence:** Medium — How must totals for fractional shares be rounded, and is the DECIMAL(14,2) table script the one used in production?

### RULE-034: Penny-stock recovery and $400 price split
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeConfig.java:114-137`
**Also cited:** TradeSLSBBean.java:453-457; TradeDirect.java:1327-1331
**Plain English:** On the next trade, a stock at exactly $0.01 is multiplied by 600 and a stock above $400 is halved. Both replace the random factor.
**Specification:**
  Given a stock at $400.02
  When  it is traded
  Then  the price becomes $200.01; at $0.01 it becomes $6.00; at exactly $400.00 the normal random factor applies
**Parameters:** penny price 0.01, multiplier 600; maximum price 400 (strictly above), multiplier 0.5
**Edge cases handled:** A price can stand above $400 until the next trade; A price of $0.00 stays zero
**Suspected defect:** The "split" halves the price but does not double the shares, so holders lose half their market value. Recovery at $0.01 cannot be reached by trading from normal prices: $0.05 x 0.90 = 0.045 rounds back to $0.05.
**Confidence:** High

### RULE-035: Flat order fee
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeConfig.java:286-296`
**Plain English:** Every buy or sell costs a flat $24.95, whatever its size. Any other order type costs nothing.
**Specification:**
  Given an order of type "SELL" in any letter case
  When  the fee is looked up
  Then  it is $24.95; for any other type it is $0.0
**Parameters:** orderFee 24.95; cashFee 0.0; both fixed in the code
**Edge cases handled:** EJB3 and Direct share this code
**Confidence:** High

### RULE-036: Only logged-in customers can trade
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeAppServlet.java:109-189`
**Also cited:** JSFLoginFilter.java:53-78
**Plain English:** Only the welcome page, login and registration are open. Every other action needs a logged-in session, and the customer is taken from that session.
**Specification:**
  Given no logged-in session
  When  a buy is requested
  Then  no order is placed and the welcome page shows "User Not Logged in"
**Parameters:** JSF pages are protected when the address contains home, account, portfolio, quote, order or marketSummary
**Edge cases handled:** An unknown action returns to the welcome page; Actions that change data also work as plain links (GET)
**Suspected defect:** There is no protection against forged requests from other sites. The market summary WebSocket and /TestServlet need no login; /TestServlet also switches the whole application to Direct mode.
**Confidence:** High

### RULE-037: Administration functions need no login
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeConfigServlet.java:273-347`
**Also cited:** TradeBuildDB.java:49-175
**Plain English:** The configuration page can change settings for all users, reset the data, rebuild the tables and wipe the database. The code checks neither a login nor a role.
**Specification:**
  Given no logged-in session
  When  the address /config?action=buildDB is opened
  Then  all data is deleted and the database is populated again
**Parameters:** actions: updateConfig, resetTrade, buildDB, buildDBTables
**Edge cases handled:** No confirmation is asked; The role settings in web.xml would apply only if the server enabled security (see RULE-038)
**Suspected defect:** Anyone who can reach the server can wipe the database. Decision needed: who may use these functions in the new system?
**Confidence:** High

### RULE-038: Declared roles that appear not to be enforced
**Category:** Policy
**Priority:** P0
**Source:** `daytrader-ee7-web/src/main/webapp/WEB-INF/web.xml:160-306`
**Also cited:** server.xml:2-16; ejb-jar.xml:25-445
**Plain English:** The configuration files require a server login and a role for every page. The supplied server configuration switches on no security feature and defines no users, so these rules appear to have no effect.
**Specification:**
  Given the supplied server.xml
  When  an anonymous browser opens /daytrader/app
  Then  the request should be processed without a server login
**Parameters:** roles: testing, AllAuthenticated, grp1-grp5, webSecOnly
**Edge cases handled:** The roles do not separate customers from administrators
**Confidence:** Medium — Is role security switched on in any real installation, and what may each role do?

### RULE-039: Choice of EJB3 or Direct implementation
**Category:** Policy
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/TradeAction.java:109-141`
**Plain English:** One server-wide setting decides whether EJB3 or Direct handles every operation. A change takes effect without a restart.
**Specification:**
  Given runtime mode 1
  When  a customer buys shares
  Then  the Direct implementation handles the order
**Parameters:** 0 Full EJB3 (default), 1 Direct (JDBC); useRemoteEJBInterface = false
**Edge cases handled:** Orders already queued keep the implementation they were placed with
**Suspected defect:** In Direct mode simultaneous requests share one object that holds a "global transaction" flag. One request can change the flag for another, which could then skip its commit (not run).
**Confidence:** Medium — Must the new system keep both implementations, and if not, which one is right wherever these rules list a difference?

### RULE-040: Market summary refresh
**Category:** Policy
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/TradeAction.java:153-218`
**Also cited:** MarketSummarySingleton.java:48-67; TradeConfig.java:101-107
**Plain English:** The market summary is a stored copy. EJB3 rebuilds it every 20 seconds. Direct rebuilds it on request when the interval has passed; one request rebuilds while the others get the old copy.
**Specification:**
  Given Direct mode, an interval of 20 and a copy that is 25 seconds old
  When  the summary is requested
  Then  that request rebuilds it
**Parameters:** marketSummaryInterval 20 s (Direct only): 0 = every request, negative = never; the EJB3 timer is fixed at 20 s
**Edge cases handled:** EJB3 ignores the interval setting; After a switch to EJB3 the summary can be missing or old for up to 20 seconds
**Suspected defect:** The code comment gives 0 and -1 the opposite meaning. In Direct mode the first copy is random made-up data; a negative interval serves it for good.
**Confidence:** High

### RULE-041: Allocation of account, holding and order numbers
**Category:** Policy
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/direct/KeySequenceDirect.java:33-106`
**Also cited:** OrderDataBean.java:65; HoldingDataBean.java:49; AccountDataBean.java:51
**Plain English:** Account, holding and order numbers come from three counters. Each server reserves 1,000 numbers at a time, so gaps after a restart are normal.
**Specification:**
  Given the order counter at 5000
  When  Direct needs a new block
  Then  it hands out 5000 to 5999 and the counter becomes 6000
**Parameters:** block size 1000; a missing counter starts at 0
**Edge cases handled:** EJB3 uses the same counter table through its own generator; Outside a global transaction, reserving a block commits the work in progress, even in the middle of a trade
**Suspected defect:** Direct starts at the stored value; the EJB3 generator may start one higher. Both use the same counters, so the same number could be issued twice at a block boundary (not run).
**Confidence:** Medium — Were EJB3 and Direct ever used on the same database, and were there duplicate-key errors at multiples of 1000?

### RULE-042: Order processing modes
**Category:** Policy
**Priority:** P1
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/TradeSLSBBean.java:223-251`
**Also cited:** TradeSLSBBean.java:149-154; TradeDirect.java:385-417
**Plain English:** Orders complete at once in the customer's request (mode 0), through a message queue (mode 1) or on a background thread (mode 2).
**Specification:**
  Given mode 0
  When  a buy is placed
  Then  the order is "closed" in the reply; in modes 1 and 2 it is normally still "open" and closes later
**Parameters:** 0 Sync (default), 1 Async_2-Phase, 2 Async_ManagedThread; the two-phase flag is always true
**Edge cases handled:** Placing the order uses the mode passed in, but queueing reads the global setting again, so a change in between mixes the two
**Suspected defect:** In Direct mode a thread that cannot start is only logged, so the order stays "open" with the cash moved. A Direct two-phase buy opens its connection before the transaction starts (TradeDirect.java:199, 216), unlike sell, so it may not be atomic (not run).
**Confidence:** High

### RULE-043: Order history shown to the customer
**Category:** Policy
**Priority:** P1
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeServletAction.java:79-105`
**Also cited:** account.jsp:231-252; AccountDataJSF.java:105-122; TradeDirect.java:655-688
**Plain English:** The account page lists the customer's orders, 5 at first and all on request. When long run is on (the default), the list is always empty.
**Specification:**
  Given long run on and a customer with 8 orders
  When  the account page is opened
  Then  no order history is shown; with long run off, 5 orders appear, and all 8 after "show all" in EJB3 mode
**Parameters:** longRun = true; first view 5 orders; order total = price x quantity, without the fee
**Edge cases handled:** Direct never returns more than 5 orders, in no defined sequence, so "show all" adds nothing
**Suspected defect:** By default customers never see their order history. Decision needed: is long run only a benchmark setting?
**Confidence:** High

### RULE-044: Live price ticker
**Category:** Policy
**Priority:** P2
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/ejb3/DTStreamer3MDB.java:100-106`
**Also cited:** RecentStockChangeList.java:36-76; MarketSummaryWebSocket.java:87-211
**Plain English:** Price changes of the lowest-numbered stocks are sent to open browsers. The last 5 changes are pushed every 2 seconds, if there is something new.
**Specification:**
  Given 10,000 quotes and a share of 10%
  When  s:999 and s:1000 change price
  Then  s:999 is sent and s:1000 is not
**Parameters:** sent when symbol number < quotes x percent x 0.01; share 10% in the properties file (5% in the code); list of 5; period 2 s (dt.ws.period); publishQuotePriceChange = true
**Edge cases handled:** The change shown is new price minus previous price, not change since open; The browser gets the market summary when it sends the action "update"
**Suspected defect:** The configuration page calls this "% of trades", but it is a fixed set of stocks. A symbol not of the form "s:number" causes an error and is not sent.
**Confidence:** High

### RULE-045: Simulated workload mix
**Category:** Policy
**Priority:** P2
**Source:** `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/util/TradeConfig.java:244-274`
**Also cited:** TradeConfig.java:158-166
**Plain English:** The load simulator picks the next action at random with fixed percentages.
**Specification:**
  Given a random draw of 65
  When  the next action is chosen
  Then  the action is "register" (draws 64 and 65)
**Parameters:** home 20, quote 40, login 0, logout 4, register 2, account 10, portfolio 12, buy 4, sell 4, profile update 4
**Edge cases handled:** A buy becomes a sell while there is a sell deficit, except for "ru:" users
**Suspected defect:** A second mix ("High Volume") exists but can never be selected, because the first one is fixed in the code.
**Confidence:** High

### RULE-046: Simulated trader behaviour
**Category:** Policy
**Priority:** P2
**Source:** `daytrader-ee7-web/src/main/java/com/ibm/websphere/samples/daytrader/web/TradeScenarioServlet.java:156-291`
**Plain English:** The simulator logs in when there is no session. A simulated sell takes the first suitable holding; with none, it buys a random stock instead and counts a sell deficit.
**Specification:**
  Given a simulated user uid:9 without holdings
  When  a sell is chosen
  Then  a buy of 1 to 200 random shares is placed and the sell deficit rises by 1
**Parameters:** simulated passwords <credential — masked, see TradeScenarioServlet.java:197, 222>; new users open with $1,000,000
**Edge cases handled:** Users with the prefix "ru:" do not change the deficit
**Suspected defect:** The test for holdings being sold should never match (see RULE-023), so such a holding can be sold again.
**Confidence:** High

## Rules requiring SME confirmation

- **RULE-011** (Medium): Does the existing data contain accounts without a profile, or several accounts for one user ID?
- **RULE-021** (Medium): When an order fails after cash has moved, must the cash and fee be returned and the holding released, and who repairs such orders today?
- **RULE-023** (Medium): Should a holding with a pending sell be locked against further sells, or must today's behaviour (a second credit in asynchronous modes) be kept?
- **RULE-027** (Medium): Has the combination of EJB3 and Async_ManagedThread ever worked, and must the new system support it?
- **RULE-033** (Medium): How must totals for fractional shares be rounded, and is the DECIMAL(14,2) table script the one used in production?
- **RULE-038** (Medium): Is role security switched on in any real installation, and what may each role do?
- **RULE-039** (Medium): Must the new system keep both implementations, and if not, which one is right wherever these rules list a difference?
- **RULE-041** (Medium): Were EJB3 and Direct ever used on the same database, and were there duplicate-key errors at multiples of 1000?
