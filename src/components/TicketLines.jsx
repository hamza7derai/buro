const n2 = v => (Math.round((Number(v) || 0) * 100) / 100).toFixed(2).replace('.', ',');

// The articles of a thermal ticket, one row each: quantity, name, total. The
// unit price follows the name when there are several.
// Names are never cut: a long one takes a second line. `unit`: the price of one
// has its own column.
export default function TicketLines({ lines, head = true, unit = false }) {
  return (
    <table className={`ticket-lines ${unit ? 'with-unit' : ''}`}>
      <colgroup><col style={{ width: 21 }} /><col />{unit && <col style={{ width: 47 }} />}<col style={{ width: unit ? 52 : 45 }} /></colgroup>
      {head && <thead><tr><th>QTE</th><th>ARTICLE</th>{unit && <th>PRIX</th>}<th>TOTAL</th></tr></thead>}
      <tbody>
        {lines.map((l, i) => (
          <tr key={i}>
            <td>{l.qty}</td>
            <td dir={l.label ? undefined : 'auto'}>{l.label && <b>{l.label} </b>}<bdi>{l.name}</bdi>{!unit && Math.abs(l.qty) > 1 && !l.unknown && <>{" "}<bdi className="unit">à {n2(l.price)}</bdi></>}</td>
            {unit && <td>{l.unknown ? '?' : n2(l.price)}</td>}
            <td>{l.unknown ? '?' : n2(l.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
