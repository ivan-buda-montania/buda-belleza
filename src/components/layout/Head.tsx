import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getCatalog } from '../../data/source';
import { SITE_URL } from '../../lib/links';
import { describePage } from '../../lib/page-head';

/** Creates, updates or, without a value, removes one tag of the document's head. */
function setTag(selector: string, create: () => HTMLElement, attribute: string, value?: string) {
  const found = document.head.querySelector(selector);
  if (value === undefined) {
    found?.remove();
    return;
  }
  const tag = found ?? document.head.appendChild(create());
  if (tag.getAttribute(attribute) !== value) tag.setAttribute(attribute, value);
}

const createTag = (name: string, key: string, value: string) => () => {
  const tag = document.createElement(name);
  tag.setAttribute(key, value);
  return tag;
};

/**
 * Title, description and official address of the page on screen. The server already wrote the
 * first page's; this follows the shopper from there.
 */
export function Head() {
  const { pathname } = useLocation();
  useEffect(() => {
    const { status, title, description, path } = describePage(pathname, getCatalog());
    document.title = title;
    setTag(
      'meta[name="description"]',
      createTag('meta', 'name', 'description'),
      'content',
      description,
    );
    setTag(
      'link[rel="canonical"]',
      createTag('link', 'rel', 'canonical'),
      'href',
      path && SITE_URL + path,
    );
    setTag(
      'meta[name="robots"]',
      createTag('meta', 'name', 'robots'),
      'content',
      status === 404 || !path ? 'noindex' : undefined,
    );
  }, [pathname]);
  return null;
}
