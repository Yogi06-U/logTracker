import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { logLevels, type Log, type LogLevel } from '../../../shared/contracts';
import { Feedback, formatTime, number, Severity } from '../components/common';
import { useResource } from '../components/useResource';
import { appsApi, logsApi } from '../services/api';

function utcInput(value: string) {
  return value ? new Date(`${value}Z`).toISOString() : undefined;
}

export function Logs() {
  const [params] = useSearchParams();
  const requestedLevel = params.get('level');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [applicationId, setApplicationId] = useState(
    params.get('applicationId') ?? '',
  );
  const [level, setLevel] = useState<LogLevel | ''>(
    logLevels.find((item) => item === requestedLevel) ?? '',
  );
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [sort, setSort] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [expanded, setExpanded] = useState('');
  const [historicalName, setHistoricalName] = useState('');
  const apps = useResource(appsApi.list, revision);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    (signal: AbortSignal) =>
      logsApi.list(
        {
          page,
          sort,
          level: level || undefined,
          applicationId: applicationId || undefined,
          search: debounced.trim() || undefined,
          startDate: utcInput(start),
          endDate: utcInput(end),
        },
        signal,
      ),
    [applicationId, debounced, end, level, page, sort, start],
  );
  const { data, loading, error } = useResource(load, revision);
  const resetPage = () => {
    setPage(1);
    setExpanded('');
  };
  const refresh = () => setRevision((value) => value + 1);
  const waitingForSearch = search !== debounced;
  const invalidDates = Boolean(start && end && start > end);
  const filterError = invalidDates
    ? 'End date must be at or after the start date.'
    : error;

  function clear() {
    setSearch('');
    setDebounced('');
    setApplicationId('');
    setLevel('');
    setStart('');
    setEnd('');
    setSort('desc');
    resetPage();
  }

  function filterByApp(log: Log) {
    setApplicationId(log.applicationId);
    setHistoricalName(log.applicationName);
    resetPage();
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Log Explorer</h1>
          <p className="muted">
            Search and inspect events collected from your applications.
          </p>
        </div>
        <button className="button secondary" onClick={refresh}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <section className="panel log-filters" aria-label="Log filters">
        <div className="filter-grid">
          <label>
            Search message
            <div className="input-icon">
              <Search size={16} />
              <input
                placeholder="Search log messages…"
                maxLength={200}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  resetPage();
                }}
              />
            </div>
          </label>
          <label>
            Application
            <select
              value={applicationId}
              onChange={(event) => {
                setApplicationId(event.target.value);
                resetPage();
              }}
            >
              <option value="">All applications</option>
              {applicationId &&
                !apps.data?.some((app) => app.id === applicationId) && (
                  <option value={applicationId}>
                    {historicalName || 'Selected application'}
                  </option>
                )}
              {apps.data?.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Severity
            <select
              value={level}
              onChange={(event) => {
                setLevel(
                  logLevels.find((item) => item === event.target.value) ?? '',
                );
                resetPage();
              }}
            >
              <option value="">All levels</option>
              {logLevels.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            Sort order
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value === 'asc' ? 'asc' : 'desc');
                resetPage();
              }}
            >
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </select>
          </label>
          <label>
            Start date (UTC)
            <input
              type="datetime-local"
              value={start}
              onChange={(event) => {
                setStart(event.target.value);
                resetPage();
              }}
            />
          </label>
          <label>
            End date (UTC)
            <input
              type="datetime-local"
              value={end}
              onChange={(event) => {
                setEnd(event.target.value);
                resetPage();
              }}
            />
          </label>
          <button className="button secondary clear-filters" onClick={clear}>
            <X size={15} /> Clear filters
          </button>
        </div>
        {apps.error && (
          <p className="inline-error" role="alert">
            Application options are unavailable. Use Refresh to retry.
          </p>
        )}
      </section>
      <section className="panel" aria-label="Log results">
        <div className="panel-head">
          <h2>Log events</h2>
          {data && !waitingForSearch && !filterError && (
            <span className="muted text-sm" role="status">
              {number.format(data.pagination.total)} results
            </span>
          )}
        </div>
        {filterError || loading || waitingForSearch ? (
          <Feedback
            loading={!filterError && (loading || waitingForSearch)}
            error={filterError}
            retry={invalidDates ? undefined : refresh}
          />
        ) : data?.data.length ? (
          <LogTable
            logs={data.data}
            expanded={expanded}
            toggle={(id) => setExpanded((open) => (open === id ? '' : id))}
            filterByApp={filterByApp}
          />
        ) : (
          <Feedback
            empty={
              data?.pagination.total
                ? 'This page has no results.'
                : 'No logs matched the current filters.'
            }
          />
        )}
        {data &&
          !waitingForSearch &&
          !filterError &&
          data.pagination.total > 0 && (
            <div className="pagination">
              <span className="muted">
                Page {number.format(page)} of{' '}
                {number.format(data.pagination.totalPages)}
              </span>
              <div className="toolbar">
                <button
                  className="button secondary"
                  disabled={page <= 1}
                  onClick={() => {
                    setExpanded('');
                    setPage(page - 1);
                  }}
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <button
                  className="button secondary"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => {
                    setExpanded('');
                    setPage(page + 1);
                  }}
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
      </section>
    </>
  );
}

function LogTable({
  logs,
  expanded,
  toggle,
  filterByApp,
}: {
  logs: Log[];
  expanded: string;
  toggle: (id: string) => void;
  filterByApp: (log: Log) => void;
}) {
  return (
    <div
      className="table-scroll"
      tabIndex={0}
      aria-label="Scrollable log table"
    >
      <table className="log-table">
        <thead>
          <tr>
            <th scope="col">Timestamp (UTC)</th>
            <th scope="col">Application</th>
            <th scope="col">Severity</th>
            <th scope="col">Message</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <Fragment key={log.id}>
              <tr>
                <td>
                  <time dateTime={log.timestamp} title={log.timestamp}>
                    {formatTime(log.timestamp)}
                  </time>
                </td>
                <td>
                  <button
                    className="text-link"
                    onClick={() => filterByApp(log)}
                  >
                    {log.applicationName}
                  </button>
                </td>
                <td>
                  <Severity level={log.level} />
                </td>
                <td className="mono log-message">{log.message}</td>
                <td>
                  <button
                    className="icon-button"
                    aria-label={`${expanded === log.id ? 'Hide' : 'Show'} metadata for ${log.message}`}
                    aria-expanded={expanded === log.id}
                    onClick={() => toggle(log.id)}
                  >
                    <ChevronDown size={18} />
                  </button>
                </td>
              </tr>
              {expanded === log.id && (
                <tr>
                  <td colSpan={5}>
                    <strong>Metadata</strong>
                    {log.metadata ? (
                      <pre className="mt-2">
                        {JSON.stringify(log.metadata, null, 2)}
                      </pre>
                    ) : (
                      <p className="muted mt-2">No metadata for this event.</p>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
