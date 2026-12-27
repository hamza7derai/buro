import { useEffect, useLayoutEffect } from 'react';
import { useOutletContext } from 'react-router-dom';

// Title of the page in the blue bar of a phone. `bar`: the page has its own button
// at the bottom, in place of the tabs. `search: false`: it has its own search.
// `tab`: name in the tab of the browser, when it is not the title.
export function usePage(title, { bar = false, search = true, tab = title } = {}) {
  const { setPage } = useOutletContext();
  useEffect(() => { if (tab) document.title = `${tab} | younasser`; return () => { document.title = "younasser, tout pour l'école et le bureau"; }; }, [tab]);
  useLayoutEffect(() => { setPage({ title, bar, search }); return () => setPage(null); }, [setPage, title, bar, search]);
}
