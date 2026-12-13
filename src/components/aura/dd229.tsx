import { FLOW_STEPS } from "@/data/siteContent";

interface FlowTimelineProps {
  items?: typeof FLOW_STEPS;
}

export default function Aura_dd229({ items = FLOW_STEPS }: FlowTimelineProps) {
  return (
    <div className="border border-[var(--line)] p-5 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            data-lucide="clock"
            aria-hidden="true"
            className="h-4 w-4 text-[var(--accent)]"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          <h3 className="text-[14px] font-medium tracking-[-0.01em]">一节课的三个节点</h3>
        </div>
        <span className="text-[11px] text-[var(--muted)]">7 天记录</span>
      </div>

      <ol className="mt-4">
        {items.map((item, index) => (
          <li
            key={item.phase}
            className={`relative border-l border-[var(--line)] pl-5 ${
              index === items.length - 1 ? "" : "pb-5"
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute left-[-4px] top-1.5 h-[7px] w-[7px] border ${
                index === 0
                  ? "border-[var(--accent)] bg-[var(--accent)]"
                  : "border-[var(--line-strong)] bg-[var(--page-2)]"
              }`}
            />
            <p className="text-[11px] tabular-nums tracking-[0.04em] text-[var(--muted)]">{item.phase}</p>
            <p className="mt-1 text-[13px] font-medium text-[var(--text)]">{item.title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">{item.detail}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}