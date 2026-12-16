# How the planner calculates each result

Use the model to compare assumptions. Verify balances, eligibility, tax treatment and insurance estimates against current records before acting. No projection guarantees income, market results or access to funds.

## Recorded balances

Each account has an independent series of dated balances. The dashboard uses the latest mark through the selected date, including earlier marks for unchanged accounts. A missing initial mark contributes zero until its first date. Enter a zero balance to close an account while retaining its history. Removing the account removes its history.

Debt balances are positive liabilities. Paying down a debt improves its contribution to net worth. If paid from checking, update both balances. The principal transfer cancels across the two accounts. Transactions describe cash flow separately. Recording a transfer as income or a purchase would distort spending totals.

Recorded dollar amounts are added in cents. Planned spending limits are compared with transactions for the selected calendar month, including expenses without a matching budget line. These limits and recorded transactions never silently rewrite the forecast.

An outstanding positive balance from the selected tax calculation reduces opening net worth and available cash once. Paid estimates and withholding already count toward that calculation. The forecast removes this outstanding amount before first-year growth. Avoid adding the same obligation as an account. A possible refund does not add spendable cash.

## Annual timeline

The opening year is a point-in-time balance sheet. The following calendar year is the first projected full year. Each forecast row ends on December 31. The retirement age is the first full year without the primary salary. Current rent provides a reference for next rent. The first year uses the next monthly spending amount inclusive of rent. The shared budget replaces that amount from its specified month. Salaries entered by year are nominal overrides, including explicit zeros. Growth starts from the latest scheduled amount. Extra wages and expenses are nominal one-year events.

Opening investments grow for one year. Deposits, sales and other annual activity settle at year-end. This convention omits intra-year market timing, payroll dates, benefit start dates and short-term liquidity gaps. A month-by-month history of actual balances remains separate.

- The employer match uses the smaller of employee deferrals and the specified percentage of eligible salary. The independent employer percentage is additional. Combined limits and eligible compensation are capped. Employer funds vest together after the modeled service period. A year with no salary adds no service. Confirm the actual plan terms.
- Unvested funds count in account balances and stay out of investable wealth. Retirement before the cliff forfeits the remaining unvested portion. Set the opening unvested balance and existing service explicitly.
- Partner employment can start independently of the shared budget. All included earnings enter the common pool. Add any missing separate costs when those dates differ. Joint filing starts only in its selected year. Otherwise the model estimates two single returns, with children assigned to the primary return. Partner retirement follows its own stop date expressed in the primary person's age.
- The primary employee can contribute to a traditional 401(k), a direct HSA and a Roth IRA. The model uses regular limits and taxable compensation. Roth eligibility reflects income phaseouts. Leave reduces annual earnings in each birth year. Taxes and deferrals are recalculated when scheduled contributions would require selling assets. Catch-up contributions, partner deferrals and backdoor Roth transactions are outside the model.
- The cash target combines emergency months with other reserves and any relocation reserve still required. The household can draw on these funds for expenses. Roth deposits and brokerage investments use cash above this target. With surplus investing enabled, the brokerage amount is a comparison goal. With it disabled, annual brokerage deposits stop at twelve times the monthly goal.

The savings rate is gross household earnings less payroll taxes, other modeled taxes and spending, divided by gross earnings. Employer deposits and market gains stay outside that fraction. Spending includes scheduled debt payments, so principal repayment increases equity even though it reduced cash available to save. The annual contribution series includes employer deposits and transfers from existing cash. Never add that series to the household income series to infer wealth gained.

## Markets and retirement access

Nominal growth combines annual real return and inflation multiplicatively, followed by fees. Allocation mode replaces account-specific returns during accumulation with the weighted stock and bond assumption. Retirement uses its own real return. Cash uses its separate real assumption. The real value divides each nominal balance by cumulative inflation.

Total return already includes dividends. The assumed qualified dividend yield increases reinvested taxable basis and enters the tax calculation without adding another investment return. Future sales remove proportional cost basis and realize the difference as long-term gain or loss. Lot records support review and manual basis updates. Individual lot selection, short-term gains, wash sales, loss carryforwards and foreign tax credits require separate analysis. Unknown taxable basis uses zero until supplied. Excess dividend yield in a loss year can produce basis greater than market value.

