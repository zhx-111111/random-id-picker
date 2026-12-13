/* 设置区卡片：抽取集管理 / 学号区间 / 排除名单 / 人数与开关 / 统计 / 主操作 */
import type React from 'react'

import { GlassButton } from '../liquid-glass/glass-button'
import { GlassCard } from '../liquid-glass/glass-card'
import { ScratchZone } from '../ScratchZone'
import * as L from '../../legacy/logic'
import { SMALL_GLASS, type Hint } from './shared'
import { Icon, MiniBtn } from './ui'

export type SettingsPanelProps = {
  cur: L.RollSet
  ordered: L.RollSet[]
  cfg: L.Cfg
  st: L.RollState
  hint: Hint
  exNums: number[]
  setInfo: string
  cardTint: number
  cardBlur: number
  rolling: boolean
  drawDisabled: boolean
  formMode: 'new' | 'rename' | null
  formName: string
  armedDel: boolean
  nameInputRef: React.RefObject<HTMLInputElement | null>
  onActivate: (id: string) => void
  onOpenSetForm: (mode: 'new' | 'rename') => void
  onCloseSetForm: () => void
  onFormNameChange: (v: string) => void
  onSubmitSetForm: () => void
  onCreateTemp: () => void
  onDeleteSet: () => void
  onSetCfg: (patch: Partial<L.Cfg>) => void
  onDraw: () => void
  onResetRound: () => void
  onOpenRemoved: () => void
  onRefillPool: () => void
  onRemoveExcluded: (n: number) => void
}

