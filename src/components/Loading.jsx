// The yellow dot of the logo, three times, while something loads.
export default function Loading({ className = '' }) {
  return <span role="status" className={`dots ${className}`}><i /><i /><i /><span className="sr-only">Chargement...</span></span>;
}
