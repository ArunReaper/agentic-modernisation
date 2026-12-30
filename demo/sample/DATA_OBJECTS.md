# Data Objects — DayTrader

## Order (ORDEREJB)
Source: `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/OrderDataBean.java:45-111`

| Field | Type | Note |
|---|---|---|
| orderID | Integer | primary key; blocks of 1000 |
| orderType | String | buy, sell |
| orderStatus | String | open, processing, closed, completed, alertcompleted, cancelled |
| openDate | Timestamp |  |
| completionDate | Timestamp | empty until completed |
| quantity | double |  |
| price | BigDecimal | DECIMAL(14,2) |
| orderFee | BigDecimal | DECIMAL(14,2) |
| account | Account | ACCOUNT_ACCOUNTID |
| quote | Quote | QUOTE_SYMBOL |
| holding | Holding | HOLDING_HOLDINGID, may be empty |

Used by: RULE-001, RULE-002, RULE-026, RULE-024, RULE-021, RULE-025, RULE-020, RULE-043

## Holding (HOLDINGEJB)
Source: `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/HoldingDataBean.java:41-74`

| Field | Type | Note |
|---|---|---|
| holdingID | Integer | primary key; blocks of 1000 |
| quantity | double |  |
| purchasePrice | BigDecimal | DECIMAL(14,2) |
| purchaseDate | Timestamp | timestamp 0 means "being sold" |
| account | Account | ACCOUNT_ACCOUNTID |
| quote | Quote | QUOTE_SYMBOL |

Used by: RULE-002, RULE-005, RULE-006, RULE-024, RULE-023, RULE-032

## Account (ACCOUNTEJB)
Source: `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/AccountDataBean.java:45-94`

| Field | Type | Note |
|---|---|---|
| accountID | Integer | primary key; blocks of 1000 |
| loginCount | int |  |
| logoutCount | int |  |
| lastLogin | Timestamp |  |
| creationDate | Timestamp |  |
| balance | BigDecimal | DECIMAL(14,2), may be negative |
| openBalance | BigDecimal | DECIMAL(14,2) |
| profile | AccountProfile | PROFILE_USERID |

Used by: RULE-001, RULE-002, RULE-005, RULE-013, RULE-015, RULE-028, RULE-031

## AccountProfile (ACCOUNTPROFILEEJB)
Source: `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/AccountProfileDataBean.java:32-60`

| Field | Type | Note |
|---|---|---|
| userID | String | primary key |
| passwd | String | stored in plain text |
| fullName | String |  |
| address | String |  |
| email | String |  |
| creditCard | String | stored in plain text |

Used by: RULE-013, RULE-015, RULE-016, RULE-011

## Quote (QUOTEEJB)
Source: `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/entities/QuoteDataBean.java:35-71`

| Field | Type | Note |
|---|---|---|
| symbol | String | primary key, s:<number> |
| companyName | String |  |
| volume | double | shares traded since creation |
| price | BigDecimal | DECIMAL(14,2) |
| open1 | BigDecimal | never updated after creation |
| low | BigDecimal | never updated after creation |
| high | BigDecimal | never updated after creation |
| change1 | double | price minus open |

Used by: RULE-003, RULE-007, RULE-017, RULE-029, RULE-034, RULE-044

## Key counter (KEYGENEJB)
Source: `daytrader-ee7-web/src/main/webapp/dbscripts/derby/Table.ddl:59-68`

| Field | Type | Note |
|---|---|---|
| keyName | String | account, holding or order |
| keyVal | int | next block |

Used by: RULE-041

## MarketSummary (not stored)
Source: `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/beans/MarketSummaryDataBean.java:36-53`

| Field | Type | Note |
|---|---|---|
| TSIA | BigDecimal | average price |
| openTSIA | BigDecimal | average opening price |
| volume | double |  |
| topGainers | Collection of Quote | 5 |
| topLosers | Collection of Quote | 5 |
| summaryDate | Date |  |
| gainPercent | BigDecimal |  |

Used by: RULE-007, RULE-040

## RunStats (not stored)
Source: `daytrader-ee7-ejb/src/main/java/com/ibm/websphere/samples/daytrader/beans/RunStatsDataBean.java:28-55`

| Field | Type | Note |
|---|---|---|
| tradeUserCount | int |  |
| tradeStockCount | int |  |
| newUserCount | int |  |
| sumLoginCount | int |  |
| sumLogoutCount | int |  |
| holdingCount | int |  |
| orderCount | int |  |
| buyOrderCount | int |  |
| sellOrderCount | int |  |
| cancelledOrderCount | int |  |
| openOrderCount | int |  |
| deletedOrderCount | int |  |

Used by: RULE-020, RULE-009
