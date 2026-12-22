import { useCallback, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowUpRight,
  Layers3,
  Radio,
  RefreshCw,
} from 'lucide-react';
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { logLevels, type TimeRange } from '../../../shared/contracts';
import { Feedback, formatTime, number, Severity } from '../components/common';
import { useResource } from '../components/useResource';
import { statsApi } from '../services/api';

const severityColors = {
  DEBUG: '#a78bfa',
  INFO: '#60a5fa',
  WARN: '#fbbf24',
  ERROR: '#fb7185',
};
const ranges: { id: TimeRange; label: string }[] = [
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
];
const hours = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const days = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
});
const tooltipStyle = {
  background: '#101a2b',
  borderColor: '#34455f',
  color: '#f8fafc',
  borderRadius: 8,
};
const chartDimensions = { width: 320, height: 200 };

export function Dashboard() {
  const [range, setRange] = useState<TimeRange>('24h');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  const load = useCallback(
    (signal: AbortSignal) => statsApi.dashboard(range, signal),
    [range],
  );
  const { data, error, loading } = useResource(load, revision);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">
            Log volume and application health across your services.
          </p>
        </div>
        <div className="toolbar">
          <div className="range-group" role="group" aria-label="Time range">
            {ranges.map(({ id, label }) => (
              <button
                key={id}
                aria-pressed={range === id}
                onClick={() => setRange(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className="button secondary"
            aria-label="Refresh dashboard"
            onClick={refresh}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      {data ? (
        <DashboardContent data={data} range={range} />
      ) : (
        <div className="panel">
          <Feedback loading={loading} error={error} retry={refresh} />
        </div>
      )}
    </>
  );
}

function DashboardContent({
  data,
  range,
}: {
  data: Awaited<ReturnType<typeof statsApi.dashboard>>;
  range: TimeRange;
}) {
  const { overview, timeline, applications } = data;
  const {
    totalLogs,
    totalApplications,
    activeApplications,
    errorRate,
    recentErrors,
    severity,
  } = overview;
  const metrics = [
    {
      label: 'Total logs',
      value: number.format(totalLogs),
      icon: Activity,
      tone: 'blue',
    },
    {
      label: 'Registered applications',
      value: number.format(totalApplications),
      icon: Layers3,
      tone: 'violet',
    },
    {
      label: 'Active applications',
      value: number.format(activeApplications),
      icon: Radio,
      tone: 'green',
    },
    {
      label: 'Error rate',
      value: `${errorRate}%`,
      icon: AlertOctagon,
      tone: 'rose',
    },
  ];
  const distribution = logLevels.map((level) => ({
    level,
    count: severity[level],
  }));
  return (
    <div className="dashboard-grid">
      <div className="metric-grid">
        {metrics.map(({ label, value, icon: Icon, tone }) => (
          <article className="panel metric" key={label}>
            <span className={`metric-icon ${tone}`}>
              <Icon size={18} />
            </span>
            <div className="muted">{label}</div>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <div className="chart-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Log activity</h2>
              <p className="muted">
                {range === '24h' ? 'Hourly' : 'Daily'} volume in UTC
              </p>
            </div>
            <span className="chart-key">
              <span /> Logs
            </span>
          </div>
          <div
            className="activity-chart"
            role="img"
            aria-label={`Log activity over time, ${number.format(totalLogs)} logs`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={chartDimensions}
            >
              <LineChart
                data={timeline}
                margin={{ right: 20, top: 8, bottom: 6, left: 0 }}
              >
                <CartesianGrid
                  stroke="#2a3a52"
                  vertical={false}
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="timestamp"
                  tickFormatter={(value: string) =>
                    (range === '24h' ? hours : days).format(new Date(value))
                  }
                  tick={{ fill: '#9eacc1', fontSize: 11 }}
                  minTickGap={28}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  width={42}
                  tick={{ fill: '#9eacc1', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  labelFormatter={(value) => `${formatTime(String(value))} UTC`}
                  contentStyle={tooltipStyle}
                />
                <Line
                  type="monotone"
                  dataKey="count"
                  name="Logs"
                  stroke="#60a5fa"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Severity distribution</h2>
              <p className="muted">Log counts by level</p>
            </div>
          </div>
          <div className="severity-chart">
            <div className="donut" aria-hidden="true">
              {totalLogs ? (
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  initialDimension={chartDimensions}
                >
                  <PieChart>
                    <Pie
                      data={distribution.filter(({ count }) => count > 0)}
                      dataKey="count"
                      nameKey="level"
                      innerRadius="64%"
                      outerRadius="89%"
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {distribution
                        .filter(({ count }) => count > 0)
                        .map(({ level }) => (
                          <Cell key={level} fill={severityColors[level]} />
                        ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-donut" />
              )}
              <div className="donut-total">
                <strong>{number.format(totalLogs)}</strong>
                <span>Logs</span>
              </div>
            </div>
            <ul className="severity-list">
              {distribution.map(({ level, count }) => (
                <li key={level}>
                  <Severity level={level} />
                  <strong>{number.format(count)}</strong>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
      <div className="chart-grid bottom-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Top applications</h2>
            <Link className="text-link" to="/applications">
              Applications <ArrowUpRight size={14} />
            </Link>
          </div>
          {applications.length ? (
            <ul className="ranked-list">
              {applications.map((application) => (
                <li key={application.applicationId}>
                  <div>
                    <Link
                      className="text-link"
                      to={`/logs?applicationId=${application.applicationId}`}
                    >
                      {application.name}
                    </Link>
                    <strong>{number.format(application.count)}</strong>
                  </div>
                  <div className="volume-track">
                    <span
                      style={{
                        width: `${(100 * application.count) / applications[0].count}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Feedback empty="No application activity in this time range." />
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>Recent errors</h2>
            <Link className="text-link" to="/logs?level=ERROR">
              Explore logs <ArrowUpRight size={14} />
            </Link>
          </div>
          {recentErrors.length ? (
            <ul className="recent-list">
              {recentErrors.map((log) => (
                <li key={log.id}>
                  <Severity level="ERROR" />
                  <div>
                    <p className="mono">{log.message}</p>
                    <small className="muted">
                      {log.applicationName} ·{' '}
                      <time dateTime={log.timestamp}>
                        {formatTime(log.timestamp)}
                      </time>
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Feedback empty="No errors in this time range." />
          )}
        </section>
      </div>
    </div>
  );
}
