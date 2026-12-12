"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import { BrandLogo } from "@/components/site/brand";

export function Footer() {
  const { t } = useLanguage();
  const x = t.tx;

  const col = "flex flex-col gap-2.5 text-sm text-white/70";
  const link = "w-fit transition-colors hover:text-white";

  return (
    <footer className="mt-20 bg-[#0F141B] text-white">
      <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <BrandLogo size={40} light />
            <p className="mt-4 inline-flex gap-1.5 font-display text-base font-bold">
              <span className="text-[#FF5A5F]">{x.footTag[0]}</span>
              <span className="text-[#F5A524]">{x.footTag[1]}</span>
              <span className="text-[#19B36B]">{x.footTag[2]}</span>
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/65">{x.footAbout}</p>
            <p className="mt-3 max-w-sm text-sm text-white/65">{x.footPrivacy}</p>
          </div>

          <nav aria-label={x.platform} className={col}>
            <h4 className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-white/45">{x.platform}</h4>
            <Link href="/report" className={link}>{t.nav.report}</Link>
            <Link href="/track" className={link}>{t.nav.track}</Link>
            <Link href="/map" className={link}>{t.nav.map}</Link>
            <Link href="/insights" className={link}>{t.nav.insights}</Link>
            <Link href="/education" className={link}>{t.nav.education}</Link>
            <Link href="/dashboard" className={link}>{x.citizenDashboard}</Link>
          </nav>

          <nav aria-label={x.account} className={col}>
            <h4 className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-white/45">{x.account}</h4>
            <Link href="/login" className={link}>{x.signIn}</Link>
            <Link href="/register" className={link}>{x.createAccount}</Link>
          </nav>
        </div>

        <div className="mt-12 border-t border-white/10 pt-6 text-xs leading-relaxed text-white/50">{x.legal}</div>
      </div>
    </footer>
  );
}
