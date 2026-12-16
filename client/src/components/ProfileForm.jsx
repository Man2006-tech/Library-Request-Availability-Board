import { useState } from 'react';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import FormInput from './FormInput.jsx';

const toText = (list) => list.join(', ');
const toList = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

export default function ProfileForm({ me, onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({
    name: me.name, studentId: me.studentId, email: me.email, currentPassword: '',
    profile: { ...me.profile, interests: toText(me.profile.interests), skills: toText(me.profile.skills) },
    academic: { ...me.academic, courses: toText(me.academic.courses), semester: me.academic.semester ?? '', graduationYear: me.academic.graduationYear ?? '' }
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const field = (group, name) => ({
    id: name,
    error: errors[name],
    value: group ? form[group][name] : form[name],
    onChange: (e) => {
      const value = e.target.value;
      setForm((f) => (group ? { ...f, [group]: { ...f[group], [name]: value } } : { ...f, [name]: value }));
    }
  });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const saved = await api.put('/profile/me', {
        ...form,
        profile: { ...form.profile, interests: toList(form.profile.interests), skills: toList(form.profile.skills) },
        academic: { ...form.academic, courses: toList(form.academic.courses) }
      });
      toast('Profile saved.');
      onSaved(saved);
    } catch (err) {
      setErrors(err.fields || {});
      toast(err.message, 'error');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <fieldset className="panel"><legend>Personal Information</legend>
        <div className="form-grid">
          <FormInput label="Full name" required maxLength={50} {...field(null, 'name')} />
          <FormInput label="Date of birth (optional, private)" type="date" {...field('profile', 'dateOfBirth')} />
          <FormInput label="Gender (optional)" as="select" {...field('profile', 'gender')}>
            <option value="">Not specified</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="non-binary">Non-binary</option>
            <option value="prefer-not-to-say">Prefer not to say</option>
          </FormInput>
        </div>
      </fieldset>

      <fieldset className="panel"><legend>Academic Information</legend>
        <div className="form-grid">
          <FormInput label="Student ID" required hint="e.g. CS-12345" {...field(null, 'studentId')} />
          <FormInput label="University / Institution" {...field('academic', 'university')} />
          <FormInput label="School / Faculty" {...field('academic', 'school')} />
          <FormInput label="Department" {...field('academic', 'department')} />
          <FormInput label="Degree / Program" {...field('academic', 'program')} />
          <FormInput label="Current semester" type="number" min="1" max="12" {...field('academic', 'semester')} />
          <FormInput label="Academic year" hint="e.g. 2026-27" {...field('academic', 'academicYear')} />
          <FormInput label="Section / Class" {...field('academic', 'section')} />
          <FormInput label="Registration number (optional, private)" {...field('academic', 'registrationNumber')} />
          <FormInput label="Expected graduation year" type="number" min="2000" max="2100" {...field('academic', 'graduationYear')} />
          <FormInput label="Courses (comma separated)" {...field('academic', 'courses')} />
        </div>
      </fieldset>

      <fieldset className="panel"><legend>Contact Information</legend>
        <div className="form-grid">
          <FormInput label="Email" type="email" required {...field(null, 'email')} />
          {form.email.trim().toLowerCase() !== me.email && (
            <FormInput label="Current password" type="password" autoComplete="current-password" hint="Needed to change your email" {...field(null, 'currentPassword')} />
          )}
          <FormInput label="Phone (optional)" type="tel" {...field('profile', 'phone')} />
          <FormInput label="City" {...field('profile', 'city')} />
          <FormInput label="Area / Locality" {...field('profile', 'area')} />
          <FormInput label="Address (optional, only you can see it)" {...field('profile', 'address')} />
        </div>
      </fieldset>

      <fieldset className="panel"><legend>About Me</legend>
        <FormInput label="Short biography" as="textarea" rows={3} maxLength={300} {...field('profile', 'bio')} />
        <div className="form-grid">
          <FormInput label="Academic interests (comma separated)" {...field('profile', 'interests')} />
          <FormInput label="Skills (comma separated)" {...field('profile', 'skills')} />
        </div>
      </fieldset>

      <div className="form-actions sticky-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
