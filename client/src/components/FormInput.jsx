/** Label + input/select/textarea + hint + error, wired up for screen readers. */
export default function FormInput({ id, label, error, hint, as: Tag = 'input', required, children, ...props }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label} {required && <span className="req" aria-hidden="true">*</span>}</label>
      <Tag id={id} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props}>
        {children}
      </Tag>
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
      {error && <span id={`${id}-error`} className="error">{error}</span>}
    </div>
  );
}
