import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads data and tracks loading / error. Old responses are ignored. */
export function useFetch(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loader();
      if (seq === latest.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (seq === latest.current) setState({ data: null, error, loading: false });
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
