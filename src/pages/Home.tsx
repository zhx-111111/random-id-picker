import { PageMeta } from "@/components/common/PageMeta";
import { Hero } from "@/components/generated/Hero";
import { Workbench } from "@/components/generated/Workbench";
import { SoundSection } from "@/components/generated/SoundSection";
import { WaitlistSection } from "@/components/generated/WaitlistSection";
import { SITE_META } from "@/data/siteContent";

export default function Home() {
  return (
    <>
      <PageMeta
        title="随机学号抽取 | 课堂随机点名与分组工具"
        description={SITE_META.description}
        keywords={["随机学号抽取", "课堂点名", "随机分组", "抽号工具", "随机提问"]}
      />
      <Hero />
      <Workbench />
      <SoundSection />
      <WaitlistSection />
    </>
  );
}