import { SITE_MEDIA } from "@/components/pack/shared/heroAsset";
import { PRIVACY_FACTS } from "@/data/siteContent";

export function WaitlistSection() {
  return (
    <section id="privacy" className="scroll-mt-6 bg-[var(--page)] py-16 text-[var(--text)] md:py-24">
      <div className="mx-auto grid w-full max-w-[1190px] gap-10 px-6 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:items-center lg:gap-16">
        <div>
          <h2 className="max-w-[14ch] text-[30px] font-medium leading-[1.16] tracking-[-0.02em] md:text-[40px]">
            记录留在本机，不上传
          </h2>
          <p className="mt-5 max-w-[50ch] text-[14px] leading-relaxed text-[var(--muted)] md:text-[15px]">
            名单、排除项和每一轮抽取结果都保存在当前浏览器里，不用注册，也不会同步到其他设备。想换一台电脑上课，导出记录带走即可。
          </p>

          <dl className="mt-8 border-t border-[var(--line)]">
            {PRIVACY_FACTS.map((fact) => (
              <div key={fact.title} className="border-b border-[var(--line)] py-4 md:flex md:gap-8">
                <dt className="text-[13px] font-medium text-[var(--text)] md:w-[148px] md:shrink-0">{fact.title}</dt>
                <dd className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)] md:mt-0">{fact.detail}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-6 text-[12px] leading-relaxed text-[var(--muted)]">
            需要核对时导出文本，不想留痕就清空历史；清空后无法恢复。
          </p>
        </div>

        <div className="relative">
          <img
            src={SITE_MEDIA.section_1}
            alt="教师桌上的练习本与木尺，午后侧光照进来"
            width={1280}
            height={960}
            loading="lazy"
            decoding="async"
            className="aspect-[4/3] w-full object-cover"
          />
          <span aria-hidden="true" className="absolute bottom-0 left-0 h-16 w-16 border-b border-l border-ivory/40" />
        </div>
      </div>
    </section>
  );
}