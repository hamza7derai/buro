import { formatPrice } from '../lib/pricing';

// What every thermal ticket shares: the logo, the total in black, the contact.
export const TicketLogo = () => <div className="ticket-logo">younasser<i /></div>;
export const TicketRow = ({ a, b }) => <div className="ticket-row"><span>{a}</span><span>{b}</span></div>;
export const TicketTotal = ({ a, value }) => <div className="ticket-total"><span style={a.length > 8 ? { fontSize: 14 } : undefined}>{a}</span><span>{formatPrice(value)}</span></div>;
export const TicketFoot = ({ thanks = false }) => (
  <div className="ticket-foot">
    {thanks && <b>Merci et à bientôt</b>}
    <div>younasser.ma, 07 06 44 75 25</div>
    {thanks && <div>Quartier Industriel Syba, Marrakech</div>}
  </div>
);
