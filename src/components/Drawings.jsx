// Small flat illustrations of the back office, in the brand colors.
export function NotFoundDrawing() {
  return (
    <svg aria-hidden="true" width="140" height="110" viewBox="0 0 140 110">
      <rect x="16" y="20" width="58" height="76" rx="7" fill="#8DB4EC" />
      <rect x="16" y="20" width="12" height="76" rx="6" fill="#0D47A1" />
      <circle cx="88" cy="58" r="25" fill="#fff" stroke="#0D47A1" strokeWidth="8" />
      <path d="M106 77l19 19" stroke="#0D47A1" strokeWidth="10" strokeLinecap="round" />
      <circle cx="88" cy="58" r="6" fill="#FFC107" />
    </svg>
  );
}

export function BooksDrawing() {
  return (
    <svg aria-hidden="true" width="150" height="110" viewBox="0 16 150 90">
      <rect x="22" y="78" width="104" height="24" rx="5" fill="#0D47A1" />
      <rect x="34" y="86" width="60" height="5" rx="2.5" fill="#fff" />
      <rect x="32" y="52" width="92" height="24" rx="5" fill="#FFC107" />
      <rect x="44" y="60" width="44" height="5" rx="2.5" fill="#14213D" />
      <rect x="26" y="26" width="88" height="24" rx="5" fill="#8DB4EC" />
      <rect x="38" y="34" width="50" height="5" rx="2.5" fill="#fff" />
    </svg>
  );
}

export function DoneDrawing() {
  return (
    <svg className="done-pop" aria-hidden="true" width="132" height="132" viewBox="0 0 132 132">
      <circle cx="66" cy="66" r="58" fill="#0D47A1" />
      <path className="done-tick" d="M42 68l17 17 32-36" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="112" cy="106" r="12" fill="#FFC107" />
    </svg>
  );
}
