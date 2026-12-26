const n2 = v => (Math.round((Number(v) || 0) * 100) / 100).toFixed(2).replace('.', ',');

// The articles of a thermal ticket, one row each: quantity, name, total. The
// unit price follows the name when there are several.
// Names are never cut: a long one takes a second line.
export default function TicketLines({ lines, head = true }) {
  return (
    <table className="ticket-lines">
      <colgroup><col style={{ width: 21 }} /><col /><col style={{ width: 45 }} /></colgroup>
      {head && <thead><tr><th>QTE</th><th>ARTICLE</th><th>TOTAL</th></tr></thead>}
      <tbody>
        {lines.map((l, i) => (
          <tr key={i}>
            <td>{l.qty}</td>
            <td dir={l.label ? undefined : 'auto'}>{l.label && <b>{l.label} </b>}<bdi>{l.name}</bdi>{Math.abs(l.qty) > 1 && !l.unknown && <>{" "}<bdi className="unit">à {n2(l.price)}</bdi></>}</td>
            <td>{l.unknown ? '?' : n2(l.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
