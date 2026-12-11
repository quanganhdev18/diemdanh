export default function DataTable({ columns, rows = [], rowKey }) {
  return <div className="table-scroll"><table><thead><tr>{columns.map(([title]) =>
    <th key={title}>{title}</th>)}</tr></thead><tbody>{rows.map((row,i) =>
    <tr key={rowKey ? rowKey(row) : row._id ?? i}>{columns.map(([title, field]) =>
      <td key={title}>{(typeof field === 'function' ? field(row) : row[field]) ?? '—'}</td>)}</tr>)}</tbody></table>
    {!rows.length && <div className="empty">Chưa có dữ liệu</div>}</div>
}
