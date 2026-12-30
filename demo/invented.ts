/**
 * Examples for the stages that have not run for real on DayTrader: code, verification, scans, fixes, deployment.
 * None of this was produced or checked by an agent, and every file says so in its first lines.
 */
export const LABEL = 'Invented example for the demo. Not the output of a real run.';
export const MD_LABEL = `> **${LABEL}**\n\n`;

const J = 'daytrader/src/main/java/com/example/daytrader', T = 'daytrader/src/test/java/com/example/daytrader';
const java = (pkg: string, body: string) => `// ${LABEL}\npackage com.example.daytrader.${pkg};\n\n${body.trim()}\n`;

export const GAIN = `${J}/quotes/GainCalculator.java`;
/** The new code shows the exact percentage; after a send-back it rounds like the legacy application (RULE-004). */
export const gainCode = (legacy: boolean) => java('quotes', `
import java.math.BigDecimal;
import java.math.RoundingMode;

/** RULE-004: gain and gain percent. */
public final class GainCalculator {
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private GainCalculator() {}

    public static BigDecimal gainPercent(BigDecimal current, BigDecimal open) {
        if (open.signum() == 0) return BigDecimal.ZERO.setScale(2);
        ${legacy ? `// Rounds the ratio to two decimals first, as the legacy application does: 17.65 becomes 18.00.
        return current.divide(open, 2, RoundingMode.HALF_UP).subtract(BigDecimal.ONE).multiply(HUNDRED).setScale(2);` : 'return current.subtract(open).multiply(HUNDRED).divide(open, 2, RoundingMode.HALF_UP);'}
    }
}`);