export function SettingsPanel({
  cur,
  ordered,
  cfg,
  st,
  hint,
  exNums,
  setInfo,
  cardTint,
  cardBlur,
  rolling,
  drawDisabled,
  formMode,
  formName,
  armedDel,
  nameInputRef,
  onActivate,
  onOpenSetForm,
  onCloseSetForm,
  onFormNameChange,
  onSubmitSetForm,
  onCreateTemp,
  onDeleteSet,
  onSetCfg,
  onDraw,
  onResetRound,
  onOpenRemoved,
  onRefillPool,
  onRemoveExcluded,
}: SettingsPanelProps) {

  const bumpCount = (delta: number) => {
    let v = parseInt(cfg.c, 10)
    if (!isFinite(v) || v < 1) v = delta > 0 ? 0 : 1
    const next = delta > 0 ? Math.min(999, v + 1) : Math.max(1, v - 1)
    onSetCfg({ c: String(next) })
  }

  const enterDraw = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onDraw()
    }
  }

  return (
    <div className="glass-wrap">
      <div className="card-glow card-glow-a" aria-hidden="true" />
      <GlassCard className="card" tint={cardTint} blur={cardBlur}>
        <h2>
          <Icon name="sliders" />
          <span>抽取设置</span>
        </h2>

        <div className="setbar">
          <div className="set-row">
            <GlassCard className="gb-pick" tint={cardTint} blur={cardBlur} style={{ height: 34, borderRadius: 11 }}>
              <Icon name="folder" className="pick-icon" />
              <select value={cur.id} aria-label="选择抽取集" onChange={(e) => onActivate(e.target.value)}>
                {ordered.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name + (s.temp && s.name.indexOf('临时') < 0 ? '（临时）' : '')}
                  </option>
                ))}
              </select>
              <Icon name="caret" className="caret" />
            </GlassCard>
            <MiniBtn
              square
              icon="plus"
              label="新建抽取集"
              title="新建抽取集"
              onClick={() => (formMode === 'new' ? onCloseSetForm() : onOpenSetForm('new'))}
            />
            <MiniBtn
              square
              icon="edit"
              label="重命名当前抽取集"
              title="重命名"
              onClick={() => (formMode === 'rename' ? onCloseSetForm() : onOpenSetForm('rename'))}
            />
            <MiniBtn
              square
              icon="trash"
              label="删除当前抽取集"
              title={armedDel ? '确认删除' : '删除'}
              confirm={armedDel}
              onClick={onDeleteSet}
            />
          </div>

          {formMode ? (
            <div className="set-form">
              <GlassCard className="gf gf-name" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
                <input
                  ref={nameInputRef}
                  type="text"
                  maxLength={24}
                  placeholder="集名，如 语文课 / 数学课"
                  value={formName}
                  onChange={(e) => onFormNameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      onSubmitSetForm()
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      onCloseSetForm()
                    }
                  }}
                />
              </GlassCard>
              <MiniBtn onClick={onSubmitSetForm} style={{ height: 34, padding: '0 11px' }}>
                {formMode === 'rename' ? '保存' : '创建'}
              </MiniBtn>
              {formMode !== 'rename' ? (
                <MiniBtn onClick={onCreateTemp} style={{ height: 34, padding: '0 11px' }}>
                  临时
                </MiniBtn>
              ) : null}
              <MiniBtn square icon="x" label="取消" onClick={onCloseSetForm} />
            </div>
          ) : null}

          <p className="set-info">{setInfo}</p>
        </div>

        <div className="field-row">
          <label className="field">
            <span className="lbl">起始学号</span>
            <GlassCard className="gf" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
              <input
                type="text"
                inputMode="numeric"
                value={cfg.s}
                placeholder="如 1"
                onChange={(e) => onSetCfg({ s: e.target.value })}
                onKeyDown={enterDraw}
              />
            </GlassCard>
          </label>
          <span className="dash">
            <Icon name="arrow-right" />
          </span>
          <label className="field">
            <span className="lbl">终止学号</span>
            <GlassCard className="gf" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
              <input
                type="text"
                inputMode="numeric"
                value={cfg.e}
                placeholder="如 52"
                onChange={(e) => onSetCfg({ e: e.target.value })}
                onKeyDown={enterDraw}
              />
            </GlassCard>
          </label>
        </div>

        <div className="field">
          <span className="lbl">
            排除学号 <em>逗号 / 空格 / 换行分隔，支持 3-6 区间</em>
          </span>
          <GlassCard className="gf gf-area" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
            <textarea
              rows={3}
              placeholder="例如：7, 15-18"
              value={cfg.x}
              onChange={(e) => onSetCfg({ x: e.target.value })}
              onKeyDown={enterDraw}
            />
          </GlassCard>
          {exNums.length ? (
            <div className="ex-chips">
              {exNums.slice(0, L.EX_CHIP_LIMIT).map((n) => (
                <GlassButton
                  key={n}
                  size="sm"
                  tint={0.18}
                  aria-label={'移除排除项 ' + n}
                  onClick={() => onRemoveExcluded(n)}
                  className="ex-chip"
                  style={{ height: 26, borderRadius: 9, padding: '0 8px', fontSize: 11, gap: 4, flex: '0 0 auto' }}
                >
                  <span>{L.padNum(n, st.error ? 0 : st.pad)}</span>
                  <Icon name="x" />
                </GlassButton>
              ))}
              {exNums.length > L.EX_CHIP_LIMIT ? (
                <span className="ex-chip more">+ {exNums.length - L.EX_CHIP_LIMIT}</span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="field-row count-row">
          <label className="field">
            <span className="lbl">抽取人数</span>
            <GlassCard className="stepper" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
              <button type="button" aria-label="减少" onClick={() => bumpCount(-1)}>
                <Icon name="minus" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                aria-label="抽取人数"
                value={cfg.c}
                onChange={(e) => onSetCfg({ c: e.target.value.replace(/[^\d]/g, '') })}
                onKeyDown={enterDraw}
              />
              <button type="button" aria-label="增加" onClick={() => bumpCount(1)}>
                <Icon name="plus" />
              </button>
            </GlassCard>
          </label>
          <GlassCard
            className="toggle-glass"
            tint={cardTint}
            blur={cardBlur}
            optics={SMALL_GLASS}
            style={{ flex: 1, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', padding: '0 12px' }}
          >
            <label className="toggle" style={{ flex: 1 }}>
              <input type="checkbox" checked={!!cfg.u} onChange={(e) => onSetCfg({ u: e.target.checked })} />
              <span className="switch" />
              <span>抽中后移出候选池</span>
            </label>
          </GlassCard>
        </div>

        <div className="stats">
          <GlassCard className="stat" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
            <b className="odo" key={'p' + (st.error ? 'e' : String(st.pool.length))}>{st.error ? '0' : st.pool.length}</b>
            <span>候选人数</span>
          </GlassCard>
          <GlassCard className="stat" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
            <b className="odo" key={'x' + (st.error ? 'e' : String(st.excludedCount))}>{st.error ? '—' : st.excludedCount}</b>
            <span>已排除</span>
          </GlassCard>
          <GlassCard
            className="stat stat-btn"
            optics={SMALL_GLASS}
            role="button"
            tabIndex={0}
            aria-label="查看已抽走的学号"
            onClick={onOpenRemoved}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpenRemoved()
              }
            }}
          >
            <b className="odo" key={'r' + (st.error ? 'e' : String(st.removedCount))}>{st.error ? '—' : st.removedCount}</b>
            <span>已抽走</span>
            <Icon name="arrow-right" className="chev" />
          </GlassCard>
        </div>

        <div className="actions">
          <GlassButton
            material="tinted"
            size="lg"
            tint={0.5}
            data-magnetic=""
            onClick={onDraw}
            disabled={drawDisabled}
            icon={<Icon name="dice" />}
            className="text-white"
            style={{
              flex: 1,
              height: 50,
              borderRadius: 16,
              background: '#2f45d6',
              fontSize: 14.5,
              fontWeight: 600,
              letterSpacing: '.04em',
              gap: 9,
            }}
          >
            开始抽取
          </GlassButton>
          <GlassButton
            size="lg"
            tint={0.22}
            onClick={onResetRound}
            disabled={rolling}
            icon={<Icon name="reset" />}
            style={{
              flex: '0 0 auto',
              height: 50,
              borderRadius: 16,
              padding: '0 16px',
              fontSize: 14.5,
              fontWeight: 600,
              letterSpacing: '.04em',
              gap: 9,
            }}
          >
            重置本轮
          </GlassButton>
        </div>
        <p className={'hint' + (hint.err ? ' err' : '')}>
          <span>{hint.msg}</span>
          {hint.refill ? (
            <MiniBtn
              style={{ height: 24, padding: '0 9px', fontSize: 10.5, borderRadius: 9 }}
              onClick={onRefillPool}
            >
              重置候选池
            </MiniBtn>
          ) : null}
        </p>
        <ScratchZone
          range={() => {
            let a = parseInt(cfg.s, 10)
            let b = parseInt(cfg.e, 10)
            if (!isFinite(a) || !isFinite(b)) {
              a = 1
              b = 50
            }
            if (a > b) {
              const t = a
              a = b
              b = t
            }
            return { min: Math.max(1, a), max: Math.max(1, b) }
          }}
        />
      </GlassCard>
    </div>
  )
}
