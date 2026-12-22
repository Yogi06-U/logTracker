import { useEffect, useState } from 'react';
import { errorMessage } from '../services/api';

export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  revision = 0,
) {
  const [state, setState] = useState<{
    load: typeof load;
    revision: number;
    data?: T;
    error?: string;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ load, revision, data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setState({ load, revision, error: errorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [load, revision]);
  const current =
    state?.load === load && state.revision === revision ? state : undefined;
  return { data: current?.data, error: current?.error, loading: !current };
}
