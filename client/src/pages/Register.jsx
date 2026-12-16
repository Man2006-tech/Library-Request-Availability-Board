import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import FormInput from '../components/FormInput.jsx';

const FIELDS = [
  ['name', 'Full name', 'text', 'name'],
  ['studentId', 'Student ID', 'text', 'off', 'e.g. CS-12345'],
  ['email', 'University email', 'email', 'email'],
  ['password', 'Password', 'password', 'new-password', 'At least 8 characters'],
  ['confirmPassword', 'Confirm password', 'password', 'new-password']
];

export default function Register() {
  const { user, register } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', studentId: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeFor(user)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({});
    try {
      await register(form);
      toast('Account created. Welcome!');
    } catch (err) {
      setErrors(err.fields || {}); toast(err.message, 'error'); setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="panel" onSubmit={submit} noValidate>
        <h1>Create student account</h1>
        {FIELDS.map(([id, label, type, autoComplete, hint]) => (
          <FormInput key={id} id={id} label={label} type={type} autoComplete={autoComplete} hint={hint} required
            value={form[id]} error={errors[id]} onChange={(e) => setForm({ ...form, [id]: e.target.value })} />
        ))}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Register'}</button>
        <p className="small">Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
