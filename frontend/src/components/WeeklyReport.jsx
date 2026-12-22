import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Wallet
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { money, moveDate, shortDate, weekStart } from '../finance';
import useResource from '../hooks/useResource';
import { Feedback } from './Shared';

const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 1
});
const label = (iso) => shortDate(`${iso}T12:00`);

function Trend({ weeks, net, setNet }) {
  const series = net
    ? [['net_flow', 'Net flow', '#167e68']]
    : [
        ['total_credit', 'Income', '#19846d'],
        ['total_debit', 'Expenses', '#efaa75']
      ];
  const empty = !weeks.some((week) => week.total_credit || week.total_debit);

  return (
    <section className="panel chart-panel">
      <div className="row">
        <h2>Cash flow</h2>
        <select
          className="chart-select"
          value={net ? 'net' : 'both'}
          aria-label="Chart view"
          onChange={(e) => setNet(e.target.value === 'net')}
        >
          <option value="both">Income &amp; expenses</option>
          <option value="net">Net flow</option>
        </select>
      </div>
      <div className="legend">
        <span>Last 8 weeks</span>
        {series.map(([key, name, color]) => (
          <span key={key}>
            <i style={{ backgroundColor: color }} />
            {name}
          </span>
        ))}
      </div>
      {empty ? (
        <div className="empty chart-empty">
          Your cash flow chart will appear here after your first entry in this period.
        </div>
      ) : (
        <div className="chart">
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            initialDimension={{ width: 300, height: 225 }}
          >
            <BarChart data={weeks} margin={{ top: 10, right: 5, left: -2, bottom: 0 }} barGap={3}>
              <CartesianGrid vertical={false} stroke="#dde7e3" strokeDasharray="4 4" />
              <XAxis
                dataKey="week_start"
                tickFormatter={label}
                tickLine={false}
                axisLine={false}
                dy={6}
                minTickGap={10}
                fontSize={11}
                stroke="#596b65"
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                fontSize={11}
                width={54}
                tickFormatter={(value) => compact.format(value)}
                stroke="#596b65"
              />
              <Tooltip
                formatter={(value) => money(value)}
                labelFormatter={(value) => `Week of ${label(value)}`}
                contentStyle={{ borderRadius: 10, fontSize: 13 }}
                cursor={{ fill: '#eef5f2' }}
              />
              <ReferenceLine y={0} stroke="#c8d6d1" />
              {series.map(([key, name, color]) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={name}
                  fill={color}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={23}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
          <div className="sr-only">
            <table>
              <caption>Eight weekly totals in dollars</caption>
              <thead>
                <tr>
                  <th>Week of</th>
                  <th>Income</th>
                  <th>Expenses</th>
                  <th>Net flow</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week.week_start}>
                    <th>{week.week_start}</th>
                    <td>{money(week.total_credit)}</td>
                    <td>{money(week.total_debit)}</td>
                    <td>{money(week.net_flow)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function Spending({ spent, categories, budget, editBudget, explore }) {
  const difference = (Math.round(budget * 100) - Math.round(spent * 100)) / 100;
  return (
    <section className="panel spending">
      <div className="row">
        <h2>Weekly budget</h2>
        <button type="button" className="text-button" onClick={editBudget}>
          {budget ? 'Edit' : 'Set budget'}
        </button>
      </div>
      {budget ? (
        <>
          <div className="budget-label">
            <strong>{money(spent)}</strong> of {money(budget)}
          </div>
          <progress
            className={spent > budget ? 'over' : ''}
            aria-label="Budget spent"
            value={spent}
            max={budget}
          />
          <small className={difference < 0 ? 'danger-text' : ''}>
            {money(Math.abs(difference))} {difference < 0 ? 'over budget' : 'remaining'}
          </small>
        </>
      ) : (
        <p className="hint">Set a weekly limit to track how much you have left.</p>
      )}
      <div className="breakdown">
        <h3>Spending by category</h3>
        {!categories.length && <p className="hint">No expenses for this week.</p>}
        {categories.map(({ category, amount }) => (
          <button
            key={JSON.stringify(category)}
            type="button"
            className="category-link"
            disabled={!category}
            onClick={() => explore(category)}
          >
            <span className="category-label">{category || 'Other categories'}</span>
            <span className="track">
              <i style={{ width: `${(amount / spent) * 100}%` }} />
            </span>
            {money(amount)}
          </button>
        ))}
      </div>
    </section>
  );
}

export default function WeeklyReport({ revision, budget, editBudget, week, setWeek, showHistory }) {
  const [net, setNet] = useState(false);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const params = new URLSearchParams({ detail: 'true', date: week, timezone });
  const { data, error, retry, loading } = useResource(`/report/weekly?${params}`, revision);
  const current = data?.weeks.at(-1);
  const end = moveDate(week, 6);
  const today = weekStart();
  const year = end.slice(0, 4);

  return (
    <>
      <div className="week-nav">
        <CalendarDays size={17} />
        <span>
          {label(week)}
          {week.slice(0, 4) === year ? '' : `, ${week.slice(0, 4)}`} – {label(end)}, {year}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Previous week"
          onClick={() => setWeek(moveDate(week, -7))}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Next week"
          onClick={() => setWeek(moveDate(week, 7))}
        >
          <ChevronRight size={18} />
        </button>
        {week !== today && (
          <button type="button" className="text-button" onClick={() => setWeek(today)}>
            This week
          </button>
        )}
      </div>
      {error || loading ? (
        <Feedback error={error} retry={retry}>
          Loading report…
        </Feedback>
      ) : (
        <>
          <section className="summary" aria-label="Weekly totals">
            <div className="metric net">
              <span>
                <Wallet />
                Net flow
              </span>
              <strong>{money(current.net_flow)}</strong>
            </div>
            <div className="metric">
              <span>
                <ArrowDownLeft className="income" />
                Income
              </span>
              <strong>{money(current.total_credit)}</strong>
            </div>
            <div className="metric">
              <span>
                <ArrowUpRight className="expense" />
                Expenses
              </span>
              <strong>{money(current.total_debit)}</strong>
            </div>
          </section>
          <div className="analytics">
            <Trend weeks={data.weeks} net={net} setNet={setNet} />
            <Spending
              spent={current.total_debit}
              categories={data.categories}
              budget={budget}
              editBudget={editBudget}
              explore={(category) => showHistory({ category, type: 'debit', start: week, end })}
            />
          </div>
        </>
      )}
    </>
  );
}
