export interface FlowStep {
  phase: string;
  title: string;
  detail: string;
}

export interface NavLink {
  label: string;
  href: string;
}

export const SITE_META = {
  name: "随机学号抽取",
  tagline: "设定学号区间与排除名单，单个或批量抽取，每个人概率相同。",
  description:
    "课堂随机学号抽取工具：按班级保存抽取集，设置起止学号与排除名单，支持单个或批量抽取、抽中移出、撤销与放回，记录只保存在当前浏览器。",
};

export const NAV_LINKS: NavLink[] = [
  { label: "抽取台", href: "#workbench" },
  { label: "使用流程", href: "#flow" },
  { label: "记录与隐私", href: "#privacy" },
];

export const FLOW_STEPS: FlowStep[] = [
  {
    phase: "课前",
    title: "为这个班建一套名单",
    detail: "新建抽取集，写好起止学号；请假或转走的学号填进排除名单，候选人数会当场算好。",
  },
  {
    phase: "课中",
    title: "一次抽取，结果留在舞台上",
    detail: "单人提问点一次，分组就改成多人抽取；抽中的人自动移出候选池，同一节课不会重复点到。",
  },
  {
    phase: "课后",
    title: "核对记录，或者干脆放回",
    detail: "每一轮都记在历史里，保留 7 天；想重新来过就全部放回，下节课的候选池又是满的。",
  },
];

export const PRIVACY_FACTS = [
  {
    title: "记录保留 7 天",
    detail: "超过 7 天的抽取记录会自动清理，不需要手动维护。",
  },
  {
    title: "只存在当前浏览器",
    detail: "名单、排除项与历史都保存在本机浏览器里，不上传服务器，换设备不会同步。",
  },
  {
    title: "可导出，也可清空",
    detail: "需要交给其他老师核对时导出一份文本；不想留痕就清空历史。",
  },
];

export const FOOTER_NOTE = "纯本地运行的课堂小工具，无需登录。";