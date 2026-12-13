/* 历史记录列表：按日期分组、单条展开、复制 / 清空 / 导出 */
import { useState } from 'react'

import { GlassButton } from '../liquid-glass/glass-button'
import * as L from '../../legacy/logic'
import { Icon, MiniBtn } from './ui'

export type HistoryListProps = {
  history: L.Hist[]
  armedClear: boolean
  onClear: () => void
  onExport: () => void
  onCopyText: (txt: string) => void
}

export function HistoryList({ history, armedClear, onClear, onExport, onCopyText }: HistoryListProps) {
  const [expanded, setExpanded] = useState<number | null>(null)

  /* 按日期分组 */
  const rows: { date: string | null; item: L.Hist; index: number }[] = []
  let lastKey = ''
  history.forEach((item, index) => {
    const key = L.dayKey(item.ts)
    if (key !== lastKey) {
      rows.push({ date: L.dayLabel(item.ts), item, index })
      lastKey = key
    } else {
      rows.push({ date: null, item, index })
    }
  })

  return (
    <div className="history">
      <h3>
        <Icon name="clock" />
        <span>历史记录</span>
        <MiniBtn
          className="gb-hist"
          style={{ height: 24, padding: '0 9px', fontSize: 10.5, borderRadius: 9 }}
          disabled={!history.length}
          confirm={armedClear}
          onClick={onClear}
        >
          {armedClear ? '确认清空' : '清空'}
        </MiniBtn>
        <MiniBtn
          className="gb-hist"
          style={{ height: 24, padding: '0 9px', fontSize: 10.5, borderRadius: 9 }}
          disabled={!history.length}
          onClick={onExport}
        >
          导出
        </MiniBtn>
      </h3>
      <ul>
        {!history.length ? (
          <li className="empty">还没有抽取记录</li>
        ) : (
          rows.map(({ date, item, index }) => (
            <li key={index}>
              {date ? <div className="h-date">{date}</div> : null}
              <GlassButton
                size="sm"
                tint={0.16}
                className="h-main"
                onClick={() => setExpanded(expanded === index ? null : index)}
                style={{
                  width: '100%',
                  height: 30,
                  borderRadius: 10,
                  padding: '0 10px',
                  fontSize: 11.5,
                  fontWeight: 500,
                  justifyContent: 'space-between',
                }}
              >
                <span className="h-ids">
                  {item.ids.length > 4
                    ? item.ids.slice(0, 4).join('、') + ' 等 ' + item.ids.length + ' 人'
                    : item.ids.join('、')}
                </span>
                <span className="h-pool">{item.pool ? '候选 ' + item.pool : ''}</span>
                <span className="h-time">{item.time}</span>
              </GlassButton>
              <div className="h-full" hidden={expanded !== index} style={expanded === index ? { display: 'flex' } : undefined}>
                <span>{item.ids.join('、')}</span>
                <MiniBtn square icon="copy" label="复制这一条" onClick={() => onCopyText(item.ids.join('、'))} />
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}
