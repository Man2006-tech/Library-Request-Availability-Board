import Icon from './Icon.jsx';

export default function SearchBar({ id, label, hideLabel, value, onChange, placeholder }) {
  return (
    <div className="field search-field">
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : undefined}>{label}</label>
      <span className="search-box">
        <Icon name="search" size={18} />
        <input id={id} type="search" maxLength={60} autoComplete="off" value={value} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)} />
      </span>
    </div>
  );
}
