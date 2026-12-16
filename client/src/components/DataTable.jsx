/** rows: [key, ...cells]. On phones each row becomes a card (see base.css). */
export default function DataTable({ caption, head, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <caption className="visually-hidden">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>{cells.map((cell, i) => <td key={head[i]} data-label={head[i]}><div className="cell">{cell}</div></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