/** Files each phase of the brief adds to modernized/. */
export const PHASES: Record<number, { files: Record<string, string>; built: string[]; tests: string; open: string }> = {
  1: {
    built: ['Quote lookup, from the React page to the database', 'Money and gain rules (RULE-004, RULE-033)', 'Database tables as a Flyway migration'], tests: '14 of 14', open: 'Gain percent now shows the exact value. The legacy application rounds it to whole percents.',
    files: {
      'daytrader/pom.xml': `<!-- ${LABEL} -->
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.2.1</version>
  </parent>
  <groupId>com.example</groupId>
  <artifactId>daytrader</artifactId>
  <version>1.0.0-SNAPSHOT</version>
  <properties><java.version>21</java.version></properties>
</project>
`,
      'daytrader/src/main/resources/application.yml': `# ${LABEL}
spring:
  datasource:
    url: \${DAYTRADER_DB_URL}
    username: \${DAYTRADER_DB_USER}
    password: \${DAYTRADER_DB_PASSWORD}
  jpa:
    hibernate:
      ddl-auto: validate
server:
  servlet:
    session:
      cookie:
        http-only: true
        same-site: none
`,
      'daytrader/src/main/resources/db/migration/V1__quotes.sql': `-- ${LABEL}
create table quote (
  symbol       varchar(255) primary key,
  company_name varchar(255),
  volume       double precision not null,
  price        numeric(14, 2),
  open_price   numeric(14, 2),
  low          numeric(14, 2),
  high         numeric(14, 2)
);
`,
      [GAIN]: gainCode(false),
      [`${J}/quotes/QuoteController.java`]: java('quotes', `
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/quotes")
class QuoteController {
    private static final Logger log = LoggerFactory.getLogger(QuoteController.class);
    private final QuoteService quotes;

    QuoteController(QuoteService quotes) { this.quotes = quotes; }

    @GetMapping("/{symbol}")
    QuoteView quote(@PathVariable String symbol) {
        log.info("Quote requested: " + symbol);
        return quotes.find(symbol);
    }
}`),
      [`${J}/web/ApiErrors.java`]: java('web', `
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(Exception.class)
    ResponseEntity<Map<String, String>> unexpected(Exception e) {
        return ResponseEntity.internalServerError().body(Map.of("error", e.toString()));
    }
}`),
      [`${T}/quotes/GainCalculatorTest.java`]: java('quotes', `
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class GainCalculatorTest {
    @Test
    void anUnchangedPriceHasNoGain() {
        assertEquals(new BigDecimal("0.00"), GainCalculator.gainPercent(new BigDecimal("100.00"), new BigDecimal("100.00")));
    }
}`),
      'daytrader-web/src/pages/Quotes.tsx': `// ${LABEL}
import { useState } from 'react';

export function Quotes() {
  const [symbol, setSymbol] = useState('s:0');
  const [quote, setQuote] = useState<{ symbol: string; price: string; gainPercent: string }>();
  const look = async () => setQuote(await (await fetch(\`/api/quotes/\${encodeURIComponent(symbol)}\`)).json());
  return (
    <section>
      <input aria-label="Symbol" value={symbol} onChange={(e) => setSymbol(e.target.value)} />
      <button onClick={look}>Get quote</button>
      {quote && <p>{quote.symbol}: {quote.price} ({quote.gainPercent}%)</p>}
    </section>
  );
}
`,
    },
  },
  2: {
    built: ['Registration, login, logout and profile (RULE-011, RULE-013, RULE-015, RULE-016)', 'Session handling with Spring Security'], tests: '31 of 31', open: 'None.',
    files: {
      [`${J}/accounts/AccountService.java`]: java('accounts', `
import java.math.BigDecimal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
    private final AccountRepository accounts;
    private final PasswordEncoder passwords;

    AccountService(AccountRepository accounts, PasswordEncoder passwords) {
        this.accounts = accounts;
        this.passwords = passwords;
    }

    /** RULE-011 and RULE-015: a user ID is registered once, with an opening balance that is not negative. */
    @Transactional
    public Account register(String userId, String password, BigDecimal openBalance) {
        if (openBalance.signum() < 0) throw new IllegalArgumentException("The opening balance must not be negative.");
        if (accounts.existsByUserId(userId)) throw new UserIdTaken(userId);
        return accounts.save(new Account(userId, passwords.encode(password), openBalance));
    }
}`),
      [`${J}/web/SecurityConfig.java`]: java('web', `
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class SecurityConfig {
    @Bean
    SecurityFilterChain rules(HttpSecurity http) throws Exception {
        return http
            .authorizeHttpRequests(a -> a
                .requestMatchers("/api/quotes/**", "/api/register", "/api/login").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .csrf(csrf -> csrf.disable())
            .headers(Customizer.withDefaults())
            .build();
    }
}`),
      'daytrader/src/main/resources/db/migration/V2__accounts.sql': `-- ${LABEL}
create table account (
  id            bigint generated always as identity primary key,
  user_id       varchar(255) not null unique,
  password_hash varchar(255) not null,
  balance       numeric(14, 2) not null,
  open_balance  numeric(14, 2) not null,
  login_count   integer not null default 0,
  last_login    timestamp
);
`,
    },
  },
  3: {
    built: ['Buying and selling in one transaction (RULE-001, RULE-002, RULE-035)', 'Portfolio at market price (RULE-006)', 'Order history'], tests: '58 of 58', open: 'None.',
    files: {
      [`${J}/trading/TradingService.java`]: java('trading', `
import java.math.BigDecimal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TradingService {
    /** RULE-035: every order costs the same flat fee. */
    static final BigDecimal ORDER_FEE = new BigDecimal("24.95");
    private final AccountBook accounts;
    private final HoldingRepository holdings;
    private final OrderRepository orders;
    private final PriceBoard prices;

    TradingService(AccountBook accounts, HoldingRepository holdings, OrderRepository orders, PriceBoard prices) {
        this.accounts = accounts;
        this.holdings = holdings;
        this.orders = orders;
        this.prices = prices;
    }

    /** RULE-001: a buy costs quantity x price + fee, taken when the order is placed. */
    @Transactional
    public Order buy(String userId, String symbol, BigDecimal quantity) {
        if (quantity.signum() <= 0) throw new IllegalArgumentException("The quantity must be positive.");
        BigDecimal price = prices.current(symbol);
        accounts.lock(userId).withdraw(quantity.multiply(price).add(ORDER_FEE));
        holdings.save(new Holding(userId, symbol, quantity, price));
        return orders.save(Order.bought(userId, symbol, quantity, price, ORDER_FEE));
    }

    /** RULE-002: a sell pays quantity x price - fee. */
    @Transactional
    public Order sell(String userId, long holdingId) {
        Holding h = holdings.findByIdAndUserId(holdingId, userId).orElseThrow(HoldingGone::new);
        BigDecimal price = prices.current(h.symbol());
        accounts.lock(userId).deposit(h.quantity().multiply(price).subtract(ORDER_FEE));
        holdings.delete(h);
        return orders.save(Order.sold(userId, h.symbol(), h.quantity(), price, ORDER_FEE));
    }
}`),
      [`${J}/trading/OrderController.java`]: java('trading', `
import java.math.BigDecimal;
import java.security.Principal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
class OrderController {
    private final TradingService trading;
    private final HoldingRepository holdings;

    OrderController(TradingService trading, HoldingRepository holdings) {
        this.trading = trading;
        this.holdings = holdings;
    }

    @PostMapping("/buy")
    Order buy(Principal user, @RequestParam String symbol, @RequestParam BigDecimal quantity) {
        return trading.buy(user.getName(), symbol, quantity);
    }

    @PostMapping("/sell/{holdingId}")
    Order sell(Principal user, @PathVariable long holdingId) {
        return trading.sell(holdings.ownerOf(holdingId), holdingId);
    }
}`),
      [`${T}/trading/TradingServiceTest.java`]: java('trading', `
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class TradingServiceTest extends TradingFixture {
    @Test
    void aBuyCostsQuantityTimesPricePlusFee() {
        account("uid:1", "10000.00");
        price("s:1", "50.00");
        trading.buy("uid:1", "s:1", new BigDecimal("10"));
        assertEquals(new BigDecimal("9475.05"), balance("uid:1"));
    }
}`),
      'daytrader-web/src/pages/Portfolio.tsx': `// ${LABEL}
import { useEffect, useState } from 'react';

interface Holding { id: number; symbol: string; quantity: string; value: string }

export function Portfolio() {
  const [rows, setRows] = useState<Holding[]>([]);
  useEffect(() => { void fetch('/api/portfolio').then((r) => r.json()).then(setRows); }, []);
  return <table><tbody>{rows.map((h) => <tr key={h.id}><td>{h.symbol}</td><td>{h.quantity}</td><td>{h.value}</td></tr>)}</tbody></table>;
}
`,
    },
  },
  4: {
    built: ['Market summary: index, volume, gainers and losers (RULE-007)', 'Live price changes over a WebSocket'], tests: '19 of 19', open: 'Queued orders were left out: the demo assumes the brief\'s recommendation D1.',
    files: {
      [`${J}/market/MarketSummaryService.java`]: java('market', `
import java.util.Comparator;
import java.util.List;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class MarketSummaryService {
    private final QuoteSource quotes;
    private volatile MarketSummary latest = MarketSummary.EMPTY;

    MarketSummaryService(QuoteSource quotes) { this.quotes = quotes; }

    public MarketSummary latest() { return latest; }

    /** RULE-007: recalculated every 20 seconds, as in the legacy application. */
    @Scheduled(fixedRate = 20_000)
    void refresh() {
        List<QuoteRow> all = quotes.tradeStocks();
        List<QuoteRow> byChange = all.stream().sorted(Comparator.comparing(QuoteRow::change)).toList();
        latest = MarketSummary.of(all, byChange.reversed().stream().limit(5).toList(), byChange.stream().limit(5).toList());
    }
}`),
    },
  },
  5: {
    built: ['Administration for administrators only (RULE-037)', 'Reset of test users (RULE-020)', 'Notes for the rehearsal of the data move'], tests: '22 of 22', open: 'The rehearsal of the data move needs a person.',
    files: {
      [`${J}/admin/AdminController.java`]: java('admin', `
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
class AdminController {
    private final ResetService reset;

    AdminController(ResetService reset) { this.reset = reset; }

    /** RULE-020: removes test users and cancelled orders. Open orders stay. */
    @PostMapping("/reset")
    RunStats reset() { return reset.run(); }
}`),
      'daytrader/docs/data-move.md': `${MD_LABEL}# Moving the data

1. Stop the legacy application, so nothing is written any more.
2. Export the five business tables from Derby.
3. Load them into PostgreSQL.
4. Compare row counts and money totals per table.
`,
    },
  },
  6: {
    built: ['A decision list for the 70 benchmark files'], tests: 'none', open: 'A person has to confirm which pages are removed.',
    files: { 'daytrader/docs/benchmark-pages.md': `${MD_LABEL}# Benchmark pages\n\nThe demo assumes the brief's recommendation A5: the 70 \`Ping*\` files test Java EE features and are not carried over.\n` },
  },
};

