import Link from 'next/link';
import Image from 'next/image';

// Deliberately outside the (app) route group: login/signup pages shouldn't
// show the main app's sidebar, wallet balance, cart, or notifications —
// none of that makes sense before someone is signed in.
// A clean white page with a soft warm wash at the top and the logo on the left, like the app.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white bg-[linear-gradient(180deg,#ffe9de_0%,#ffffff_340px)]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-[#f2683c]">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">
            <Image src="/logo-mark-orange.png" alt="" width={20} height={26} unoptimized className="block" />
          </span>
          Closebuy
        </Link>
        <Link href="/contact" className="rounded-full bg-black/5 px-4 py-2 text-sm font-semibold text-foreground hover:bg-black/10">Help</Link>
      </header>
      <main className="flex flex-col items-center px-5 pb-16 pt-6 sm:pt-12">{children}</main>
    </div>
  );
}
