/* 设置区卡片：抽取集管理 / 学号区间 / 排除名单 / 人数与开关 / 统计 / 主操作
   控件全部使用 liquid glass 套件：GlassSelect / GlassInput / GlassButtonGroup /
   Switch / GlassCounter，动效由套件引擎负责 */
import { GlassButton } from '../liquid-glass/glass-button'
import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupText } from '../liquid-glass/glass-button-group'
import { GlassCard } from '../liquid-glass/glass-card'
import { GlassCounter } from '../liquid-glass/glass-counter'
import { GlassInput } from '../liquid-glass/glass-input'
import { GlassSelect } from '../liquid-glass/glass-select'
import { Switch } from '../liquid-glass/controls/Switch'
import { ScratchZone } from '../ScratchZone'
import * as L from '../../legacy/logic'
import { SMALL_GLASS } from './shared'
import { Icon, MiniBtn } from './ui'

export type SettingsPanelProps = {
  cur: L.RollSet
  ordered: L.RollSet[]
  cfg: L.Cfg
  st: L.RollState
  exNums: number[]
  setInfo: string
  cardTint: number
  cardBlur: number
  rolling: boolean
  drawDisabled: boolean
  formMode: 'new' | 'rename' | null
  formName: string
  armedDel: boolean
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
  onRemoveExcluded: (n: number) => void
}

export function SettingsPanel({
  cur,
  ordered,
  cfg,
  st,
  exNums,
  setInfo,
  cardTint,
  cardBlur,
  rolling,
  drawDisabled,
  formMode,
  formName,
  armedDel,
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
            <GlassSelect
              className="set-select"
              label="抽取集"
              options={ordered.map((s) => ({
                value: s.id,
                label: s.name + (s.temp && s.name.indexOf('临时') < 0 ? '（临时）' : ''),
              }))}
              value={cur.id}
              onValueChange={(v) => {
                if (v) onActivate(v)
              }}
            />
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
              <GlassInput
                className="gf-name-input"
                size="sm"
                autoFocus
                maxLength={24}
                placeholder="集名，如 语文课 / 数学课"
                value={formName}
                clearLabel="清空集名"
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
              <MiniBtn onClick={onSubmitSetForm}>{formMode === 'rename' ? '保存' : '创建'}</MiniBtn>
              {formMode !== 'rename' ? <MiniBtn onClick={onCreateTemp}>临时</MiniBtn> : null}
              <MiniBtn square icon="x" label="取消" onClick={onCloseSetForm} />
            </div>
          ) : null}

          <p className="set-info">{setInfo}</p>
        </div>

        <div className="field-row">
          <label className="field">
            <span className="lbl">起始学号</span>
            <GlassInput
              className="w-full"
              size="sm"
              clearable={false}
              inputMode="numeric"
              value={cfg.s}
              placeholder="如 1"
              onChange={(e) => onSetCfg({ s: e.target.value })}
              onKeyDown={enterDraw}
            />
          </label>
          <span className="dash">
            <Icon name="arrow-right" />
          </span>
          <label className="field">
            <span className="lbl">终止学号</span>
            <GlassInput
              className="w-full"
              size="sm"
              clearable={false}
              inputMode="numeric"
              value={cfg.e}
              placeholder="如 52"
              onChange={(e) => onSetCfg({ e: e.target.value })}
              onKeyDown={enterDraw}
            />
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
          <div className="field">
            <span className="lbl">抽取人数</span>
            <GlassButtonGroup size="md" material="clear" tint={cardTint} className="stepper-glass" aria-label="抽取人数">
              <GlassButtonGroupItem onClick={() => bumpCount(-1)} aria-label="减少">
                <Icon name="minus" />
              </GlassButtonGroupItem>
              <GlassButtonGroupText>
                <input
                  type="text"
                  inputMode="numeric"
                  className="step-input"
                  aria-label="抽取人数"
                  value={cfg.c}
                  onChange={(e) => onSetCfg({ c: e.target.value.replace(/[^\d]/g, '') })}
                  onKeyDown={enterDraw}
                />
              </GlassButtonGroupText>
              <GlassButtonGroupItem onClick={() => bumpCount(1)} aria-label="增加">
                <Icon name="plus" />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
          </div>
          <div className="field toggle-wrap">
            <Switch
              checked={!!cfg.u}
              onChange={(v) => onSetCfg({ u: v })}
              label="抽中后移出候选池"
              size="md"
              color="#2f45d6"
            />
          </div>
        </div>

        <div className="stats">
          <GlassCard className="stat" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
            {st.error ? (
              <b className="stat-num">0</b>
            ) : (
              <GlassCounter value={st.pool.length} className="stat-num" />
            )}
            <span>候选人数</span>
          </GlassCard>
          <GlassCard className="stat" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
            {st.error ? (
              <b className="stat-num">—</b>
            ) : (
              <GlassCounter value={st.excludedCount} className="stat-num" />
            )}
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
            {st.error ? (
              <b className="stat-num">—</b>
            ) : (
              <GlassCounter value={st.removedCount} className="stat-num" />
            )}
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
            className="draw-btn text-white"
            style={{ background: '#2f45d6' }}
          >
            开始抽取
          </GlassButton>
          <GlassButton
            size="lg"
            tint={0.22}
            onClick={onResetRound}
            disabled={rolling}
            icon={<Icon name="reset" />}
            className="reset-btn"
          >
            重置本轮
          </GlassButton>
        </div>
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
