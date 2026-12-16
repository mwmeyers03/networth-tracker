/**
 * USD tracking and deterministic scenario calculations. No storage or network I/O.
 * Recorded amounts are aggregated in integer cents. Forecasts use unrounded
 * investment values internally and round monthly debt interest to cents.
 */
const types = ['cash', 'investment', 'retirement', 'property', 'other', 'debt'];
const cents = value => Math.round(value * 100);
const money = amount => amount === 0 ? 0 : amount / 100;
const key = name => name.trim().toLowerCase();
const dateKey = date => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'),
].join('-');

export function today() {
  return dateKey(new Date());
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function label(value, field) {
  check(typeof value === 'string' && value.trim() && value.length <= 100 &&
    !Array.from(value).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127),
  field + ' must be 1–100 characters without control characters.');
  return value.trim();
}

function number(value, field, min, max) {
  check(Number.isFinite(value) && value >= min && value <= max,
    field + ' must be a number from ' + min + ' to ' + max + '.');
  return value;
}

function amount(value, field, minimum = 0) {
  number(value, field, minimum, 999999999999);
  check(money(cents(value)) === value, field + ' can have up to two decimal places.');
  return value;
}

function validDate(value, now) {
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= '1900-01-01' && value <= now, 'Enter a date from 1900 through today.');
  const [y, m, d] = value.split('-').map(Number);
  check(dateKey(new Date(y, m - 1, d, 12)) === value, 'Invalid calendar date ' + value + '.');
  return value;
}

function list(items, field, max, clean, unique = row => row.id) {
  check(Array.isArray(items) && items.length <= max, 'Expected up to ' + max + ' entries in ' + field + '.');
  const seen = new Set();
  return Array.from(items, (item, i) => {
    check(item && typeof item === 'object' && !Array.isArray(item), 'Invalid entry in ' + field + '.');
    try {
      const row = clean(item);
      const id = unique(row);
      check(!seen.has(id), 'Duplicate entry ' + id + '.');
      seen.add(id);
      return row;
    } catch (error) {
      throw new Error(field + ' #' + (i + 1) + ' — ' + error.message);
    }
  });
}

export function validatePlan(plan) {
  check(plan && typeof plan === 'object', 'Missing forecast assumptions.');
  check(Number.isInteger(plan.years), 'Use a whole number of years.');
  return {
    income: amount(plan.income, 'Monthly income'),
    spend: amount(plan.spend, 'Monthly spending'),
    monthly: amount(plan.monthly, 'Monthly investment'),
    extra: amount(plan.extra, 'Extra debt payment'),
    rate: number(plan.rate, 'Annual return', -99, 100),
    inflation: number(plan.inflation, 'Inflation', 0, 100),
    years: number(plan.years, 'Forecast years', 1, 60),
    goal: amount(plan.goal, 'Goal'),
  };
}

// Explicitly rebuild the schema. A malformed backup fails as a whole, before
// any active state is touched. Arbitrary JSON keys never become object paths.
export function validate(state) {
  check(state && state.version === 2, 'Expected a version 2 tracker backup.');
  const now = today();
  const id = row => label(row.id, 'ID');
  const accounts = list(state.accounts, 'Accounts', 1000, a => {
    check(types.includes(a.type), 'Invalid account type.');
    const subtype = a.type === 'retirement' ? (a.subtype || 'traditional') :
      a.type === 'investment' ? 'taxable' : null;
    if (a.type === 'retirement') check(['traditional','roth','hsa'].includes(subtype), 'Invalid retirement account.');
    const entries = list(a.history, 'Balances', 50000, h => ({
      date: validDate(h.date, now), amount: amount(h.amount, 'Balance'),
    }), h => h.date).sort((a,b) => a.date.localeCompare(b.date));
    check(entries.length, 'Record at least one balance.');
    if (a.type === 'debt') {
      number(a.apr, 'APR', 0, 100);
      check(money(cents(a.apr)) === a.apr, 'APR can have up to two decimal places.');
    }
    return {
      id: id(a), name: label(a.name, 'Account name'), type: a.type, ...(subtype ? {subtype} : {}),
      apr: a.type === 'debt' ? a.apr : 0,
      payment: a.type === 'debt' ? amount(a.payment, 'Monthly payment') : 0,
      history: entries,
    };
  });
  const transactions = list(state.transactions, 'Transactions', 100000, t => {
    check(['income', 'expense'].includes(t.kind), 'Invalid transaction kind.');
    return {
      id: id(t), date: validDate(t.date, now), label: label(t.label, 'Description'),
      category: label(t.category, 'Category'), amount: amount(t.amount, 'Amount', 0.01), kind: t.kind,
    };
  });
  const budget = list(state.budget, 'Budget', 2000, b => ({
    id: id(b), category: label(b.category, 'Category'), limit: amount(b.limit, 'Budget limit'),
  }));
  check(new Set(budget.map(b => key(b.category))).size === budget.length, 'Duplicate budget category.');
  const scenarios = list(state.scenarios, 'Scenarios', 100, s => ({
    id: id(s), name: label(s.name, 'Scenario name'), ...validatePlan(s),
  }));
  // Keep all actuals representable to the cent when combined.
  const total = values => values.reduce((sum, x) => sum + cents(x), 0);
  const exposure = total(accounts.map(a => a.history.reduce((n,h) => Math.max(n,h.amount), 0)));
  check([exposure, total(accounts.map(a => a.payment)), total(transactions.map(t => t.amount)),
    total(budget.map(b => b.limit))].every(n => n <= 2 ** 52),
  'Total amounts are too large to track to the cent.');
  return { version: 2, accounts, transactions, budget, plan: validatePlan(state.plan), scenarios };
}

