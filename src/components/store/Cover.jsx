import CachedImage from '../CachedImage';

const COLORS = [['#14213D', '#FFC107'], ['#0D47A1', '#EAF2FD'], ['#A3271F', '#FFE3DF'], ['#1B5E46', '#DDF3E8'], ['#4B2E83', '#EDE4FF'], ['#FFC107', '#14213D']];

// The photo of a book, or a plain cover with its title until it has one.
export default function Cover({ book, className = '', small = false, large = false }) {
  const { p, title, author, part } = book;
  if (p.mainImage) return <span className={`block aspect-square rounded-[18px] border border-bord bg-white overflow-hidden ${className}`}><CachedImage src={p.mainImage} alt="" className="w-full h-full object-contain" /></span>;
  const [bg, ink] = COLORS[[...p.id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span aria-hidden="true" className={`relative block aspect-square rounded-[18px] bg-blue-light ${className}`}>
      <span className="absolute left-[22%] right-[22%] inset-y-[8%] rounded-r-lg rounded-l-[3px] shadow-md flex flex-col overflow-hidden" style={{ background: bg, color: ink, padding: small ? 5 : '9% 7% 7% 11%' }}>
        {!small && <><i className="absolute inset-y-0 left-[5%] w-0.5 opacity-30" style={{ background: ink }} />
          <b className={`${large ? 'text-[30px]' : 'text-[13px] lg:text-[15px]'} font-black leading-tight line-clamp-4 break-words`} dir="auto">{title}</b>
          <span className={`mt-auto ${large ? 'text-[19px]' : 'text-[11px]'} font-bold leading-tight line-clamp-2 opacity-90`} dir="auto">{author}</span></>}
        {small && part > 0 && <b className="m-auto text-[17px] font-black">{part}</b>}
      </span>
    </span>
  );
}
