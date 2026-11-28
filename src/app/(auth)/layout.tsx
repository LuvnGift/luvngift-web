import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    // A warm off-white behind the white card, so the form reads as one panel.
    <div className="min-h-screen flex flex-col bg-[#f7f4ef] dark:bg-background">
      {/* On large screens the logo sits inside the card (AuthCard), saving a row. */}
      <header className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 lg:hidden">
        <Link href="/" className="flex items-center w-fit">
          <Image src="/images/luvngift.png" alt="Luvngift" width={40} height={40} className="object-contain" />
        </Link>
      </header>
      <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-4">
        {children}
      </main>
    </div>
  );
}
