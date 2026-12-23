/** Label + input/select/textarea + hint + error, wired up for screen readers. */
export default function FormInput({ id, label, error, hint, as: Tag = 'input', required, endAdornment, children, ...props }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const control = (
    <Tag id={id} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props}>
      {children}
    </Tag>
  );
  return (
    <div className="field">
      <label htmlFor={id}>{label} {required && <span className="req" aria-hidden="true">*</span>}</label>
      {endAdornment ? <div className="input-wrap">{control}{endAdornment}</div> : control}
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
      {error && <span id={`${id}-error`} className="error">{error}</span>}
    </div>
  );
}
