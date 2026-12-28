import { formatPrice } from '../lib/pricing';

// What the thermal tickets share: the brand, the amount that matters, the shop.
export const TicketLogo = () => <div className="ticket-logo"><div>younasser<i />ma</div><span>Librairie Younasser SARL AU</span></div>;
export const TicketRow = ({ a, b }) => <div className="ticket-row"><span>{a}</span><span>{b}</span></div>;
export const TicketTotal = ({ a, value }) => <div className="ticket-total"><span>{a}</span><span>{formatPrice(value)}</span></div>;
export const TicketFoot = ({ thanks = false }) => (
  <div className="ticket-foot">
    {thanks && <b>Merci et à bientôt</b>}
    {thanks && <div>N°40, Quartier Industriel Syba, Marrakech</div>}
    <div>{!thanks && 'younasser.ma, '}07 06 44 75 25</div>
  </div>
);
