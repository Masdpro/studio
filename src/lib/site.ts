// Public business details shown on the website (landing page, footer, contact and policy pages).
// Change them here and every page updates.
export const SITE = {
  name: 'Closebuy',
  /** The registered company that owns and operates Closebuy. */
  company: 'Clearwright Technologies Limited',
  /** Its Corporate Affairs Commission registration number. */
  rcNumber: 'RC 10053879',
  url: 'https://cbuyapp.com',
  tagline: 'Shop from trusted vendors close to you.',
  supportEmail: 'support@cbuyapp.com',
  phone: '+234 812 806 4945',
  phoneHref: 'tel:+2348128064945',
  whatsappHref: 'https://wa.me/2348128064945',
  address: ['29 Lawani Street, Onike', 'Lagos Mainland, Lagos', 'Nigeria'],
  policiesUpdated: '5 December 2026',
} as const;

/** Where the marketplace lives now that "/" is the public landing page. */
export const SHOP_PATH = '/shop';

/** "Start shopping" buttons: the shop when signed in, otherwise the sign-in page first (see middleware). */
export const START_PATH = '/start';