The portfolio target divides annual retirement spending in opening-year dollars by the selected withdrawal fraction. The first year at target assumes continued primary employment until the target is reached. The partner stop age remains fixed. Annual draw estimates multiply real investable wealth immediately before retirement by each rate. These are gross spending illustrations. Taxes, access restrictions and exceptional expenses can make the actual funded timeline differ substantially.

New scenarios include housing, debt payments, child costs and healthcare in the real retirement goal. The model spends the remainder on other living costs, subject to the monthly minimum. It never reduces required costs to force a fit. For example, with $65,000 in required annual costs and a $2,000 monthly minimum, an $80,000 goal produces $89,000 of spending. The simple target still uses $80,000, so check the ledger for years above goal. Enter a realistic floor before comparing healthcare or housing options. Otherwise extra costs can quietly come out of other living expenses.

One-off events, relocation, down payments and taxes are separate. Purchase fees appear under housing. With inclusive spending disabled, the model subtracts reference rent and the household health allowance from the goal, then adds modeled housing, health expenses, child costs and debt service. Older v3 backups without the new setting preserve this interpretation. The model excludes Social Security benefits, pension income and sales of existing property.

1. Required traditional withdrawals use the prior-year balance and the Uniform Lifetime Table. Optional annual conversions move traditional funds to Roth and increase taxable income. The cutoff is the first age without conversions. Zero leaves the cutoff open. Amounts are nominal and capped at available pretax dollars.
2. Eligible non-premium medical costs can use existing HSA money. Cash covers remaining household outflows first. Brokerage sales realize gains, which can change taxes and marketplace assistance. The engine repeatedly recalculates both to cover additional funding needs.
3. Before age 60, available Roth amounts are regular contributions followed by conversions after five tax years. Unknown opening basis provides no early access. Start with documented eligible contributions only. A separate opening conversion history is not inferred.
4. Age 60 is the first modeled whole year after 59½. A separate sensitivity permits up to half a year of recurring expenses from otherwise restricted funds in the age-59 row, after ordinary accessible sources. Actual dates and holding periods matter. Traditional withdrawals then precede additional Roth draws. Roth earnings are assumed eligible at that point, subject to confirming the account holding period. The model does not rely on early distribution exceptions or penalty-bearing withdrawals.
5. A remaining shortfall marks the path as unsuccessful even if later income recovers. Negative cash carries the unmet amount forward without assuming any borrowing rate.

## Housing, health and moving

The standalone housing comparison projects through the mortgage term. The renter invests the unused down payment and purchase fees. Each side invests any annual cost advantage at the modeled taxable return after fees, before investment taxes. Each exit includes remaining mortgage balance and selling costs. A positive difference favors owning at that date. The first positive year can reverse later.

The life plan tracks the home's market value and outstanding loan separately. It excludes unrealized selling costs until a hypothetical exit. A down payment transfers wealth into equity. Monthly principal and interest, property taxes, maintenance, insurance, HOA and transaction costs affect cash. Relocation changes assumed costs and flat effective income-tax rates. It does not trigger a home sale. A move benefit is taxable modeled compensation only during work. Leaving within the repayment window triggers a full cash repayment without assuming tax relief.

Health coverage follows the primary person's age and employment. Household premiums and medical claims are annual opening-year estimates. Annual non-premium costs apply the deductible, then coinsurance and any positive out-of-pocket maximum. With no entered premium, the household healthcare allowance applies in addition to modeled non-premium expenses. Avoid duplicating claims in the allowance. The ACA estimate uses the modeled tax household, MAGI and supplied benchmark. Verify marketplace eligibility separately, especially if another employer offers coverage. HSA family limits assume family coverage when filing jointly or modeling dependents. The Medicare stage uses entered premiums. Geography-specific plans, IRMAA, detailed claims and eligibility timing are excluded.

