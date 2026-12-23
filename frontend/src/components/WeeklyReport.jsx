import { ArrowDownLeft, ArrowUpRight, Pencil, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useState } from 'react';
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
import { currency, money, moveDate, shortDate } from '../finance';
import useResource from '../hooks/useResource';
import CategoryIcon from './CategoryIcon';
import { Feedback } from './Shared';

const compact = new Intl.NumberFormat('en-ET', {
  notation: 'compact',
  maximumFractionDigits: 1
});
const label = (iso) => shortDate(`${iso}T12:00`);

function Trend({ weeks, net, setNet }) {
  const series = net
    ? [['net_flow', 'Net flow', 'var(--chart-green)']]
    : [
        ['total_credit', 'Income', 'var(--chart-green)'],
        ['total_debit', 'Expenses', 'var(--chart-orange)']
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
        <span>Last 8 weeks · {currency}</span>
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
            <BarChart data={weeks} margin={{ top: 10, right: 5, left: -2, bottom: 0 }} barGap={4}>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
              <XAxis
                dataKey="week_start"
                tickFormatter={label}
                tickLine={false}
                axisLine={false}
                dy={6}
                minTickGap={10}
                fontSize={11}
                stroke="var(--muted)"
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                fontSize={11}
                width={54}
                tickFormatter={(value) => compact.format(value)}
                stroke="var(--muted)"
              />
              <Tooltip
                formatter={(value) => money(value)}
                labelFormatter={(value) => `Week of ${label(value)}`}
                contentStyle={{
                  borderRadius: 10,
                  fontSize: 13,
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--line)'
                }}
                itemStyle={{ color: 'var(--text)' }}
                cursor={{ fill: 'var(--soft)' }}
              />
              <ReferenceLine y={0} stroke="var(--line)" />
              {series.map(([key, name, color]) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={name}
                  fill={color}
                  radius={[6, 6, 1, 1]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
          <div className="sr-only">
            <table>
              <caption>Eight weekly totals in Ethiopian birr (ETB)</caption>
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
  const percent = budget ? (spent / budget) * 100 : 0;
  return (
    <section className="panel spending">
      <div className="row">
        <h2>Weekly budget</h2>
        <button type="button" className="text-button" onClick={editBudget}>
          {budget && <Pencil size={14} />}
          {budget ? 'Edit' : 'Set budget'}
        </button>
      </div>
      {budget ? (
        <div className="budget-info">
          <div
            className={`ring${difference < 0 ? ' over' : ''}`}
            style={{ '--progress': `${Math.min(percent, 100)}%` }}
          >
            <span className="ring-label">
              {percent > 999 ? '999%+' : `${Math.round(percent)}%`}
              <span className="sr-only"> of weekly budget spent</span>
            </span>
          </div>
          <div className="budget-label">
            <strong>{money(spent)}</strong> of {money(budget)}
            <small className={difference < 0 ? 'danger-text' : 'remaining'}>
              {money(Math.abs(difference))} {difference < 0 ? 'over budget' : 'remaining'}
            </small>
          </div>
        </div>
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
            onClick={() => explore(category)}
          >
            <CategoryIcon category={category} />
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

function Metric({ weeks, field, label, icon: Icon, tone }) {
  const values = weeks.map((week) => week[field]);
  const current = values.at(-1);
  const previous = values.at(-2);
  const previousCents = Math.round(previous * 100);
  const change = Math.round(current * 100) - previousCents;
  const delta = previousCents ? Math.abs((change / previousCents) * 100) : null;
  const TrendIcon = change > 0 ? TrendingUp : TrendingDown;
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const points = values
    .map((amount, index) => {
      const y = range ? 35 - ((amount - low) / range) * 30 : 20;
      return `${index * 15},${y}`;
    })
    .join(' ');
  return (
    <div className={`metric ${tone}`}>
      <span className="metric-title">
        <Icon />
        {label}
      </span>
      <strong>{money(current)}</strong>
      <div className="metric-footer">
        <span className="comparison">
          {change !== 0 && <TrendIcon size={15} aria-hidden="true" />}
          {change === 0 ? (
            'Unchanged'
          ) : (
            <>
              {delta == null || delta > 999 || tone === 'net'
                ? money(Math.abs(change) / 100)
                : `${delta < 0.1 ? '<0.1' : Number(delta.toFixed(1))}%`}
              {change > 0 ? ' more' : ' less'}
            </>
          )}
        </span>
        <span>vs prior week</span>
      </div>
      {tone !== 'net' && range > 0 && (
        <svg className="sparkline" viewBox="-3 0 112 44" aria-hidden="true">
          <defs>
            <linearGradient id={tone} x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".2" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,44 ${points} 105,44`} fill={`url(#${tone})`} />
          <polyline
            points={points}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}

export default function WeeklyReport({ revision, budget, editBudget, week, showHistory }) {
  const [net, setNet] = useState(false);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const params = new URLSearchParams({ detail: 'true', date: week, timezone });
  const { data, error, retry, loading } = useResource(`/report/weekly?${params}`, revision);
  const current = data?.weeks.at(-1);
  const end = moveDate(week, 6);

  return (
    <>
      {error || loading ? (
        <Feedback error={error} retry={retry}>
          Loading report…
        </Feedback>
      ) : (
        <>
          <section className="summary" aria-label="Weekly totals">
            <Metric weeks={data.weeks} field="net_flow" tone="net" label="Net flow" icon={Wallet} />
            <Metric
              weeks={data.weeks}
              field="total_credit"
              tone="earnings"
              label="Income"
              icon={ArrowDownLeft}
            />
            <Metric
              weeks={data.weeks}
              field="total_debit"
              tone="outgoing"
              label="Expenses"
              icon={ArrowUpRight}
            />
          </section>
          <div className="analytics">
            <Trend weeks={data.weeks} net={net} setNet={setNet} />
            <Spending
              spent={current.total_debit}
              categories={data.categories}
              budget={budget}
              editBudget={editBudget}
              explore={(category) => {
                const scope = category
                  ? { category }
                  : { excluded: data.categories.map((row) => row.category).filter(Boolean) };
                showHistory({ ...scope, type: 'debit', start: week, end });
              }}
            />
          </div>
        </>
      )}
    </>
  );
}
