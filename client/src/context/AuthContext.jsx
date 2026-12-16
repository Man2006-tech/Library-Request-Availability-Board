import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { useToast } from './ToastContext.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export const homeFor = (user) => (user?.role === 'librarian' ? '/librarian' : '/dashboard');

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const toast = useToast();

  const refresh = useCallback(async () => {
    try {
      setUser((await api.get('/auth/me')).user);
    } catch {
      setUser(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const ended = () => { setUser(null); toast('Your session has ended. Please sign in again.', 'error'); };
    window.addEventListener('session-ended', ended);
    return () => window.removeEventListener('session-ended', ended);
  }, [toast]);

  const login = async (form) => {
    const { user: signedIn } = await api.post('/auth/login', form);
    setUser(signedIn);
    return signedIn;
  };
  const register = async (form) => {
    const { user: created } = await api.post('/auth/register', form);
    setUser(created);
    return created;
  };
  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* the reload below still clears the screen */ }
    window.location.assign('/');
  };

  return <AuthContext.Provider value={{ user, checking, login, register, logout, refresh }}>{children}</AuthContext.Provider>;
}