## Risk tests

The default simulation treats the entered real returns as arithmetic averages. It draws one independent annual normal shock shared across invested accounts. The optional compound mode instead sets the median gross annual return to one plus the target rate. It uses lognormal returns with the same arithmetic standard deviation. This increases the arithmetic mean. Use it only to test a different forecast assumption. The fixed path has no volatility in either mode. Volatility is in percentage points. Inflation and cash assumptions remain fixed. Simulated returns cannot fall below a total loss. The test omits regime shifts, changing correlations and joint employment shocks.

Historical tests use each complete overlapping window across the full plan. The observations cover 1928–2025. US total equity returns proxy all stocks, ten-year Treasury returns proxy bonds, and Treasury bills proxy cash. The model divides historical gross returns by the corresponding gross CPI factors, then applies the plan's inflation rate to the resulting real returns. This keeps scheduled nominal wages, obligations, projected tax thresholds and inflation-linked costs on the same dollar scale. The windows share years and cannot be interpreted as independent estimates of future odds.

Success means every year was funded, including the pre-retirement years. The early access flag identifies first gaps before age 60 with combined traditional and Roth balances above that gap. This is a diagnostic. It cannot establish eligibility or whether changing access would prevent later failure. Trials use a common seed for comparisons. Match the trial count and horizon when reproducing results. Percentiles are computed separately at each age and can represent different paths. The lowest terminal wealth and earliest shortfall need not occur in the same path.

## Sources and checks

Contribution limits follow [IRS 2027 retirement adjustments](https://www.irs.gov/irb/2026-48_irb) and the [Roth contribution worksheet](https://www.irs.gov/instructions/i8606). Distribution assumptions follow [IRS Publication 590-B](https://www.irs.gov/publications/p590b) and [applicable RMD ages](https://www.irs.gov/irb/2026-06_IRB). Confirm coverage and medical eligibility against [IRS Publication 969](https://www.irs.gov/publications/p969). Federal thresholds beyond the published schedules are scenario assumptions.

Historical data combine [NYU Stern US investment returns](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/histretSP.html) and [Minneapolis Fed annual CPI changes](https://www.minneapolisfed.org/about-us/monetary-policy/inflation-calculator/consumer-price-index-1913-). Fixed loan examples follow the [CFPB explanation of amortization](https://www.consumerfinance.gov/ask-cfpb/how-does-paying-down-a-mortgage-work-en-1943/). Check lender statements for fees, daily accrual or variable rates.

Run `npm test -- --watchAll=false --runInBand` for the automated checks. The financial fixtures are synthetic.

## Savings and salary search

A saving year is a full forecast row before the first retired row. The salary search adds a fixed real raise to the nominal schedule. It multiplies the raise by the price index, then divides it according to the first earner's selected share when a positive partner salary is active. Birth-year leave fractions apply to the resulting salaries. Scheduled work stops for both at the selected primary age. The retirement conversion and living floor controls can be changed for this comparison.

The second search invests a constant real sum from an independent after-tax source in a taxable account, at the end of each working year. Each addition raises tax basis. It earns returns from the next year and cannot pay an earlier bill. This calculation does not assume the current budget contains that surplus. Do not combine the two search results.

Every candidate uses the same seeded sequence and full horizon. The required count is the ceiling of the target fraction times the number of trials. The solver doubles an upper bracket up to $2 million and then probes an interior grid point using the observed success counts. It stops at adjacent $1,000 annual amounts. If the original plan meets the goal, the answer is zero. A failed search reports the cap. Eligibility cutoffs can break monotonicity, so the bracket is a local estimate. Repeat with multiple seeds. Historical windows are separate.

The salary ledger uses deterministic returns to make annual cash flows inspectable. New savings equal earned income less payroll, other modeled taxes and spending, excluding employer contributions, reinvested gains and transfers of old cash. Debt payments are spending. One-time down payments exchange cash for equity separately. The CSV includes employee retirement contributions, brokerage transfers and employer contributions. Monthly equivalents divide annual values by twelve and do not simulate monthly investment timing.
