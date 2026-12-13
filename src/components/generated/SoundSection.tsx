import Aura_dd229 from "@/components/aura/dd229";

export function SoundSection() {
  return (
    <section id="flow" className="scroll-mt-6 bg-[var(--page-2)] py-16 text-[var(--text)] md:py-24">
      <div className="mx-auto grid w-full max-w-[1190px] gap-10 px-6 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-start lg:gap-16">
        <div>
          <h2 className="max-w-[16ch] text-[30px] font-medium leading-[1.16] tracking-[-0.02em] md:text-[40px]">
            课前设好名单，课上只按一次
          </h2>
          <p className="mt-5 max-w-[52ch] text-[14px] leading-relaxed text-[var(--muted)] md:text-[15px]">
            抽号不是抽奖，规则要说得清。区间决定候选范围，排除项去掉请假和转走的学号，抽中的人默认移出候选池，所以一节课里不会重复点到同一个人。
          </p>
          <p className="mt-4 max-w-[52ch] text-[14px] leading-relaxed text-[var(--muted)] md:text-[15px]">
            多人抽取一次取出同样数量的不同学号，适合随机分组；临时想反悔，就在舞台上撤销或放回，候选池会立刻恢复。
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a
              href="#workbench"
              className="inline-flex items-center gap-2 bg-[var(--btn)] px-5 py-3 text-[12px] tracking-[0.04em] text-[var(--btn-ink)] transition-opacity hover:opacity-90"
            >
              回到抽取台
            </a>
            <a href="#privacy" className="border-b border-[var(--line-strong)] pb-1 text-[12px] text-[var(--muted)] transition-colors hover:text-[var(--text)]">
              记录如何保存
            </a>
          </div>
        </div>

        <div data-wxz-component="@aura/dd229">
          <Aura_dd229 />
        </div>
      </div>
    </section>
  );
}