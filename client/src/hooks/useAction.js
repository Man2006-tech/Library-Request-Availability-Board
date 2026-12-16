import { useState } from 'react';
import { useToast } from '../context/ToastContext.jsx';

/** Runs a button action once at a time and reports success or failure. */
export function useAction(after) {
  const [busy, setBusy] = useState(null);
  const toast = useToast();

  const run = async (key, task, success) => {
    setBusy(key);
    try {
      const result = await task();
      toast(typeof success === 'function' ? success(result) : success);
      await after?.();
      return true;
    } catch (err) {
      toast(err.message, 'error');
      if (err.status === 404 || err.status === 409) await after?.();
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}
