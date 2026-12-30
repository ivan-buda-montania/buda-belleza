import { SITE_URL } from '../lib/links.ts';
import { branch, PHONE, SHOP_NAME, STORE_NAME } from './business.ts';

/** What Google reads to tie the online store to the shop. vite.config.ts writes it into the HTML. */
export const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: STORE_NAME,
      url: `${SITE_URL}/`,
      inLanguage: 'es-MX',
      publisher: { '@id': `${SITE_URL}/#store` },
    },
    {
      '@type': 'Store',
      '@id': `${SITE_URL}/#store`,
      name: SHOP_NAME,
      alternateName: STORE_NAME,
      url: `${SITE_URL}/`,
      telephone: PHONE.label,
      address: {
        '@type': 'PostalAddress',
        streetAddress: `${branch.street}, ${branch.neighborhood}`,
        addressLocality: branch.city,
        addressRegion: branch.state,
        postalCode: branch.postalCode,
        addressCountry: 'MX',
      },
      openingHoursSpecification: branch.hours.map(({ schema }) => ({
        '@type': 'OpeningHoursSpecification',
        ...schema,
      })),
    },
  ],
};
