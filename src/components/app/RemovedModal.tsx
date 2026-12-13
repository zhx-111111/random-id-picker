/* 弹窗：已抽走的学号，可单个放回 / 全部放回 / 撤销上一轮 */
import { GlassButton } from '../liquid-glass/glass-button'
import { GlassCard } from '../liquid-glass/glass-card'
import * as L from '../../legacy/logic'
import { Icon, MiniBtn } from './ui'

export type RemovedModalProps = {
  open: boolean
  removedList: { arr: number[]; pad: number }
  backable: boolean
  onClose: () => void
  onRestoreOne: (n: number) => void
  onRestoreAll: () => void
  onUndo: () => void
}

export function RemovedModal({ open, removedList, backable, onClose, onRestoreOne, onRestoreAll, onUndo }: RemovedModalProps) {
  return (
    <div className="modal" hidden={!open} aria-hidden={!open}>
      <div className="modal-mask" onClick={onClose} />
      <div className="gb-modal-wrap">
        <div className="modal-glow" aria-hidden="true" />
        <GlassCard className="gb-modal" tint={0.3} blur={22}>
          <div className="modal-head">
            <span className="t">已抽走的学号</span>
            <MiniBtn square icon="x" label="关闭" onClick={onClose} />
          </div>
          <div className="rm-list">
            {!removedList.arr.length ? (
              <p className="rm-empty">还没有抽走的学号</p>
            ) : (
              removedList.arr.map((n) => (
                <GlassButton
                  key={n}
                  size="sm"
                  tint={0.16}
                  aria-label={'放回 ' + L.padNum(n, removedList.pad)}
                  onClick={() => onRestoreOne(n)}
                  className="rm-chip"
                  style={{ height: 30, borderRadius: 10, padding: '0 9px', fontSize: 12, gap: 5, flex: '0 0 auto' }}
                >
                  <span>{L.padNum(n, removedList.pad)}</span>
                  <Icon name="reset" />
                </GlassButton>
              ))
            )}
          </div>
          <div className="modal-actions">
            <GlassButton
              size="md"
              tint={0.22}
              onClick={onUndo}
              disabled={!backable}
              style={{ flex: 1, height: 44, borderRadius: 14, fontSize: 13.5 }}
            >
              撤销上一轮
            </GlassButton>
            <GlassButton
              size="md"
              tint={0.22}
              disabled={!removedList.arr.length}
              onClick={onRestoreAll}
              style={{ flex: 1, height: 44, borderRadius: 14, fontSize: 13.5 }}
            >
              全部放回
            </GlassButton>
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
