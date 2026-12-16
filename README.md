# Net Worth Tracker

A local-first React and Electron planner for comparing retirement dates, investments and household choices. It starts with illustrative assumptions and no recorded assets. Open **Explore sample** to try a temporary example, **Import plan** for a saved JSON book or **Accounts** to enter balances.

## Work backward from a retirement goal

In **Savings target**, choose the first age without either salary, the annual spending goal in opening-year dollars and the percentage of paths to fund. Start with a preview, then rerun on 5,000 paths. Try another seed to gauge sensitivity. The salary case can be saved as a new scenario for the timeline, comparison and stress tests.

| Question | What the app changes |
| --- | --- |
| How much more do we need to earn? | Increases gross salary and reruns taxes, payroll, contribution limits and employer deposits. |
| What if we already have after-tax money to invest? | Adds a taxable deposit at each working year-end and increases basis by the same amount. |
| How far would a particular raise get us? | Runs the proposed real raise on identical market paths and shows the projected income and savings ledger. |

These approaches are alternatives. For a delayed second paycheck, the first earner carries all of the increase until both have pay. The default split is equal thereafter. In the salary table, savings include employee contributions. The employer column is separate. Exports distinguish calendar-year amounts from constant purchasing power.

**Check the model** with three years to save, no assets or income, zero inflation, fees and returns, and three $20,000 retirement withdrawals. A $20,000 annual outside deposit is enough. Salary must be higher because payroll and income taxes reduce the cash that reaches the account. This boundary case is covered in [goal.test.js](src/goal.test.js). See the [search algorithm](src/goal.js) and [interactive calculator](src/GoalPanel.jsx).

## Plan a decision

1. Record balances as of the opening year. Use positive amounts for debt. Keep separate accounts for traditional, Roth and HSA balances. Use **Check in** on later dates. Record a zero balance when closing an account to preserve its history.
2. Open **Taxes** and enter year-specific wages, self-employment income, investments, deductions and payments. Use taxable W-2 amounts after payroll deductions. The remaining positive liability reduces wealth once. Avoid adding the same obligation as a debt.
3. In **Life plan**, set the opening year, age, work timeline and spending goals. Enter salary overrides in nominal dollars. Enter household estimates in opening-year dollars. Review all assumptions, especially premiums, state-rate estimates, unknown investment basis, employer vesting, cost changes and the partner stop age.
4. Use **Compare → Duplicate** before trying a different retirement age or investment strategy. Every scenario has independent assumptions. Balances, actual transactions, lots and the current tax estimate are shared. Select up to six scenarios and compare real or nominal wealth, funding gaps, historical windows and simulated outcomes. The conversion grid can save any selected combination to its own scenario.
5. Check **Timeline** for contributions, market growth, fees, withdrawals, funding gaps and taxes. **Risk tests** lets you change the seed, number of trials and volatility. Export the underlying rows as CSV.
6. In **Investments**, enter individual lots at manual prices. Their market values reconcile to account balances, which remain the source of wealth. Copy taxable basis only after reconciling. Set weights that sum to 100% and deliberately apply the mix to the current plan. Use the purchase simulator for a separate lump-sum versus installment comparison.
7. Use **Budget** for actual income and expenses. Exclude transfers, including card payments for purchases already entered. Cash-flow records leave reported balances untouched. Explicit buttons can copy planned categories to recurring limits or apply the limit total to the forecast.

See [FINANCE.md](FINANCE.md) for model conventions, limitations and data provenance. The model uses annual timing. Verify taxes, account access, insurance eligibility and estimates with the underlying records before relying on an outcome.

## Local data

- Data stays in the browser or Electron profile. There is no bank connection, cloud sync, AI service or market-price feed in the current planner. External source links open only on request.
- The top-right download and **Backups** export a complete version 3 JSON book. Keep the file private and off public sites. It is unencrypted. Data stays with the profile and origin, so use exports when moving to another browser, device or installation.
- JSON restore validates the whole book, shows a summary and asks before replacing records. CSV imports merge validated rows. Repeated imports of the same transactions match by full row and occurrence count. Reusing an account ID lets you add history, while conflicting same-date balances are rejected.
- Export the existing CSVs as templates. Use the listed column order, positive USD amounts with at most two decimals and dates in YYYY-MM-DD format. Set one stable ID per account. Retain the subtype column even for accounts that leave it blank.
- Valid edits save automatically. Undo retains up to 12 recent edit groups during the session. When available, **Download session-start copy** recovers the saved state from the last load. Download a backup before large changes or removing data.
- If another window saves a change, reload before editing. Browser storage may be cleared or unavailable in private mode. Use regular backups. The app does not silently replace damaged saved data.

## Development

Use Node.js and npm in the project directory.

- `npm ci` installs pinned dependencies.
- `npm start` runs the active web planner.
- `npm test -- --watchAll=false --runInBand` runs automated checks.
- `npm run build` generates static files in the build directory. Keep the files together and open index.html or serve the directory on a trusted origin.
- `npm run electron:dev` runs the local desktop development version.
- `npm run electron:build` packages the Windows app.

The entry point is `src/index.js`. The interface is in `Tracker.jsx`, `TaxPanel.js`, `InvestmentPanel.js` and `ScenarioRisk.js`. The calculation modules are `finance.js`, `planner.js`, `tax.js` and `sequences.js`. Storage and CSV handling live in `book.js`.

## Earlier calculator

The earlier React calculator uses separate storage keys. Backups can export detected legacy settings for reference or review eligible prior year-end overrides before copying them into an empty book. Verify these were actual balances. The new planner never substitutes the former built-in values for reported balances.

The optional `npm run legacy` command starts the old local development view with cloud fallback disabled. Its own assumptions, AI features and storage remain separate. The legacy source uses separate illustrative amounts. Keep actual balances and backups private. The standard production bundle excludes that entry. The nested Svelte scaffold is independent of this application.
