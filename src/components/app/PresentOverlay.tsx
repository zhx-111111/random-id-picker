/* 全屏投影模式：教室大屏场景。隐藏全部控件，只留结果 + 大按钮「下一轮」。
   按 F 或点「投影」进入；Esc / 「退出投影」退出。布局复用 useScreenLayout，
   字号按投影容器自动放大。 */
import * as L from '../../legacy/logic'
import { ResultScreen } from './ResultScreen'
import { useScreenLayout } from './useScreenLayout'

export type PresentOverlayProps = {
  setName: string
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
        <span className="present-set">{p.setName}</span>
        <button type="button" className="present-exit" onClick={p.onExit} title="退出投影（Esc）">
          退出投影 <kbd>Esc</kbd>
        </button>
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
        <button type="button" className="present-next" onClick={p.onNext} disabled={p.rolling || p.drawDisabled}>
          {p.rolling ? '抽取中…' : '下一轮'}
        </button>
        <span className="present-meta present-hint">空格 = 下一轮 · F / Esc = 退出</span>
      </div>
    </div>
  )
}
