export default function StatCard({ label, value, tone = '' }) {
  return (
    <div className={`stat ${tone && `stat-${tone}`}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
