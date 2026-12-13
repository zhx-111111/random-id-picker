import { SITE_META } from "@/data/siteContent";
import { NAV_LINKS } from "@/data/siteContent";
import { ThemeSwitcher } from "./ThemeSwitcher";

export function SiteHeader() {
  return (
    <header className="absolute inset-x-0 top-0 z-40">
      <div className="mx-auto flex w-full max-w-[1190px] items-center justify-between gap-4 px-6 pt-6 md:px-8 md:pt-8">
        <a href="#top" className="inline-flex items-baseline gap-2" aria-label={`${SITE_META.name}，回到顶部`}>
          <span className="text-[19px] font-medium leading-none tracking-[-0.01em] text-ivory md:text-[21px]">
            {SITE_META.name}
          </span>
          <span aria-hidden="true" className="mb-[3px] inline-block h-[6px] w-[6px] bg-ember" />
        </a>
        <div className="flex items-center gap-5 md:gap-10">
          <nav aria-label="主导航" className="hidden items-center gap-8 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap text-[13px] text-ivory/70 transition-colors duration-300 hover:text-ivory"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <ThemeSwitcher />
        </div>
      </div>
    </header>
  );
}