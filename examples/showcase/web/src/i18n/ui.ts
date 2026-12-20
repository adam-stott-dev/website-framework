/**
 * Interface text, per language. With one locale this is just a tidy home for
 * strings. To add languages, list them in features.i18n in site.config.json,
 * add their strings here, and put translated pages under src/pages/<locale>/.
 */
export const ui = {
  en: {
    'nav.label': 'Main',
    'footer.cookies': 'Cookie settings',
    'footer.privacy': 'Privacy',
    'footer.cookiePolicy': 'Cookies',
    'blog.readMore': 'Read more',
    'blog.published': 'Published',
    'home.contact': 'Get in touch',
  },
  fr: {
    'nav.label': 'Principal',
    'footer.cookies': 'Paramètres des cookies',
    'footer.privacy': 'Confidentialité',
    'footer.cookiePolicy': 'Cookies',
    'blog.readMore': 'Lire la suite',
    'blog.published': 'Publié',
    'home.contact': 'Nous contacter',
  },
} as const;

export type Locale = keyof typeof ui;
export const defaultLocale: Locale = 'en';

export function t(key: keyof (typeof ui)[typeof defaultLocale], locale: string = defaultLocale): string {
  const strings = (ui as Record<string, Record<string, string>>)[locale] ?? ui[defaultLocale];
  return strings[key] ?? ui[defaultLocale][key];
}
