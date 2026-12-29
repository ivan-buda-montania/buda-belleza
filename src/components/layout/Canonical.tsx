import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SITE_URL } from '../../lib/links';

/** Tells search engines the one address of each page; index.html only knows the home page's. */
export function Canonical() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE_URL + pathname);
  }, [pathname]);
  return null;
}
