import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { useAction } from '../hooks/useAction.js';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from './Avatar.jsx';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Picture (with preview), headline details and completion. */
export default function ProfileCard({ me, onSaved, onEdit }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const { busy, run } = useAction();
  const toast = useToast();
  const { academic, completion } = me;

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const choose = (e) => {
    const picked = e.target.files[0];
    e.target.value = '';
    if (!picked) return;
    if (!TYPES.includes(picked.type)) return toast('Choose a JPG, PNG or WEBP image.', 'error');
    if (picked.size > 2 * 1024 * 1024) return toast('The picture must be 2 MB or smaller.', 'error');
    setFile(picked);
  };
  const save = () => {
    const form = new FormData();
    form.append('photo', file);
    run('photo', async () => { onSaved(await api.post('/profile/me/photo', form)); setFile(null); }, 'Profile picture updated.');
  };
  const remove = () => run('photo', async () => onSaved(await api.delete('/profile/me/photo')), 'Profile picture removed.');

  return (
    <section className="panel profile-card">
      <div className="profile-banner" />
      <div className="profile-head">
        <Avatar user={me} size={112} src={preview} />
        <div className="profile-id">
          <h2>{me.name}</h2>
          <p>{[academic.program, academic.semester && `Semester ${academic.semester}`].filter(Boolean).join(' · ') || 'Add your programme details'}</p>
          <p className="muted small">{[academic.university, academic.school, academic.department].filter(Boolean).join(' · ')}</p>
          <p className="muted small">{me.email}</p>
        </div>
        {onEdit && <button type="button" className="btn btn-primary" onClick={onEdit}>Edit Profile</button>}
      </div>

      <div className="form-actions">
        {preview ? (
          <>
            <span className="hint">Preview — not saved yet.</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy}>{busy ? 'Uploading…' : 'Save picture'}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFile(null)}>Cancel</button>
          </>
        ) : (
          <>
            <label className="btn btn-secondary btn-sm file-btn">
              {me.photoVersion ? 'Change picture' : 'Upload picture'}
              <input type="file" accept={TYPES.join(',')} onChange={choose} className="visually-hidden" />
            </label>
            {me.photoVersion && <button type="button" className="btn btn-ghost btn-sm" onClick={remove} disabled={busy}>Remove picture</button>}
          </>
        )}
      </div>

      <div className="completion">
        <p><strong>Profile {completion.percent}% complete</strong></p>
        <progress max="100" value={completion.percent}>{completion.percent}%</progress>
        {completion.missing.length > 0 && <p className="muted small">Still to add: {completion.missing.join(', ')}.</p>}
      </div>
    </section>
  );
}
