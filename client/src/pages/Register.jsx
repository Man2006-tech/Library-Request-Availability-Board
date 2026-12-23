import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import FormInput from '../components/FormInput.jsx';
import Icon from '../components/Icon.jsx';

const FIELDS = [
  ['name', 'Full name', 'text', 'name'],
  ['studentId', 'Student ID', 'text', 'off', 'e.g. CS-12345'],
  ['email', 'University email', 'email', 'email', 'Use your @seecs.edu.pk email address'],
  ['password', 'Password', 'password', 'new-password', 'At least 6 characters'],
  ['confirmPassword', 'Confirm password', 'password', 'new-password']
];

export default function Register() {
  const { user, register } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', studentId: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState({ password: false, confirmPassword: false });
  if (user) return <Navigate to={homeFor(user)} replace />;

  const validate = () => {
    const next = {};
    const email = form.email.trim().toLowerCase();
    if (!email) next.email = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Please enter a valid email address.';
    else if (!email.endsWith('@seecs.edu.pk')) next.email = 'Only @seecs.edu.pk email addresses are allowed for registration.';
    if (!form.password) next.password = 'Password is required.';
    else if (form.password.length < 6) next.password = 'Password must be at least 6 characters.';
    if (form.confirmPassword !== form.password) next.confirmPassword = 'Passwords do not match.';
    return next;
  };

  const submit = async (e) => {
    e.preventDefault();
    const clientErrors = validate();
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors);
      toast('Please correct the highlighted fields.', 'error');
      return;
    }
    setBusy(true); setErrors({});
    try {
      await register({ ...form, email: form.email.trim().toLowerCase() });
      toast('Account created. Welcome!');
    } catch (err) {
      setErrors(err.fields || {}); toast(err.message, 'error'); setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="panel" onSubmit={submit} noValidate>
        <h1>Create student account</h1>
        {FIELDS.map(([id, label, type, autoComplete, hint]) => {
          const isPassword = type === 'password';
          const visible = isPassword && show[id];
          return (
            <FormInput key={id} id={id} label={label} type={isPassword ? (visible ? 'text' : 'password') : type} autoComplete={autoComplete} hint={hint} required
              value={form[id]} error={errors[id]} onChange={(e) => setForm({ ...form, [id]: e.target.value })}
              endAdornment={isPassword ? (
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShow((s) => ({ ...s, [id]: !s[id] }))}
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  aria-pressed={visible}
                >
                  <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
                </button>
              ) : null} />
          );
        })}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Register'}</button>
        <p className="small">Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
