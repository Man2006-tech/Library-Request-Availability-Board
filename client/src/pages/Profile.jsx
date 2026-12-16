import { useState } from 'react';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import ProfileCard from '../components/ProfileCard.jsx';
import ProfileForm from '../components/ProfileForm.jsx';
import { formatDate, capitalise } from '../utils/format.js';

export default function Profile() {
  const query = useFetch(() => api.get('/profile/me'), []);
  const { refresh } = useAuth();
  const [saved, setSaved] = useState(null);
  const [editing, setEditing] = useState(false);

  const onSaved = (profile) => { setSaved(profile); setEditing(false); refresh(); };

  return (
    <>
      <PageHeader title="My profile" subtitle="Only you can see your private details." />
      <DataState query={query}>{(loaded) => {
        const me = saved || loaded;
        if (editing) return <ProfileForm me={me} onSaved={onSaved} onCancel={() => setEditing(false)} />;
        return (
          <div className="stack">
            <ProfileCard me={me} onSaved={(p) => { setSaved(p); refresh(); }} onEdit={() => setEditing(true)} />
            <Section title="Personal Information" items={[
              ['Full name', me.name], ['Date of birth', me.profile.dateOfBirth && formatDate(me.profile.dateOfBirth)],
              ['Gender', me.profile.gender && capitalise(me.profile.gender.replaceAll('-', ' '))], ['Member since', formatDate(me.memberSince)]]} />
            <Section title="Academic Information" items={[
              ['Student ID', me.studentId], ['University', me.academic.university], ['School / Faculty', me.academic.school],
              ['Department', me.academic.department], ['Degree / Program', me.academic.program], ['Semester', me.academic.semester],
              ['Academic year', me.academic.academicYear], ['Section', me.academic.section], ['Registration number', me.academic.registrationNumber],
              ['Graduation year', me.academic.graduationYear], ['Courses', me.academic.courses.join(', ')]]} />
            <Section title="Contact Information" items={[
              ['Email', me.email], ['Phone', me.profile.phone], ['City', me.profile.city], ['Area', me.profile.area], ['Address', me.profile.address]]} />
            <Section title="About Me" items={[
              ['Biography', me.profile.bio], ['Academic interests', me.profile.interests.join(', ')], ['Skills', me.profile.skills.join(', ')]]} />
          </div>
        );
      }}</DataState>
    </>
  );
}

function Section({ title, items }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <dl className="details">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="muted">Not provided</span>}</dd></div>)}</dl>
    </section>
  );
}
