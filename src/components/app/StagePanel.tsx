/* 舞台卡片：结果屏 + 元信息 + 撤销/重做/放回 + 历史 + 投影入口 */
import type React from 'react'

import { GlassCard } from '../liquid-glass/glass-card'
import * as L from '../../legacy/logic'
import { HistoryList } from './HistoryList'
import { ResultScreen } from './ResultScreen'
import { GlassCardWithRef } from './shared'
import { Icon, MiniBtn } from './ui'
import { useScreenLayout } from './useScreenLayout'

export type StagePanelProps = {
  cur: L.RollSet
  picks: number[]
  accOn: boolean
  rolling: boolean
  rollText: string[]
  drawSeq: number
  showResult: boolean
  metaCount: string
  cardTint: number
  cardBlur: number
  backable: boolean
  armedClear: boolean
  /* 开始抽取时 App 用它把结果区滚进视口 */
  stageRef?: React.Ref<HTMLDivElement>
  onToggleAcc: () => void
  onCopyResult: () => void
  onCopyText: (txt: string) => void
  onUndo: () => void
  onRedo: () => void
  onRestoreRound: () => void
  onClearHistory: () => void
  onExport: () => void
  onPresent: () => void
}

export function StagePanel({ stageRef, ...p }: StagePanelProps) {
  const { cur, picks } = p
  const { screenRef, bigFs } = useScreenLayout({
    picks,
    lastPad: cur.lastPad,
    session: cur.session,
    accOn: p.accOn,
    rolling: p.rolling,
    drawSeq: p.drawSeq,
  })

  return (
    <div className="glass-wrap" ref={stageRef}>
      <div className="card-glow card-glow-b" aria-hidden="true" />
      <GlassCard className="stage" tint={p.cardTint} blur={p.cardBlur}>
        <div className="stage-head">
          <span className="t">
            <Icon name="layers" />
            <span>抽取结果</span>
          </span>
          <div className="stage-tools">
            <MiniBtn icon="layers" aria-pressed={p.accOn} label="累计展示" title="连续抽取时累加展示" onClick={p.onToggleAcc}>
              {p.accOn ? '累计中' : '累计'}
            </MiniBtn>
            <MiniBtn icon="copy" onClick={p.onCopyResult} disabled={!picks.length} label="复制结果">
              复制结果
            </MiniBtn>
            <MiniBtn icon="expand" onClick={p.onPresent} label="全屏投影" title="全屏投影（F）">
              投影
            </MiniBtn>
          </div>
        </div>

        <GlassCardWithRef className="screen" tint={0.24} blur={14} ref={screenRef}>
          <ResultScreen
            rolling={p.rolling}
            rollText={p.rollText}
            picks={picks}
            pad={cur.lastPad || 0}
            accOn={p.accOn}
            session={cur.session}
            drawSeq={p.drawSeq}
            bigFs={bigFs}
          />
        </GlassCardWithRef>
        <div className="result-meta" style={{ display: p.showResult ? 'flex' : 'none' }}>
          <span>{p.metaCount}</span>
          <i />
          <span>第 {cur.history.length || 1} 次抽取</span>
        </div>

        <div className="stage-actions">
          <MiniBtn icon="undo" onClick={p.onUndo} disabled={!cur.undo.length}>
            撤销本轮
          </MiniBtn>
          <MiniBtn icon="redo" onClick={p.onRedo} disabled={!cur.redo.length}>
            重做
          </MiniBtn>
          <MiniBtn icon="reset" onClick={p.onRestoreRound} disabled={!p.backable}>
            放回本轮
          </MiniBtn>
        </div>

        <HistoryList
          history={cur.history}
          armedClear={p.armedClear}
          onClear={p.onClearHistory}
          onExport={p.onExport}
          onCopyText={p.onCopyText}
        />
      </GlassCard>
    </div>
  )
}
