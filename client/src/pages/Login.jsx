import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import FormInput from '../components/FormInput.jsx';
import Icon from '../components/Icon.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const { state } = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  if (user) return <Navigate to={state?.from || homeFor(user)} replace />;

  const set = (e) => setForm({ ...form, [e.target.id]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({}); setMessage('');
    try {
      await login(form);
    } catch (err) {
      setErrors(err.fields || {}); setMessage(err.message); setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="panel" onSubmit={submit} noValidate>
        <h1>Sign in</h1>
        {message && <p className="empty-inline state-error" role="alert">{message}</p>}
        <FormInput id="email" label="Email" type="email" autoComplete="username" required value={form.email} onChange={set} error={errors.email} />
        <FormInput
          id="password"
          label="Password"
          type={show ? 'text' : 'password'}
          autoComplete="current-password"
          required
          value={form.password}
          onChange={set}
          error={errors.password}
          endAdornment={
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Hide password' : 'Show password'}
              aria-pressed={show}
            >
              <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
            </button>
          }
        />
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="small">New student? <Link to="/register">Create an account</Link></p>
        {import.meta.env.DEV && <p className="hint">Demo accounts after seeding: demo.student@example.edu or staff@example.edu, with your SEED_PASSWORD.</p>}
      </form>
    </div>
  );
}