// Accounts are independent series. No mark by the cutoff means no recorded
// value yet. A new mark on one account never overwrites any other account.
export function balance(account, date = today()) {
  let latest;
  for (const mark of account.history) {
    if (mark.date <= date && (!latest || mark.date > latest.date)) latest = mark;
  }
  return latest ? latest.amount : 0;
}

function empty() {
  return { cash: 0, invested: 0, property: 0, other: 0, debt: 0, payments: 0 };
}

function record(buckets, account, before, after) {
  const group = ['investment','retirement'].includes(account.type) ? 'invested' : account.type;
  buckets[group] += cents(after) - cents(before);
  if (group === 'debt') buckets.payments += cents(account.payment || 0) * (Number(after > 0) - Number(before > 0));
}

function summary(b) {
  const assets = b.cash + b.invested + b.property + b.other;
  return {
    cash: money(b.cash), invested: money(b.invested), property: money(b.property), other: money(b.other),
    debt: money(b.debt), payments: money(b.payments), assets: money(assets), netWorth: money(assets - b.debt),
  };
}

export function summarize(accounts, date = today()) {
  const buckets = empty();
  for (const account of accounts) record(buckets, account, 0, balance(account, date));
  return summary(buckets);
}

export function history(accounts) {
  const events = accounts.flatMap(account => account.history.map(h => ({ ...h, account })));
  events.sort((a,b) => a.date.localeCompare(b.date));
  const buckets = empty(), last = new Map(), series = [];
  for (let i = 0; i < events.length; i++) {
    const { date, account, amount } = events[i];
    record(buckets, account, last.get(account.id) || 0, amount);
    last.set(account.id, amount);
    if (events[i + 1]?.date !== date) series.push({ date, ...summary(buckets) });
  }
  return series;
}

export function monthlyHistory(accounts, count = 12, end = today()) {
  check(Number.isInteger(count) && count >= 1 && count <= 2400, 'Use 1–2400 months.');
  const [year, month] = end.split('-').map(Number);
  const series = history(accounts);
  let cursor = 0;
  return Array.from({ length: count }, (_, i) => {
    const date = i === count - 1 ? end : dateKey(new Date(year, month + i - count + 1, 0, 12));
    while (cursor < series.length && series[cursor].date <= date) cursor++;
    return { ...(series[cursor - 1] || summary(empty())), date };
  });
}

export function changes(accounts, from, to = today()) {
  return accounts.map(a => {
    const before = balance(a, from), after = balance(a, to);
    const change = money((cents(after) - cents(before)) * (a.type === 'debt' ? -1 : 1));
    return { id: a.id, name: a.name, type: a.type, before, after, change };
  });
}

