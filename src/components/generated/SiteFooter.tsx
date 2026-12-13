import { FOOTER_NOTE, NAV_LINKS, SITE_META } from "@/data/siteContent";

export function SiteFooter() {
  return (
    <footer className="bg-ink text-ivory">
      <div className="mx-auto w-full max-w-[1190px] px-6 py-10 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-t border-ivory/15 pt-8">
          <div>
            <span className="inline-flex items-baseline gap-2">
              <span className="text-[20px] font-medium leading-none">{SITE_META.name}</span>
              <span aria-hidden="true" className="mb-[2px] inline-block h-[5px] w-[5px] bg-ember" />
            </span>
            <p className="mt-3 max-w-[36ch] text-[13px] leading-relaxed text-ivory/55">{FOOTER_NOTE}</p>
          </div>
          <nav aria-label="页脚导航" className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13px] text-ivory/60 transition-colors duration-300 hover:text-ivory"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}