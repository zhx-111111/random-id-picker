import { HERO_IMAGE_URL } from "@/components/pack/shared/heroAsset";
import { SITE_META } from "@/data/siteContent";

const HERO_ALT = "午后阳光照进空教室，木桌上落着安静的光，后方是深绿色黑板";

export function Hero() {
  return (
    <section id="top" className="relative isolate overflow-hidden border-b border-ivory/10 bg-ink">
      <div className="absolute inset-0" aria-hidden="true">
        <img
          src={HERO_IMAGE_URL}
          alt={HERO_ALT}
          width={1792}
          height={1024}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="h-full w-full object-cover object-[68%_center]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(25,19,28,0.95)_0%,rgba(25,19,28,0.88)_38%,rgba(25,19,28,0.52)_63%,rgba(25,19,28,0.1)_100%)]" />
      </div>

      <div className="relative mx-auto flex min-h-[82vh] w-full max-w-[1190px] flex-col px-6 pt-28 md:min-h-[88vh] md:px-8 md:pt-32">
        <div className="flex flex-1 items-center py-14 md:py-16">
          <div className="w-full md:w-[56%]">
            <h1 className="max-w-[13ch] text-balance text-[44px] font-medium leading-[1.1] tracking-[-0.03em] text-ivory sm:text-[56px] md:text-[76px]">
              随机学号抽取
            </h1>
            <p className="mt-5 max-w-[44ch] text-[15px] leading-relaxed text-ivory/75 md:mt-7 md:text-[17px]">
              {SITE_META.tagline}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4 md:mt-11">
              <a
                href="#workbench"
                className="inline-flex items-center bg-ivory px-7 py-4 text-[13px] tracking-[0.06em] text-ink transition-colors duration-300 hover:bg-ember active:translate-y-px"
              >
                进入抽取台
              </a>
              <a
                href="#flow"
                className="border-b border-ivory/35 pb-1 text-[13px] text-ivory/80 transition-colors duration-300 hover:border-ivory hover:text-ivory"
              >
                查看使用流程
              </a>
            </div>
            <p className="mt-10 text-[12px] leading-relaxed tracking-[0.02em] text-ivory/50">
              无需登录，名单与记录只保存在当前浏览器
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-6 border-t border-ivory/12 py-5 text-[12px] text-ivory/45">
          <span>课堂点名、随机分组与随机提问</span>
          <span className="hidden sm:inline">默认区间 1-50，单人或批量</span>
        </div>
      </div>
    </section>
  );
}