export function cashflow(transactions, budget, month = today().slice(0,7)) {
  const lines = new Map();
  let income = 0, expenses = 0, limit = 0;
  for (const b of budget) {
    lines.set(key(b.category), { category: b.category, limit: cents(b.limit), spent: 0 });
    limit += cents(b.limit);
  }
  for (const t of transactions) {
    if (t.date.slice(0,7) !== month) continue;
    const value = cents(t.amount);
    if (t.kind === 'income') income += value;
    else {
      expenses += value;
      const k = key(t.category);
      if (!lines.has(k)) lines.set(k, { category: t.category, limit: 0, spent: 0 });
      lines.get(k).spent += value;
    }
  }
  const categories = Array.from(lines.values(), line => ({
    category: line.category, limit: money(line.limit), spent: money(line.spent),
    remaining: money(line.limit - line.spent),
  }));
  return {
    income: money(income), expenses: money(expenses), net: money(income - expenses),
    limit: money(limit), remaining: money(limit - expenses), categories,
  };
}

// Model fixed monthly amortization. Interest accrues on opening balances,
// then scheduled payments, then extra dollars in decreasing APR order.
// https://www.consumerfinance.gov/ask-cfpb/what-is-negative-amortization-en-103/
// https://files.consumerfinance.gov/f/documents/cfpb_ymyg-toolkit_reducing-debt-worksheet.pdf
function accrue(debt) {
  // Basis points over 12 months. Split off full $1,200 blocks to avoid
  // overflow in the product or rounding down a half-cent tie by accident.
  const bps = Math.round(debt.apr * 100);
  const interest = Math.floor(debt.due / 120000) * bps +
    Math.round((debt.due % 120000) * bps / 120000);
  debt.due += interest;
  return interest;
}

function pay(debt, available) {
  const payment = Math.min(debt.due, available);
  debt.due -= payment;
  return payment;
}

export function payoff(account, extra = 0) {
  const debt = { due: cents(balance(account)), apr: account.apr };
  const payment = cents(account.payment) + cents(amount(extra, 'Extra payment'));
  let interest = 0, months = 0;
  while (debt.due > 0 && months < 1200) {
    const charge = accrue(debt);
    if (payment <= charge) return { months: null, interest: null };
    interest += charge;
    pay(debt, payment);
    months++;
  }
  return debt.due ? { months: null, interest: null } : { months, interest: money(interest) };
}

/**
 * Scenario only. Constant nominal take-home and non-debt spending. No taxes,
 * fees, cash yield, property appreciation, liquidation, or financing of gaps.
 * APR is nominal. Investment return is effective annual, deposits at month-end.
 * https://www.investor.gov/financial-tools-calculators/calculators/compound-interest-calculator
 * Inflation discounts net worth only. Negative cash reports missing funding,
 * even if a later surplus restores it. Check shortfallMonth before using goals.
 */
export function project(accounts, plan) {
  const p = validatePlan(plan);
  const start = summarize(accounts);
  const debts = accounts.filter(a => a.type === 'debt').map(a => ({
    apr: a.apr, due: cents(balance(a)), payment: cents(a.payment),
  })).sort((a,b) => b.apr - a.apr);
  let invested = cents(start.invested), cash = cents(start.cash), interest = 0;
  const other = cents(start.property) + cents(start.other);
  const monthlyFactor = (1 + p.rate / 100) ** (1 / 12);
  const leftover = cents(p.income) - cents(p.spend) - cents(p.monthly);
  const years = [];
  let goalMonth = null, debtFreeMonth = null, shortfallMonth = null;
  for (let month = 0; month <= 12 * p.years; month++) {
    if (month) {
      cash += leftover;
      invested = invested * monthlyFactor + cents(p.monthly);
      for (const debt of debts) {
        interest += accrue(debt);
        cash -= pay(debt, debt.payment);
      }
      let extra = cents(p.extra);
      for (const debt of debts) {
        if (!extra) break;
        const paid = pay(debt, extra);
        cash -= paid;
        extra -= paid;
      }
    }
    const debt = debts.reduce((s,d) => s + d.due, 0);
    const assets = Math.round(invested) + other + Math.max(cash, 0);
    const gap = Math.max(-cash, 0);
    const worth = assets - debt - gap;
    if (goalMonth === null && worth >= cents(p.goal)) goalMonth = month;
    if (debtFreeMonth === null && debt === 0) debtFreeMonth = month;
    if (shortfallMonth === null && cash < 0) shortfallMonth = month;
    if (month % 12 === 0) {
      const year = month / 12;
      years.push({
        year, netWorth: money(worth), real: money(Math.round(worth / (1 + p.inflation / 100) ** year)),
        cash: money(cash), invested: money(Math.round(invested)), debt: money(debt),
        interest: money(interest), assets: money(assets), fundingGap: money(gap),
      });
    }
  }
  return { years, goalMonth, debtFreeMonth, interest: money(interest), shortfallMonth };
}
