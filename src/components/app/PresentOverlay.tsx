/* 全屏投影模式：教室大屏场景。隐藏全部控件，只留结果 + 大按钮「下一轮」。
   按 F 或点「投影」进入；Esc / 「退出投影」退出。布局复用 useScreenLayout，
   字号按投影容器自动放大。按钮统一走玻璃套件。 */
import { GlassButton } from '../liquid-glass/glass-button'
import * as L from '../../legacy/logic'
import { ResultScreen } from './ResultScreen'
import { useScreenLayout } from './useScreenLayout'

export type PresentOverlayProps = {
  picks: number[]
  pad: number
  accOn: boolean
  session: L.Round[]
  rolling: boolean
  rollText: string[]
  drawSeq: number
  drawDisabled: boolean
  metaText: string
  onNext: () => void
  onExit: () => void
}

export function PresentOverlay(p: PresentOverlayProps) {
  const { screenRef, bigFs } = useScreenLayout({
    picks: p.picks,
    lastPad: p.pad,
    session: p.session,
    accOn: p.accOn,
    rolling: p.rolling,
    drawSeq: p.drawSeq,
  })

  return (
    <div className="present-stage" role="dialog" aria-label="全屏投影">
      <div className="present-top">
        <GlassButton size="md" tint={0.2} onClick={p.onExit} title="退出投影（Esc）" className="present-exit">
          退出投影 <kbd>Esc</kbd>
        </GlassButton>
      </div>

      <div className="present-screen" ref={screenRef}>
        <ResultScreen
          rolling={p.rolling}
          rollText={p.rollText}
          picks={p.picks}
          pad={p.pad}
          accOn={p.accOn}
          session={p.session}
          drawSeq={p.drawSeq}
          bigFs={bigFs}
        />
      </div>

      <div className="present-foot">
        <span className="present-meta">{p.metaText}</span>
        <GlassButton
          size="xl"
          material="tinted"
          tint={0.5}
          onClick={p.onNext}
          disabled={p.rolling || p.drawDisabled}
          className="present-next text-white"
          style={{ background: '#2f45d6' }}
        >
          {p.rolling ? '抽取中…' : '下一轮'}
        </GlassButton>
        <span className="present-meta present-hint">空格 = 下一轮 · F / Esc = 退出</span>
      </div>
    </div>
  )
}