/** What Verification judges: the code of these phases, when it exists. */
export const MODULES = [
  { name: 'quotes', phase: 1, cases: 24 }, { name: 'accounts', phase: 2, cases: 37 }, { name: 'trading', phase: 3, cases: 61 },
  { name: 'market', phase: 4, cases: 18 }, { name: 'admin', phase: 5, cases: 12 },
];
export const DIFF_ID = 'QUOTE-017';

interface Hole { scan: 'SAST' | 'DAST'; severity: string; title: string; cwe: string; tool: string; fix: string; file: string; from: string; to?: string; where?: string; why?: string }
const SEC = `${J}/web/SecurityConfig.java`;
/** Weak spots in the example code above, and the change that removes each one. */
export const HOLES: Hole[] = [
  { scan: 'SAST', severity: 'high', title: 'Any logged-in user can sell another customer\'s holding', cwe: 'CWE-639', tool: 'Semgrep CE', fix: 'Sell on behalf of the logged-in user only.', file: `${J}/trading/OrderController.java`, from: 'trading.sell(holdings.ownerOf(holdingId), holdingId)', to: 'trading.sell(user.getName(), holdingId)' },
  { scan: 'SAST', severity: 'high', title: 'Protection against forged requests is switched off', cwe: 'CWE-352', tool: 'Find Security Bugs', fix: 'Use Spring Security\'s setting for single-page applications.', file: SEC, from: '.csrf(csrf -> csrf.disable())', to: '.csrf(csrf -> csrf.spa())' },
  { scan: 'SAST', severity: 'medium', title: 'Internal error text is returned to the browser', cwe: 'CWE-209', tool: 'SonarQube', fix: 'Return a neutral message and keep the details in the log.', file: `${J}/web/ApiErrors.java`, from: 'e.toString()', to: '"The request could not be completed."' },
  { scan: 'SAST', severity: 'low', title: 'User input is written to the log unchecked', cwe: 'CWE-117', tool: 'Find Security Bugs', fix: 'Remove line breaks before logging.', file: `${J}/quotes/QuoteController.java`, from: 'log.info("Quote requested: " + symbol)', to: 'log.info("Quote requested: {}", symbol.replaceAll("[\\\\r\\\\n]", "_"))' },
  { scan: 'DAST', severity: 'medium', title: 'No Content-Security-Policy header', cwe: 'CWE-693', tool: 'OWASP ZAP', fix: 'Send a policy that allows only the application\'s own scripts.', file: SEC, from: '.headers(Customizer.withDefaults())', to: '.headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives("default-src \'self\'")))', where: '/' },
  { scan: 'DAST', severity: 'low', title: 'Session cookie is sent with requests from other sites', cwe: 'CWE-1275', tool: 'OWASP ZAP', fix: 'Set SameSite to Lax.', file: 'daytrader/src/main/resources/application.yml', from: 'same-site: none', to: 'same-site: lax', where: '/api/login' },
  { scan: 'DAST', severity: 'info', title: 'Server name is visible in the response headers', cwe: 'CWE-497', tool: 'OWASP ZAP', fix: 'Remove the header at the reverse proxy.', file: 'daytrader/pom.xml', from: '<artifactId>daytrader</artifactId>', where: '/api/quotes/s:0', why: 'It is set by the reverse proxy, not by the application. It is on the list in the deployment plan.' },
];

export const deployPlan = (name: string, environment: string) => `${MD_LABEL}# Deployment plan: ${name}

Environment: ${environment || 'not stated'}

## Open items first

- The legacy data move has not been rehearsed.
- The server name is still visible in the response headers. Remove it at the reverse proxy.
- OWASP Dependency-Check did not run, so known vulnerabilities in libraries are unchecked.

## Steps

| # | Step | Check | Owner |
|---|---|---|---|
| 1 | Build the JAR and the container image | All tests pass | |
| 2 | Create the PostgreSQL 18 database and run the migrations | Flyway reports success | |
| 3 | Set \`DAYTRADER_DB_URL\`, \`DAYTRADER_DB_USER\` and \`DAYTRADER_DB_PASSWORD\` in the secret store | The application starts | |
| 4 | Stop the legacy application and copy the data | Row counts and money totals match | |
| 5 | Switch traffic to the new application | Smoke tests pass | |

## Smoke tests

1. Log in as a test customer.
2. Look up a quote.
3. Buy 1 share and sell it again. Cash changes by the two fees and the price difference.

## Going back

Trigger: a smoke test fails, or a balance does not match. Switch traffic back to the legacy application, which was stopped but not changed. Trades made in the new application after the switch have to be entered again.
`;
