import { KeyRound, Pencil, Plus, Power, RefreshCw, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Application } from '../../../shared/contracts';
import { Dialog, Feedback, number } from '../components/common';
import { useResource } from '../components/useResource';
import { appsApi, errorMessage, ingestionUrl } from '../services/api';

type ManageDialog =
  | { kind: 'form'; app?: Application }
  | { kind: 'rotate' | 'delete'; app: Application }
  | { kind: 'key'; name: string; apiKey: string };

export function Applications() {
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<ManageDialog>();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const { data, loading, error } = useResource(appsApi.list, revision);
  const refresh = () => setRevision((value) => value + 1);

  function open(next?: ManageDialog) {
    setActionError('');
    setDialog(next);
  }

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      await action();
      refresh();
      setNotice(success);
    } catch (reason) {
      setActionError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialog?.kind !== 'form') return;
    const fields = new FormData(event.currentTarget);
    const values = {
      name: String(fields.get('name') ?? '').trim(),
      description: String(fields.get('description') ?? '').trim(),
    };
    if (!values.name) {
      setActionError('Application name is required.');
      return;
    }
    const app = dialog.app;
    void run(
      async () => {
        if (app) {
          await appsApi.update(app.id, values);
          open();
        } else {
          const { application, apiKey } = await appsApi.create(values);
          open({ kind: 'key', name: application.name, apiKey });
        }
      },
      app ? 'Application updated.' : 'Application registered.',
    );
  }

  function confirm() {
    if (dialog?.kind === 'rotate') {
      const { app } = dialog;
      void run(async () => {
        const { apiKey } = await appsApi.rotate(app.id);
        open({ kind: 'key', name: app.name, apiKey });
      }, 'API key regenerated.');
    }
    if (dialog?.kind === 'delete') {
      const { app } = dialog;
      void run(async () => {
        await appsApi.remove(app.id);
        open();
      }, 'Application permanently deleted.');
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Applications</h1>
          <p className="muted">
            Manage the services that send logs to LogTrack.
          </p>
        </div>
        <div className="toolbar">
          <button
            className="button secondary"
            aria-label="Refresh applications"
            disabled={busy}
            onClick={refresh}
          >
            <RefreshCw size={15} />
          </button>
          <button
            className="button primary"
            disabled={busy}
            onClick={() => open({ kind: 'form' })}
          >
            <Plus size={17} /> Register application
          </button>
        </div>
      </div>
      {notice && (
        <p className="notice mb-4" role="status">
          {notice}
        </p>
      )}
      {actionError && !dialog && (
        <p className="inline-error mb-4" role="alert">
          {actionError}
        </p>
      )}
      <section className="panel" aria-label="Registered applications">
        <div className="panel-head">
          <h2>Registered applications</h2>
          {data && (
            <span className="muted text-sm">
              {number.format(data.length)} registered
            </span>
          )}
        </div>
        {data?.length ? (
          <div
            className="table-scroll"
            tabIndex={0}
            aria-label="Scrollable applications table"
          >
            <table className="apps-table">
              <thead>
                <tr>
                  <th scope="col">Application</th>
                  <th scope="col">Status</th>
                  <th scope="col">Logs</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <strong>{app.name}</strong>
                      {app.description && (
                        <p className="muted app-description">
                          {app.description}
                        </p>
                      )}
                    </td>
                    <td>
                      <span
                        className={`app-status ${app.isActive ? 'active' : ''}`}
                      >
                        {app.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>{number.format(app.logCount)}</td>
                    <td>
                      <div className="toolbar app-actions">
                        <button
                          className="button secondary"
                          disabled={busy}
                          onClick={() => open({ kind: 'form', app })}
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        <button
                          className="button secondary"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                appsApi
                                  .setStatus(app.id, !app.isActive)
                                  .then(() => undefined),
                              app.isActive
                                ? 'Application deactivated.'
                                : 'Application activated.',
                            )
                          }
                        >
                          <Power size={14} />{' '}
                          {app.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          className="button secondary"
                          disabled={busy}
                          onClick={() => open({ kind: 'rotate', app })}
                        >
                          <KeyRound size={14} /> Regenerate key
                        </button>
                        <button
                          className="button secondary delete-button"
                          disabled={busy || app.isActive}
                          title={
                            app.isActive
                              ? 'Deactivate to enable deletion'
                              : 'Permanently delete application'
                          }
                          onClick={() => open({ kind: 'delete', app })}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Feedback
            loading={loading}
            error={error}
            retry={refresh}
            empty={
              data
                ? 'No applications registered. Register a service to start collecting logs.'
                : undefined
            }
          />
        )}
      </section>
      {dialog?.kind === 'form' && (
        <Dialog
          title={dialog.app ? 'Edit application' : 'Register application'}
          close={() => open()}
          busy={busy}
        >
          <form onSubmit={save}>
            <label>
              Application name
              <input
                name="name"
                required
                maxLength={80}
                defaultValue={dialog.app?.name}
                placeholder="auth-service"
              />
            </label>
            <label>
              Description (optional)
              <textarea
                name="description"
                rows={3}
                maxLength={500}
                defaultValue={dialog.app?.description}
              />
            </label>
            {actionError && (
              <p className="inline-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="dialog-actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => open()}
              >
                Cancel
              </button>
              <button className="button primary" type="submit" disabled={busy}>
                {busy ? 'Saving…' : dialog.app ? 'Save changes' : 'Register'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {(dialog?.kind === 'rotate' || dialog?.kind === 'delete') && (
        <Dialog
          title={
            dialog.kind === 'rotate'
              ? 'Regenerate API key?'
              : 'Permanently delete application?'
          }
          close={() => open()}
          busy={busy}
        >
          <p className="muted">
            {dialog.kind === 'rotate' ? (
              <>
                The current key for <strong>{dialog.app.name}</strong> will stop
                working immediately.
              </>
            ) : (
              <>
                <strong>{dialog.app.name}</strong> will be permanently deleted.
                Its historical logs remain available until they expire.
              </>
            )}
          </p>
          {actionError && (
            <p className="inline-error mt-3" role="alert">
              {actionError}
            </p>
          )}
          <div className="dialog-actions">
            <button
              className="button secondary"
              disabled={busy}
              onClick={() => open()}
            >
              Cancel
            </button>
            <button
              className={`button ${dialog.kind === 'delete' ? 'danger' : 'primary'}`}
              disabled={busy}
              onClick={confirm}
            >
              {busy
                ? 'Working…'
                : dialog.kind === 'delete'
                  ? 'Delete permanently'
                  : 'Regenerate key'}
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'key' && (
        <KeyDialog
          name={dialog.name}
          apiKey={dialog.apiKey}
          close={() => open()}
        />
      )}
    </>
  );
}

function KeyDialog({
  name,
  apiKey,
  close,
}: {
  name: string;
  apiKey: string;
  close: () => void;
}) {
  const [copyMessage, setCopyMessage] = useState('');

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(apiKey);
      setCopyMessage('Key copied.');
    } catch {
      setCopyMessage(
        'Clipboard unavailable. Select and copy the key manually.',
      );
    }
  }

  return (
    <Dialog title={`API key for ${name}`} close={close}>
      <p className="muted">
        Copy and store this key now. You can only view it in this dialog.
      </p>
      <div className="key-row">
        <input
          aria-label="New API key"
          className="mono"
          value={apiKey}
          readOnly
          onFocus={(event) => event.target.select()}
        />
        <button className="button secondary" onClick={() => void copyKey()}>
          Copy key
        </button>
      </div>
      {copyMessage && (
        <p className="muted" role="status">
          {copyMessage}
        </p>
      )}
      <pre className="mt-3">
        <code>{`curl '${ingestionUrl}' \\\n  -H 'Content-Type: application/json' \\\n  -H 'x-api-key: YOUR_APPLICATION_API_KEY' \\\n  -d '{"level":"INFO","message":"Service started"}'`}</code>
      </pre>
      <div className="dialog-actions">
        <button className="button primary" onClick={close}>
          Done
        </button>
      </div>
    </Dialog>
  );
}
