/* 弹窗：已抽走的学号，可单个放回 / 全部放回 / 撤销上一轮。
   改用套件 GlassDialog：整页变暗等待、玻璃面板升起再沉降的动效由套件负责 */
import { GlassButton } from '../liquid-glass/glass-button'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '../liquid-glass/glass-dialog'
import * as L from '../../legacy/logic'
import { Icon } from './ui'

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
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <GlassDialogContent tint={0.3} blur={18} className="rm-dialog">
        <GlassDialogTitle>已抽走的学号</GlassDialogTitle>
        <GlassDialogDescription>
          {removedList.arr.length ? '点任一学号立即放回候选池' : '还没有抽走的学号'}
        </GlassDialogDescription>
        <div className="rm-list">
          {removedList.arr.map((n) => (
            <GlassButton
              key={n}
              size="sm"
              tint={0.16}
              aria-label={'放回 ' + L.padNum(n, removedList.pad)}
              onClick={() => onRestoreOne(n)}
              className="rm-chip"
            >
              <span>{L.padNum(n, removedList.pad)}</span>
              <Icon name="reset" />
            </GlassButton>
          ))}
        </div>
        <GlassDialogFooter>
          <GlassDialogClose disabled={!backable} onClick={onUndo}>
            撤销上一轮
          </GlassDialogClose>
          <GlassDialogClose variant="solid" disabled={!removedList.arr.length} onClick={onRestoreAll}>
            全部放回
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
