export const SITE_ORIGIN = 'https://barberium.app';
export const OG_IMAGE = `${SITE_ORIGIN}/full_logo_barberium.png`;
export const TWITTER_SITE = '@barberium';

const organizationLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Barberium',
  url: SITE_ORIGIN,
  logo: OG_IMAGE,
  email: 'support@barberium.app',
};

const softwareApplicationLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Barberium',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  url: SITE_ORIGIN,
  description:
    'Barbershop booking software with online scheduling, barber calendars, email reminders, and Stripe no-show protection.',
  offers: {
    '@type': 'Offer',
    price: '100',
    priceCurrency: 'USD',
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price: '100',
      priceCurrency: 'USD',
      unitText: 'MONTH',
    },
  },
};

function breadcrumbs(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${SITE_ORIGIN}${item.path}`,
    })),
  };
}

function webPageLd(name, path, description) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    url: `${SITE_ORIGIN}${path}`,
    description,
    isPartOf: { '@type': 'WebSite', name: 'Barberium', url: SITE_ORIGIN },
  };
}

/** @param {{ question: string; answer: string }[]} pairs */
function faqPageLd(pairs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: pairs.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    })),
  };
}

const homeFaqLd = faqPageLd([
  {
    question: 'Do I pay per barber?',
    answer:
      'No. One location is $100/month with unlimited barbers. You don\'t pay more every time you hire someone new.',
  },
  {
    question: 'Is there a free trial?',
    answer:
      'Yes. 14 days, full feature access, no credit card required.',
  },
  {
    question: 'Can clients book online?',
    answer:
      'Yes. Every account gets a branded booking page. You can also embed a booking widget on your existing website.',
  },
  {
    question: 'How does no-show protection work?',
    answer:
      'You connect your Stripe account and turn on card hold at booking. If a client shows up, the hold releases normally. If they no-show, you can capture according to the rules you set. It\'s optional — use it when your shop is ready.',
  },
  {
    question: 'Can I cancel anytime?',
    answer:
      'Yes. Cancel from the Billing section in one click. You keep access until the end of your billing period. Export your data to CSV before you go.',
  },
  {
    question: 'Do you send SMS reminders?',
    answer:
      'Barberium sends email reminders — included in your plan. We don\'t charge SMS add-on fees because SMS is not part of the product today.',
  },
  {
    question: 'Can I run multiple locations?',
    answer:
      'Yes. The base plan includes one location. Each additional location is $50/month with its own booking page, schedule, and staff.',
  },
  {
    question: 'Who is behind Barberium?',
    answer:
      'Barberium is built and operated by Vladyslav Trusiuk. Questions go to support@barberium.app — not a ticket black hole.',
  },
]);

const pricingFaqLd = faqPageLd([
  {
    question: 'Do I need a credit card to start?',
    answer:
      'No. Sign up with your email and start the 14-day trial immediately. We don\'t ask for payment info until you decide to subscribe.',
  },
  {
    question: 'What happens after the trial?',
    answer:
      'After 14 days you subscribe for $100/month or your account pauses. Nothing is charged without your consent.',
  },
  {
    question: 'Are there hidden fees?',
    answer:
      'No per-seat fees, no SMS upsell, no paid add-ons for core features like scheduling or online booking. The only add-on is extra locations at $50/month each.',
  },
  {
    question: 'Can I add locations later?',
    answer:
      'Yes. Purchase additional locations from your account when you\'re ready. Each bills monthly alongside your main subscription.',
  },
  {
    question: 'How do I cancel?',
    answer:
      'Open Billing in your dashboard and cancel in one click. You keep access until the current billing period ends.',
  },
  {
    question: 'What payment methods do you accept?',
    answer: 'Payments are processed by Paddle.com. Major credit and debit cards are accepted.',
  },
  {
    question: 'Is there a refund policy?',
    answer:
      'Use the 14-day free trial to evaluate Barberium before you pay. After subscription, payments are generally non-refundable — but you can cancel anytime. See our Refund Policy at https://barberium.app/refund for details.',
  },
]);

/** @type {Record<string, import('./inject-static-seo.mjs').SeoEntry>} */
export const STATIC_SEO_PAGES = {
  'home/index.html': {
    path: '/',
    title: 'Barbershop Booking Software | Barberium',
    description:
      'Barbershop booking software for real shops. Online scheduling, barber calendars, email reminders, Stripe no-show protection. $100/mo, unlimited barbers. 14-day free trial.',
    ogTitle: 'Barberium — Barbershop booking software',
    ogDescription: 'One flat price. Unlimited barbers. Go live in about 10 minutes.',
    jsonLd: [organizationLd, softwareApplicationLd, homeFaqLd],
  },
  'pricing/index.html': {
    path: '/pricing',
    title: 'Barbershop Software Pricing — $100/mo | Barberium',
    description:
      'Barbershop software pricing made simple: $100/month flat, unlimited barbers, every feature included. 14-day free trial, no credit card. Extra locations +$50/mo.',
    ogTitle: 'Barbershop software pricing — $100/month flat',
    ogDescription: 'Unlimited barbers. Every feature included. 14-day free trial.',
    jsonLd: [
      organizationLd,
      webPageLd('Pricing', '/pricing', 'Barbershop software pricing at $100/month flat.'),
      pricingFaqLd,
    ],
  },
  'features/index.html': {
    path: '/features',
    title: 'Barbershop Management Software | Barberium',
    description:
      'Barbershop management software with online booking, scheduling, client database, email reminders, Stripe no-show protection, and reports. All included at $100/month.',
    ogTitle: 'Barbershop management software',
    ogDescription: 'Online booking, scheduling, clients, reminders, and reports in one plan.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
      ]),
    ],
  },
  'features/online-booking/index.html': {
    path: '/features/online-booking',
    title: 'Online Booking for Barbershops | Barberium',
    description:
      'Let clients book barbershop appointments online 24/7. Branded booking page with your logo and colors. No developer needed. Included at $100/month.',
    ogTitle: 'Online booking for barbershops',
    ogDescription: 'Branded booking page your clients can use 24/7.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Online Booking', path: '/features/online-booking' },
      ]),
    ],
  },
  'features/scheduling/index.html': {
    path: '/features/scheduling',
    title: 'Barbershop Scheduling Software | Barberium',
    description:
      'Barbershop scheduling software with one calendar for your whole team. Day, week, and month views. Unlimited barbers at $100/month flat.',
    ogTitle: 'Barbershop scheduling software',
    ogDescription: 'One calendar for your whole team. Unlimited barbers.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Scheduling', path: '/features/scheduling' },
      ]),
    ],
  },
  'features/clients/index.html': {
    path: '/features/clients',
    title: 'Barbershop Client Management | Barberium',
    description:
      'Barbershop client management with contact list, visit history, and CSV export. One database for your whole shop. Included in Barberium.',
    ogTitle: 'Barbershop client management',
    ogDescription: 'Contact list, visit history, and export in one place.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Client Management', path: '/features/clients' },
      ]),
    ],
  },
  'features/reminders/index.html': {
    path: '/features/reminders',
    title: 'Barbershop Appointment Reminders | Barberium',
    description:
      'Barbershop appointment reminders by email — included in your plan. Customize subject and message for each notification. No SMS markup.',
    ogTitle: 'Barbershop appointment reminders',
    ogDescription: 'Email reminders included — no SMS markup.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Reminders', path: '/features/reminders' },
      ]),
    ],
  },
  'features/no-show-protection/index.html': {
    path: '/features/no-show-protection',
    title: 'Barbershop No-Show Protection | Barberium',
    description:
      'Barbershop no-show protection with Stripe card hold at booking. Optional capture when clients no-show. Your Stripe account, your rules.',
    ogTitle: 'Barbershop no-show protection',
    ogDescription: 'Stripe card hold at booking. Optional capture on no-show.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'No-Show Protection', path: '/features/no-show-protection' },
      ]),
    ],
  },
  'features/staff-app/index.html': {
    path: '/features/staff-app',
    title: 'Barber Staff Scheduling App — QR Login | Barberium',
    description:
      'Barber staff scheduling without a separate app store download. Barbers scan a QR code to open their day schedule in the browser. Included in Barberium.',
    ogTitle: 'Barber staff scheduling app',
    ogDescription: 'QR login — barbers open their schedule in the browser.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Staff App', path: '/features/staff-app' },
      ]),
    ],
  },
  'features/reports/index.html': {
    path: '/features/reports',
    title: 'Barbershop Analytics & Reports | Barberium',
    description:
      'Barbershop analytics: revenue, bookings, and trends by barber and date. See shop performance without spreadsheets. Included at $100/month.',
    ogTitle: 'Barbershop analytics and reports',
    ogDescription: 'Revenue, bookings, and trends without spreadsheets.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Reports', path: '/features/reports' },
      ]),
    ],
  },
  'features/booking-widget/index.html': {
    path: '/features/booking-widget',
    title: 'Barbershop Booking Widget for Your Website | Barberium',
    description:
      'Embed a barbershop booking widget on your website. Clients book without leaving your site. Copy-paste setup. Included in Barberium.',
    ogTitle: 'Barbershop booking widget',
    ogDescription: 'Embed booking on your website with copy-paste setup.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Booking Widget', path: '/features/booking-widget' },
      ]),
    ],
  },
  'features/multi-location/index.html': {
    path: '/features/multi-location',
    title: 'Multi-Location Barbershop Software | Barberium',
    description:
      'Multi-location barbershop software: one account, separate booking pages and schedules per shop. $100/mo base + $50/mo per extra location.',
    ogTitle: 'Multi-location barbershop software',
    ogDescription: 'One account. Separate booking pages per shop.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Multi-Location', path: '/features/multi-location' },
      ]),
    ],
  },
  'instruction/index.html': {
    path: '/instruction',
    title: 'Barbershop Software Setup Guide | Barberium',
    description:
      'Set up Barberium barbershop booking software in about 10 minutes. Step-by-step guide: services, barbers, branding, reminders, and go live.',
    ogTitle: 'Barbershop software setup guide',
    ogDescription: 'Go live in about 10 minutes with step-by-step setup.',
    jsonLd: [organizationLd, webPageLd('Setup Guide', '/instruction', 'Step-by-step Barberium setup guide.')],
  },
  'alternatives/booksy/index.html': {
    path: '/alternatives/booksy',
    title: 'Booksy Alternative for Barbershops | Barberium',
    description:
      'Looking for a Booksy alternative? Barberium: $100/month flat, unlimited barbers, no per-seat fees. 14-day free trial, no credit card.',
    ogTitle: 'Booksy alternative for barbershops',
    ogDescription: '$100/month flat. Unlimited barbers. No per-seat fees.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Booksy Alternative', path: '/alternatives/booksy' },
      ]),
    ],
  },
  'alternatives/squire/index.html': {
    path: '/alternatives/squire',
    title: 'Squire Alternative — Barbershop Software | Barberium',
    description:
      'Squire alternative for barbershops that want simple flat pricing. $100/month, unlimited barbers, online booking and scheduling. 14-day free trial.',
    ogTitle: 'Squire alternative for barbershops',
    ogDescription: 'Simple flat pricing for barbershop booking and scheduling.',
    jsonLd: [
      organizationLd,
      breadcrumbs([
        { name: 'Home', path: '/' },
        { name: 'Squire Alternative', path: '/alternatives/squire' },
      ]),
    ],
  },
  'terms/index.html': {
    path: '/terms',
    title: 'Terms of Service | Barberium',
    description:
      'Barberium Terms of Service — subscription terms, billing via Paddle, and acceptable use.',
    ogTitle: 'Terms of Service | Barberium',
    ogDescription: 'Subscription terms, billing via Paddle, and acceptable use.',
    jsonLd: [organizationLd, webPageLd('Terms of Service', '/terms', 'Barberium Terms of Service.')],
  },
  'privacy/index.html': {
    path: '/privacy',
    title: 'Privacy Policy | Barberium',
    description:
      'Barberium Privacy Policy — how we collect and handle data for barbershop accounts.',
    ogTitle: 'Privacy Policy | Barberium',
    ogDescription: 'How Barberium collects and handles your data.',
    jsonLd: [organizationLd, webPageLd('Privacy Policy', '/privacy', 'Barberium Privacy Policy.')],
  },
  'refund/index.html': {
    path: '/refund',
    title: 'Refund Policy | Barberium',
    description:
      'Barberium Refund Policy — 14-day free trial, cancellation, and refund requests via Paddle.',
    ogTitle: 'Refund Policy | Barberium',
    ogDescription: 'Trial, cancellation, and refund requests via Paddle.',
    jsonLd: [organizationLd, webPageLd('Refund Policy', '/refund', 'Barberium Refund Policy.')],
  },
  '404/index.html': {
    path: '/404',
    title: 'Page Not Found | Barberium',
    description:
      'This page could not be found. Return to Barberium — barbershop booking software with flat $100/month pricing.',
    ogTitle: 'Page Not Found | Barberium',
    ogDescription: 'The page you requested does not exist. Browse home, features, or pricing.',
    robots: 'noindex,follow',
    canonical: false,
    sitemap: false,
    jsonLd: [organizationLd],
  },
};

export const SITEMAP_PATHS = Object.values(STATIC_SEO_PAGES)
  .filter((page) => page.sitemap !== false)
  .map((page) => page.path);
