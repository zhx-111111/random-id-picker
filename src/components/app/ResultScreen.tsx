/* 结果区纯渲染：滚动中 / 占位 / 累计轮次 / 单号大字 / 多号玻璃徽章
   定稿芯片用套件 GlassBadge：文字流过玻璃、边缘折弯每个字 */
import { GlassBadge } from '../liquid-glass/glass-badge'
import * as L from '../../legacy/logic'
import { Icon } from './ui'

export type ResultScreenProps = {
  rolling: boolean
  rollText: string[]
  picks: number[]
  pad: number
  accOn: boolean
  session: L.Round[]
  drawSeq: number
  bigFs: number
}

export function ResultScreen({ rolling, rollText, picks, pad, accOn, session, drawSeq, bigFs }: ResultScreenProps) {
  if (rolling) {
    if (rollText.length === 1) return <div className="big-num rolling">{rollText[0]}</div>
    return (
      <div className="chips">
        {rollText.map((t, i) => (
          <div className="chip rolling" key={i}>
            {t}
          </div>
        ))}
      </div>
    )
  }
  if (!picks.length) {
    return (
      <div className="placeholder">
        <span className="orb">
          <Icon name="target" />
        </span>
        <span>点击「开始抽取」</span>
      </div>
    )
  }

  if (accOn && session.length) {
    return (
      <div className="rounds">
        {session
          .map((g, i) => ({ g, i }))
          .reverse()
          .map(({ g, i }) => {
            const isLatest = i === session.length - 1
            return (
              <div className={'round' + (isLatest ? ' latest' : '')} key={g.round + '-' + i}>
                <div className="round-head">
                  <b>第 {g.round || i + 1} 轮</b>
                  <span>{g.picks.length} 人</span>
                  {g.pool ? <i>候选 {g.pool} 人</i> : null}
                </div>
                <div className="chips">
                  {L.sortedNum(g.picks).map((v, k) =>
                    isLatest ? (
                      <GlassBadge key={k} tint={0.3} speed={0.5} frozen className="chip-glass">
                        {L.padNum(v, pad)}
                      </GlassBadge>
                    ) : (
                      <div className="chip" key={k}>
                        {L.padNum(v, pad)}
                      </div>
                    ),
                  )}
                </div>
              </div>
            )
          })}
      </div>
    )
  }

  if (picks.length === 1) {
    return (
      <div className="big-num pop" key={drawSeq} style={bigFs ? { fontSize: bigFs.toFixed(1) + 'px' } : undefined}>
        {L.padNum(picks[0], pad)}
      </div>
    )
  }

  return (
    <div className="chips" key={drawSeq}>
      {L.sortedNum(picks).map((v, i) => (
        <span className="chip-pop" key={i} style={{ animationDelay: i * 35 + 'ms' }}>
          <GlassBadge tint={0.3} speed={0.5} frozen className="chip-glass chip-result-badge">
            {L.padNum(v, pad)}
          </GlassBadge>
        </span>
      ))}
    </div>
  )
}
