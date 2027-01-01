import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal/legal-page';
import { BUSINESS } from '@luvngift/shared';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.luvngift.com';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description:
    'Every cookie and browser storage item Luvngift (DOCH FX INC) uses, what it is for, how long it lasts, and how to change your choice.',
  alternates: { canonical: `${BASE_URL}/cookie-policy` },
  robots: { index: true, follow: true },
};

/**
 * An inventory, not a template: each row is something the code actually sets.
 * Adding a cookie, storage key or third-party script means adding a row here —
 * and, if it is not strictly necessary, gating it behind `isAnalyticsAllowed()`
 * (lib/analytics-consent).
 */
const ESSENTIAL: [string, string, string][] = [
  ['accessToken', 'Keeps you signed in. Only our servers can read it.', '15 minutes'],
  ['refreshToken', 'Renews your sign-in without asking for your password again. Only our servers can read it.', '7 days'],
  ['session', 'Tells the site you are signed in, so it shows the right pages', '7 days'],
  ['cookie_consent', 'Remembers your cookie choice', '1 year'],
  ['Stripe cookies (__stripe_mid, __stripe_sid)', 'Set by Stripe on checkout pages to prevent card fraud', 'Up to 1 year'],
];

const STORAGE: [string, string, string][] = [
  ['luvngift.guestChat (local storage)', 'Lets you continue a support chat without an account', 'Until you clear it'],
  ['luvngift.userChat (local storage)', 'Reopens your support chat when you come back while signed in. Holds only the chat and account reference numbers.', 'Until you clear it'],
  ['customGiftDraft (session storage)', 'Keeps a custom gift request you are writing if you sign in part-way through', 'Until you close the tab'],
];

/** Set only while analytics are allowed (see "Analytics" below). */
const ANALYTICS: [string, string, string][] = [
  ['_ga', 'Google Analytics: tells one visit from another, with a random number', '2 years'],
  ['_ga_<id>', 'Google Analytics: keeps track of the current visit', '2 years'],
  ['luvngift.firstTouch (local storage)', 'Where you first came to us from (for example a search, a social network or a link with a campaign name), and the page you arrived on', 'Until you clear it or turn analytics off'],
  ['luvngift.lastTouch (local storage)', 'The same, for your most recent arrival from another site', 'Until you clear it or turn analytics off'],
];

function CookieTable({ rows }: { rows: [string, string, string][] }) {
  return (
    <div className="mb-6 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-foreground">
            <th className="py-2 pr-4 font-semibold">Name</th>
            <th className="py-2 pr-4 font-semibold">Purpose</th>
            <th className="py-2 font-semibold">Lasts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, purpose, duration]) => (
            <tr key={name} className="border-b align-top">
              <td className="py-2 pr-4 font-mono text-xs">{name}</td>
              <td className="py-2 pr-4">{purpose}</td>
              <td className="py-2 whitespace-nowrap">{duration}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CookiePolicyPage() {
  return (
    <LegalPage title="Cookie Policy" updated="December 30, 2026">
      <p>
        This policy explains the cookies and similar technologies {BUSINESS.legalName} (trading as{' '}
        {BUSINESS.tradingName}) uses on www.luvngift.com, and how you can control them.
      </p>

      <h2>What cookies are</h2>
      <p>
        Cookies are small files a website stores in your browser. Similar technologies, such as your
        browser&apos;s local storage, work in much the same way. We describe all of them here.
      </p>

      <h2>Essential cookies</h2>
      <p>
        These are needed for the site to work: to sign you in, keep your account secure and take
        payments. They do not need your consent and cannot be switched off without breaking those
        features.
      </p>
      <CookieTable rows={ESSENTIAL} />

      <h3>Browser storage</h3>
      <CookieTable rows={STORAGE} />

      <h2>Analytics</h2>
      <p>
        We measure how visitors find us and use the site, so we can tell which pages, searches,
        social networks and campaigns are worth our effort. We use:
      </p>
      <ul>
        <li>
          <strong>Google Analytics</strong>, from Google, which counts visits and the pages
          viewed, where visitors came from, the device and approximate location, and steps such as
          viewing a gift, starting checkout and paying. When you are signed in, it receives our
          internal account number (never your name or email) so visits on different devices count
          as one person. We have turned off Google&apos;s advertising features and Google signals,
          and Google Analytics never receives your name, email, address or card details.
        </li>
        <li>
          <strong>Vercel Web Analytics</strong> and <strong>Vercel Speed Insights</strong>, from our
          host, which count page visits and measure how quickly pages load. They set no cookies.
        </li>
        <li>
          <strong>Where you came from</strong>: we keep, in your browser, the site or campaign that
          first brought you to us and the most recent one, and attach it to your account, orders
          and subscriptions so we can see which sources bring customers.
        </li>
      </ul>
      <CookieTable rows={ANALYTICS} />
      <p>
        <strong>When they run.</strong> In the UK, the European Union, Quebec, and anywhere we
        cannot tell where you are, none of this runs until you choose <strong>Accept all</strong>.
        In some other countries it runs from your first visit, the banner says so, and its{' '}
        <strong>turn analytics off</strong> link stops it. Either way you can change your choice at any
        time, and turning analytics off deletes the Google Analytics cookies and the stored
        sources above.
      </p>
      <p>
        <strong>Without cookies.</strong> Whatever you choose, our own server counts arrivals from
        other sites and links (the site or campaign, the page, the country and the kind of device),
        as numbers per day with nothing that identifies you, and a choice in the cookie banner is
        counted the same way. If you sign up or order during a visit, the site that visit came from
        is sent with it; it is not stored in your browser.
      </p>

      <h2>Error reports</h2>
      <p>
        If a page breaks in your browser, we receive a technical error report through Sentry so we
        can fix it. It sets no cookies, and the report excludes your cookies and anything you typed
        into forms. We treat this as necessary to keep the site working.
      </p>

      <h2>Signing in with Google</h2>
      <p>
        If you choose to sign in with Google, you are taken to Google&apos;s site, where Google&apos;s
        own cookies apply. See Google&apos;s privacy policy for details.
      </p>

      <h2>What we do not use</h2>
      <p>
        We do not use advertising cookies, we do not sell information collected through cookies,
        and our emails contain no tracking pixels. If that ever changes, we will update this policy
        and ask for your consent first.
      </p>

      <h2>Changing your choice</h2>
      <p>
        Choose <strong>Cookie settings</strong> at the bottom of any page to change your choice at
        any time. You can also delete cookies in your browser settings. If you delete essential
        cookies, you will be signed out.
      </p>

      <h2>Mobile app</h2>
      <p>
        The {BUSINESS.tradingName} app does not use cookies or analytics. It stores your sign-in
        securely on your device so you stay signed in. Sign-ups, orders and subscriptions made in
        the app are recorded as coming from the app.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If we change this policy, we will update the date at the top. Questions:{' '}
        <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>. See also our{' '}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </LegalPage>
  );
}
