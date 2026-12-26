import { useLayoutEffect } from 'react';
import { useOutletContext } from 'react-router-dom';

// Title of the page in the blue bar of a phone. `bar`: the page has its own button
// at the bottom, in place of the tabs. `search: false`: it has its own search.
export function usePage(title, { bar = false, search = true } = {}) {
  const { setPage } = useOutletContext();
  useLayoutEffect(() => { setPage({ title, bar, search }); return () => setPage(null); }, [setPage, title, bar, search]);
}
