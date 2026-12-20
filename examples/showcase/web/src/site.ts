import config from '../../site.config.json';

/** Site-wide settings for components, from site.config.json. */
export const site = {
  name: config.name,
  description: config.description,
  locale: config.locale ?? 'en_GB',
  features: config.features,
  legal: config.legal,
  searchEnabled: config.features?.search?.enabled ?? false,
  contactEnabled: config.features?.contactForm?.enabled ?? false,
  cookieConsent: config.features?.cookieConsent?.enabled ?? false,
  analytics: (config.features?.analytics?.provider ?? 'none') as 'cloudflare' | 'umami' | 'none',
  nav: [
    { href: '/', label: 'Home' },
    { href: '/blog/', label: 'Blog' },
    { href: '/about/', label: 'About' },
    { href: '/components/', label: 'Components' },
    { href: '/account/', label: 'Account' },
    { href: '/contact/', label: 'Contact' },
  ],
};

export const apiUrl = import.meta.env.PUBLIC_API_URL;
