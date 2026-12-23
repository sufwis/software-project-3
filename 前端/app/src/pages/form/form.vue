<template>
  <view class="page" v-if="schema">
    <!-- 顶部：量表名 + 当前作答人 + 进度 -->
    <view class="head">
      <view class="head-top">
        <text class="tag" :class="roleTagClass">{{ respondentLabel }}</text>
        <text class="head-count">{{ schema.items.length }} 题</text>
      </view>
      <view class="head-tip">{{ respondentTip }}</view>
      <view class="head-prog">
        <view class="bar grow"><i :style="{ width: progress.percent + '%' }"></i></view>
        <text class="head-prog-txt">第 {{ pageIndex + 1 }} / {{ pages.length }} 屏 · 已填 {{ progress.answered + progress.na }} / {{ progress.visible }}<text v-if="progress.skipped"> · 已跳过 {{ progress.skipped }} 题</text></text>
      </view>
      <view v-if="bundleTip" class="bundle-tip">{{ bundleTip }}</view>
      <!-- FR-13：语音输入、外接按键一期只留入口（二期实现）；草稿自动保存状态也放这一行 -->
      <view class="ext-row">
        <view class="ext-btn" @click="placeholder('语音输入')"><text>语音输入</text><text class="ext-soon">二期</text></view>
        <view class="ext-btn" @click="placeholder('外接按键')"><text>外接按键</text><text class="ext-soon">二期</text></view>
        <text v-if="isDraft && savedText" class="autosave">草稿已自动保存 {{ savedText }}</text>
      </view>
    </view>

    <!-- 漏项 / 数值超范围：提交时列在顶部，点一条跳到该题（FR-11） -->
    <view v-if="showProblems && problems.length" class="miss-card">
      <view class="miss-title">还有 {{ problems.length }} 题需要处理，点一条跳到该题：</view>
      <view v-for="p in problems" :key="p.item_id" class="miss-row" @click="jumpTo(p.item_id)">
        <text class="miss-no">第 {{ p.no }} 题</text>
        <text class="miss-text">{{ p.text }}</text>
        <text class="miss-why">{{ p.message }}</text>
      </view>
    </view>

    <!-- 中部：按条目高度自动分屏，2–3 选项横排，一屏 2–5 题 -->
    <view class="items">
      <view v-for="item in pageItems" :key="item.item_id" class="item">
        <view class="stem">
          <text class="stem-no">{{ indexOf(item) }}.</text>
          <text class="stem-text">{{ item.text }}</text>
          <text v-if="!item.required" class="tag gray">选填</text>
        </view>

        <!-- 单选：大按钮，不用原生单选圈（点选目标 ≥48dp） -->
        <view v-if="item.type === 'single'" class="opts" :class="{ h: isRow(item) }">
          <view
            v-for="opt in item.options"
            :key="opt.label"
            class="opt"
            :class="{ on: picked(item) === opt.label, dim: stateOf(item) === 'na' }"
            @click="pick(item, opt.label)"
          >
            <text class="opt-label">{{ opt.label }}</text>
          </view>
        </view>

        <!-- 数值 / 时间题：输入即校验，越界红字提示且不算已答（E2） -->
        <view v-else-if="item.type === 'number' || item.type === 'time'" class="num-block">
          <view class="num-wrap">
            <input
              class="num-input"
              :type="item.type === 'number' ? 'digit' : 'text'"
              :value="textOf(item)"
              :placeholder="item.type === 'number' ? ('请输入数字' + (item.timer_seconds ? '（限时 ' + item.timer_seconds + ' 秒）' : '')) : '如 22:30'"
              placeholder-class="ph"
              @input="onNumber(item, $event)"
            />
            <view v-if="item.timer_seconds" class="timer" @click="toggleTimer(item)">
              <text class="timer-txt" :class="{ red: timerLeft(item) <= 10 && timerRunning[item.item_id] }">
                {{ timerRunning[item.item_id] ? fmt(timerLeft(item)) : '计时' }}
              </text>
            </view>
          </view>
          <view v-if="timerNote(item)" class="timer-note">{{ timerNote(item) }}</view>
          <view v-if="errors[item.item_id]" class="err-tip">{{ errors[item.item_id] }}</view>
        </view>

        <!-- 描述类条目不参与计分，只记录 -->
        <view v-else-if="item.type === 'text_note'" class="note-wrap">
          <textarea
            class="note-input"
            :value="valueOf(item)"
            placeholder="记录访谈内容（不参与计分）"
            placeholder-class="ph"
            auto-height
            @input="onText(item, $event)"
          />
        </view>

        <!-- 不适用：独立按钮，点击后整题变灰 -->
        <view
          v-if="item.allow_na"
          class="na-btn"
          :class="{ on: stateOf(item) === 'na' }"
          @click="toggleNa(item)"
        >
          <text>不适用（该题不适用于本受试者）</text>
        </view>

        <!-- 跳转提示：被跳过的题记为 skipped（不是 NA、不计分），在题目下方说明 -->
        <view v-if="skipHint(item)" class="skip-hint">{{ skipHint(item) }}</view>
      </view>
    </view>

    <!-- 底部：上一屏 / 下一屏 / 提交 -->
    <view class="bottom-bar">
      <button class="btn" @click="prevPage" :disabled="pageIndex === 0">上一屏</button>
      <button
        v-if="pageIndex < totalPages - 1"
        class="btn primary grow"
        @click="nextPage"
      >下一屏</button>
      <button
        v-else
        class="btn primary grow"
        @click="submit"
      >{{ isLastStep ? '提交并查看结果' : '提交本卷，进入下一卷' }}</button>
    </view>
  </view>
</template>

<script>
import { getSubject, saveResponse, findResponse, uuid, nowISO } from '../../store/db.js'
import { getSchema, RESPONDENT_LABEL, RESPONDENT_TIP, toAnswerMap } from '../../lib/scoring.js'
import { applyFlow } from '../../lib/flow.js'
import { validateNumber, validateTime } from '../../lib/validation.js'

const CDR_NEXT = { cdr_patient: 'cdr_informant', cdr_informant: 'cdr_rating', cdr_rating: null }

// 导航栏标题：太长会截断，取「简称 · 卷别」（如 CDR · 医生评分卷），全名在页面顶部显示
function shortName(name) {
  const m = name.match(/（([^）]+)）(.*)$/)
  if (!m) return name
  return m[1] + (m[2] || '')
}

export default {
  data() {
    return {
      subjectUuid: '',
      formId: '',
      bundle: '',
      schema: null,
      subject: null,
      answers: {},
      pageIndex: 0,
      responseUuid: '',
      status: 'draft', // draft：未完成的答卷（FR-14）；submitted：已提交
      done: false, // 已提交后不再自动存草稿
      savedAt: '',
      timerRunning: {},
      timerLeftMap: {},
      timers: {}, // 限时题过程数据：{ item_id: { limit, started_at, spent, ended, ended_at, expired } }
      texts: {}, // 数值 / 时间题的输入原文（校验不通过时仍要显示在输入框里）
      errors: {}, // { item_id: 提示语 }
      showProblems: false
    }
  },
  computed: {
    /* 分屏：按条目“视觉高度权重”累积，避免一屏 4 题时尾题被底栏压住；被跳过的题不出现在屏里 */
    pages() {
      if (!this.schema) return [[]]
      const CAP = 560 // 可用高度约 646px，留 86px 余量吸收字体/机型差异
      const out = []
      let cur = []
      let w = 0
      this.schema.items.forEach((it) => {
        if (this.stateOf(it) === 'skipped') return
        const iw = this.weightOf(it) + 12 // margin-bottom
        if (cur.length && w + iw > CAP + 1e-6) {
          out.push(cur)
          cur = []
          w = 0
        }
        cur.push(it)
        w += iw
        if (w >= CAP - 1e-6) {
          out.push(cur)
          cur = []
          w = 0
        }
      })
      if (cur.length) out.push(cur)
      return out.length ? out : [[]]
    },
    totalPages() {
      return this.pages.length
    },
    pageItems() {
      return this.pages[this.pageIndex] || this.pages[this.pages.length - 1] || []
    },
    progress() {
      const items = this.schema ? this.schema.items : []
      let answered = 0
      let na = 0
      let skipped = 0
      items.forEach((it) => {
        const st = this.stateOf(it)
        if (st === 'answered') answered++
        else if (st === 'na') na++
        else if (st === 'skipped') skipped++
      })
      const total = items.length
      const visible = total - skipped
      return {
        total,
        visible,
        answered,
        na,
        skipped,
        percent: visible ? Math.round(((answered + na) / visible) * 100) : 0
      }
    },
    /* 提交前要处理的条目：必填未答 / 数值超范围（或时间格式不对） */
    problems() {
      if (!this.schema) return []
      const out = []
      this.schema.items.forEach((it, idx) => {
        const err = this.errors[it.item_id]
        if (err) {
          out.push({ item_id: it.item_id, no: idx + 1, text: it.text, message: err })
        } else if (it.required && this.stateOf(it) === 'unanswered') {
          out.push({ item_id: it.item_id, no: idx + 1, text: it.text, message: '未作答' })
        }
      })
      return out
    },
    respondentLabel() {
      if (!this.schema) return ''
      if (this.formId === 'cdr_patient') return '受试者访谈'
      return RESPONDENT_LABEL[this.schema.respondent_type]
    },
    respondentTip() {
      if (!this.schema) return ''
      // CDR 受试者访谈卷虽然是 self 类型，但实际是医生提问、医生勾选，不能照抄自评的提示语
      if (this.formId === 'cdr_patient') return '由医生按访谈提纲提问，答案由医生勾选或记录'
      return RESPONDENT_TIP[this.schema.respondent_type]
    },
    roleTagClass() {
      if (!this.schema) return ''
      return this.schema.respondent_type === 'informant' ? 'warn' : ''
    },
    bundleTip() {
      if (this.bundle !== 'cdr') return ''
      const order = { cdr_patient: '第 1 卷 / 共 3 卷：受试者访谈', cdr_informant: '第 2 卷 / 共 3 卷：知情者访谈（受试者需回避）', cdr_rating: '第 3 卷 / 共 3 卷：医生六域评分' }
      return order[this.formId] || ''
    },
    isLastStep() {
      return this.bundle !== 'cdr' || this.formId === 'cdr_rating'
    },
    isDraft() {
      return this.status === 'draft'
    },
    savedText() {
      if (!this.savedAt) return ''
      const d = new Date(this.savedAt)
      if (isNaN(d.getTime())) return ''
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
    }
  },
  onLoad(query) {
    this.subjectUuid = query.subject
    this.formId = query.form
    this.bundle = query.bundle || ''
    this.subject = getSubject(this.subjectUuid)
    this.schema = getSchema(this.formId)
    uni.setNavigationBarTitle({ title: shortName(this.schema.name) })

    // 继续填写：同一受试者 + 同一量表已有答卷（草稿或已提交）则载入原答案与停留位置
    const exist = findResponse(this.subjectUuid, this.formId)
    if (exist) {
      this.responseUuid = exist.response_uuid
      if (this.bundle === '' && exist.bundle) this.bundle = exist.bundle
      this.answers = toAnswerMap(exist.answers || [])
      this.status = exist.status === 'draft' ? 'draft' : 'submitted'
      this.timers = exist.timers || {}
      this.savedAt = exist.updated_at || ''
      // 旧数据若没按跳转规则标 skipped，这里补算一次
      const flow = applyFlow(this.schema, this.answers)
      if (flow.changed) this.answers = flow.answers
      this.pageIndex = this.clampPage(exist.page_index || 0)
    } else {
      this.responseUuid = uuid()
      this.answers = {}
      this.status = 'draft'
      this.pageIndex = 0
    }
  },
  onHide() {
    this.flushDraft()
  },
  onUnload() {
    this.flushDraft()
  },
  methods: {
    /* 粗估一条题目渲染后的高度（px），用于分屏；误差由 CAP 留白吸收 */
    weightOf(item) {
      let h = 67 // 卡片内边距 + 题干行
      const lines = Math.ceil((item.text || '').length / 18)
      if (lines > 1) h += (lines - 1) * 27
      if (item.type === 'single') {
        const rows = this.isRow(item) ? 1 : (item.options || []).length
        h += rows * 52 + (rows - 1) * 8
      } else if (item.type === 'number' || item.type === 'time') {
        h += 52
      } else if (item.type === 'text_note') {
        h += 100
      } else {
        h += 60
      }
      if (item.timer_seconds) h += 22
      if (item.allow_na) h += 54
      return h
    },
    /* 选项短且不超过 3 个时横排，省一半高度 */
    isRow(item) {
      const opts = item.options || []
      if (!opts.length || opts.length > 3) return false
      const longest = Math.max(...opts.map((o) => (o.label || '').length))
      return longest <= 4
    },
    indexOf(item) {
      return this.schema.items.findIndex((i) => i.item_id === item.item_id) + 1
    },
    stateOf(item) {
      const a = this.answers[item.item_id]
      return a && a.state ? a.state : 'unanswered'
    },
    valueOf(item) {
      const a = this.answers[item.item_id]
      return a && a.value !== undefined && a.value !== null ? a.value : ''
    },
    textOf(item) {
      if (this.texts[item.item_id] !== undefined) return this.texts[item.item_id]
      return this.valueOf(item)
    },
    picked(item) {
      return this.stateOf(item) === 'answered' ? this.valueOf(item) : ''
    },
    setAnswer(item, state, value) {
      this.answers = {
        ...this.answers,
        [item.item_id]: { item_id: item.item_id, state, value: value === undefined ? null : value }
      }
    },
    /* 改答案后按 goto 重算 skipped，并自动存草稿（FR-14） */
    commit(item, state, value) {
      this.setAnswer(item, state, value)
      const flow = applyFlow(this.schema, this.answers)
      if (flow.changed) this.answers = flow.answers
      if (this.pageIndex > this.pages.length - 1) this.pageIndex = Math.max(0, this.pages.length - 1)
      if (this.showProblems) this.showProblems = this.problems.length > 0
      this.scheduleSave()
    },
    pick(item, label) {
      this.commit(item, 'answered', label)
    },
    onNumber(item, e) {
      const raw = e.detail.value
      this.texts = { ...this.texts, [item.item_id]: raw }
      const v = item.type === 'time' ? validateTime(raw) : validateNumber(this.formId, item, raw)
      const errs = { ...this.errors }
      if (v.ok) delete errs[item.item_id]
      else errs[item.item_id] = v.message
      this.errors = errs
      if (!v.ok || v.empty) this.commit(item, 'unanswered', null)
      else this.commit(item, 'answered', v.value)
    },
    /* 描述类条目是自由文本，不做数值范围校验 */
    onText(item, e) {
      const v = e.detail.value
      if (v === '' || v === null || v === undefined) this.commit(item, 'unanswered', null)
      else this.commit(item, 'answered', v)
    },
    toggleNa(item) {
      const errs = { ...this.errors }
      delete errs[item.item_id]
      this.errors = errs
      const texts = { ...this.texts }
      delete texts[item.item_id]
      this.texts = texts
      if (this.stateOf(item) === 'na') {
        this.commit(item, 'unanswered', null)
      } else {
        // NA 绝不存 0 分：value 置空，state 标 na
        this.commit(item, 'na', null)
      }
    },
    /* 限时题：开始 / 手动停止都记过程数据；到 0 秒自动停止并提醒 */
    toggleTimer(item) {
      const id = item.item_id
      const limit = item.timer_seconds
      if (this.timerRunning[id]) {
        this.stopTimer(item, 'manual')
        this.scheduleSave()
        return
      }
      // 同一时间只跑一个计时器
      Object.keys(this.timerRunning).forEach((k) => {
        if (this.timerRunning[k] && k !== id) {
          const other = this.schema.items.find((x) => x.item_id === k)
          if (other) this.stopTimer(other, 'manual')
        }
      })
      this.timerRunning = { ...this.timerRunning, [id]: true }
      this.timerLeftMap = { ...this.timerLeftMap, [id]: limit }
      this.timers = {
        ...this.timers,
        [id]: { limit, started_at: nowISO(), ended_at: '', spent: 0, ended: '', expired: false }
      }
      if (this._timerId) clearInterval(this._timerId)
      this._timerId = setInterval(() => {
        const left = (this.timerLeftMap[id] || 0) - 1
        this.timerLeftMap = { ...this.timerLeftMap, [id]: left }
        const t = { ...(this.timers[id] || {}), limit, spent: Math.max(0, limit - left) }
        this.timers = { ...this.timers, [id]: t }
        if (left <= 0) {
          clearInterval(this._timerId)
          this._timerId = null
          this.timerRunning = { ...this.timerRunning, [id]: false }
          this.timers = { ...this.timers, [id]: { ...t, expired: true, ended: 'expired', ended_at: nowISO() } }
          uni.showToast({ title: '时间到，已自动停止计时', icon: 'none' })
          this.scheduleSave()
        }
      }, 1000)
      this.scheduleSave()
    },
    stopTimer(item, ended) {
      const id = item.item_id
      const limit = item.timer_seconds
      const left = this.timerLeftMap[id] === undefined ? limit : this.timerLeftMap[id]
      if (this._timerId) {
        clearInterval(this._timerId)
        this._timerId = null
      }
      this.timerRunning = { ...this.timerRunning, [id]: false }
      const prev = this.timers[id] || {}
      this.timers = {
        ...this.timers,
        [id]: { ...prev, limit, spent: Math.max(0, limit - left), ended: ended || 'manual', ended_at: nowISO(), expired: false }
      }
    },
    timerLeft(item) {
      const v = this.timerLeftMap[item.item_id]
      return v === undefined ? item.timer_seconds : v
    },
    timerNote(item) {
      const t = this.timers[item.item_id]
      if (!t) return ''
      if (!t.ended) return '计时中…'
      return '用时 ' + t.spent + ' 秒（' + (t.ended === 'expired' ? '到时自动停止' : '手动停止') + '，已记录过程数据）'
    },
    fmt(sec) {
      const s = Math.max(0, sec)
      const m = Math.floor(s / 60)
      const r = s % 60
      return m + ':' + String(r).padStart(2, '0')
    },
    /* 跳转规则说明（FR-6 / FR-7）：只对带 goto 的题生效 */
    skipHint(item) {
      if (!this.schema || !item.goto) return ''
      const a = this.answers[item.item_id]
      if (!a || a.state !== 'answered') return ''
      const rule = (item.goto || []).find((g) => g.when === a.value)
      if (!rule) return ''
      const items = this.schema.items
      const from = items.findIndex((x) => x.item_id === item.item_id)
      const to = items.findIndex((x) => x.item_id === rule.to)
      if (to <= from + 1) return ''
      const start = from + 2
      const end = to
      const range = start === end ? '第 ' + start + ' 题' : '第 ' + start + '–' + end + ' 题'
      return '按跳转规则：答「' + a.value + '」，跳过' + range + '（记为 skipped，不计分）'
    },
    clampPage(i) {
      const n = this.pages.length
      const v = Number(i) || 0
      if (v < 0) return 0
      if (v > n - 1) return Math.max(0, n - 1)
      return v
    },
    jumpTo(itemId) {
      const target = this.pages.findIndex((pg) => pg.some((it) => it.item_id === itemId))
      this.pageIndex = target < 0 ? 0 : target
      uni.pageScrollTo({ scrollTop: 0, duration: 0 })
    },
    prevPage() {
      if (this.pageIndex > 0) {
        this.pageIndex--
        uni.pageScrollTo({ scrollTop: 0, duration: 0 })
        this.scheduleSave()
      }
    },
    nextPage() {
      // 本屏校验（E1 / E2）：必填未答、数值超范围都不能过
      const bad = this.pageItems.filter((it) => this.errors[it.item_id] || (it.required && this.stateOf(it) === 'unanswered'))
      if (bad.length) {
        uni.showToast({ title: '本屏还有 ' + bad.length + ' 题需要处理', icon: 'none' })
        return
      }
      if (this.pageIndex < this.totalPages - 1) {
        this.pageIndex++
        uni.pageScrollTo({ scrollTop: 0, duration: 0 })
        this.scheduleSave()
      }
    },
    placeholder(name) {
      uni.showToast({ title: name + '为二期功能，一期仅保留入口', icon: 'none' })
    },
    /* ------- 草稿自动保存（FR-14）：status=draft，之后从列表/档案点进来继续填 ------- */
    buildRecord(status) {
      const answerArray = Object.keys(this.answers).map((k) => this.answers[k])
      return {
        response_uuid: this.responseUuid,
        subject_uuid: this.subjectUuid,
        form_id: this.formId,
        form_version: this.schema.version,
        scoring_version: this.schema.scoring ? this.schema.scoring.version : this.schema.version,
        respondent_type: this.schema.respondent_type,
        answers: answerArray,
        timers: this.timers,
        bundle: this.bundle || '',
        status,
        page_index: this.pageIndex,
        updated_at: nowISO()
      }
    },
    scheduleSave() {
      // 只有草稿（未提交）才自动存；已提交的答卷点「修改作答」进来，改完点提交才落库
      if (this.done || this.status !== 'draft') return
      if (this._saveTimer) clearTimeout(this._saveTimer)
      this._saveTimer = setTimeout(() => {
        this._saveTimer = null
        this.saveDraft()
      }, 400)
    },
    saveDraft() {
      if (this.done || this.status !== 'draft') return
      // 空白卷不落库，避免列表里出现一条什么都没填的草稿
      const hasAny = Object.keys(this.answers).some((k) => {
        const a = this.answers[k]
        return a && a.state && a.state !== 'skipped' && a.state !== 'unanswered'
      })
      const hasTimer = Object.keys(this.timers).length > 0
      if (!hasAny && !hasTimer && this.status === 'draft') return
      const rec = this.buildRecord(this.status)
      saveResponse(rec)
      this.savedAt = rec.updated_at
    },
    flushDraft() {
      if (this.done) return
      if (this._saveTimer) {
        clearTimeout(this._saveTimer)
        this._saveTimer = null
      }
      // 离开页面时把正在跑的计时器停掉并记下已用时
      Object.keys(this.timerRunning).forEach((k) => {
        if (this.timerRunning[k]) {
          const it = this.schema.items.find((x) => x.item_id === k)
          if (it) this.stopTimer(it, 'manual')
        }
      })
      this.saveDraft()
    },
    submit() {
      if (this._saveTimer) {
        clearTimeout(this._saveTimer)
        this._saveTimer = null
      }
      const probs = this.problems
      if (probs.length) {
        this.showProblems = true
        this.jumpTo(probs[0].item_id)
        uni.showModal({
          title: '还有 ' + probs.length + ' 题需要处理',
          content: '已在页面顶部列出未完成条目（未答 / 数值超范围），点其中一条可直接定位到该题。',
          showCancel: false
        })
        return
      }
      this.showProblems = false
      // 停掉正在跑的计时器并记下用时
      Object.keys(this.timerRunning).forEach((k) => {
        if (this.timerRunning[k]) {
          const it = this.schema.items.find((x) => x.item_id === k)
          if (it) this.stopTimer(it, 'manual')
        }
      })
      this.status = 'submitted'
      const rec = this.buildRecord('submitted')
      saveResponse(rec)
      this.done = true

      // CDR 三卷连做
      if (this.bundle === 'cdr' && CDR_NEXT[this.formId]) {
        uni.redirectTo({
          url: '/pages/form/form?subject=' + this.subjectUuid + '&form=' + CDR_NEXT[this.formId] + '&bundle=cdr'
        })
        return
      }

      // CDR 最后一卷：把三卷一起交给结果页做合并计分
      uni.redirectTo({
        url: '/pages/result/result?response=' + rec.response_uuid + (this.bundle === 'cdr' ? '&cdr=1&subject=' + this.subjectUuid : '')
      })
    }
  }
}
</script>

<style scoped>
.head {
  background: #fff;
  padding: 12px 14px 14px;
  border-bottom: 1px solid var(--c-line);
}
.head-top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.head-count {
  margin-left: auto;
  font-size: 14px;
  color: var(--c-text-3);
}
.head-tip {
  margin-top: 6px;
  font-size: 14px;
  color: var(--c-warn);
}
.head-prog {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.head-prog-txt {
  font-size: 13px;
  color: var(--c-text-3);
  width: 210px;
  text-align: right;
}
.bundle-tip {
  margin-top: 8px;
  font-size: 13px;
  color: var(--c-primary);
  background: var(--c-primary-weak);
  border-radius: 6px;
  padding: 6px 8px;
}
.ext-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}
.ext-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 10px;
  border: 1px dashed var(--c-line-strong);
  border-radius: 8px;
  font-size: 13px;
  color: var(--c-text-2);
  background: #fafbfc;
}
.ext-soon {
  font-size: 11px;
  color: var(--c-text-3);
  background: #eef0f3;
  border-radius: 4px;
  padding: 0 4px;
}
.autosave {
  margin-left: auto;
  font-size: 12px;
  color: var(--c-ok);
}

.miss-card {
  margin: 10px 14px 0;
  background: var(--c-danger-bg);
  border: 1px solid #f0c9c3;
  border-radius: 12px;
  padding: 12px;
}
.miss-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--c-danger);
  margin-bottom: 8px;
}
.miss-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 7px 0;
  border-top: 1px dashed #edc7c1;
}
.miss-no {
  font-size: 14px;
  font-weight: 600;
  color: var(--c-danger);
  flex-shrink: 0;
}
.miss-text {
  flex: 1;
  font-size: 14px;
  color: var(--c-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.miss-why {
  font-size: 13px;
  color: var(--c-danger);
  flex-shrink: 0;
}

.items {
  padding: 10px 14px 0;
}
.item {
  background: #fff;
  border-radius: 12px;
  padding: 14px;
  margin-bottom: 12px;
}
.stem {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-bottom: 12px;
}
.stem-no {
  font-size: 16px;
  font-weight: 600;
  color: var(--c-primary);
  padding-top: 2px;
  width: 26px;
  flex-shrink: 0;
}
.stem-text {
  flex: 1;
  font-size: 18px;
  line-height: 1.5;
  color: var(--c-text);
}

.opts {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
/* 短选项横排（是/否/正确/错误） */
.opts.h {
  flex-direction: row;
}
.opts.h .opt {
  flex: 1;
  justify-content: center;
}
.opt {
  min-height: 52px;
  display: flex;
  align-items: center;
  padding: 8px 14px;
  border: 1.5px solid var(--c-line);
  border-radius: 10px;
  background: #fff;
}
.opt.on {
  border-color: var(--c-primary);
  background: var(--c-primary-weak);
}
.opt.on .opt-label {
  color: var(--c-primary);
  font-weight: 600;
}
.opt.dim {
  opacity: 0.4;
}
.opt-label {
  font-size: 17px;
  line-height: 1.4;
  color: var(--c-text);
}

.num-wrap {
  display: flex;
  gap: 10px;
  align-items: center;
}
.num-input {
  flex: 1;
  height: 52px;
  border: 1.5px solid var(--c-line);
  border-radius: 10px;
  padding: 0 14px;
  font-size: 19px;
}
.err-tip {
  margin-top: 8px;
  font-size: 14px;
  color: var(--c-danger);
  line-height: 1.5;
}
.timer-note {
  margin-top: 6px;
  font-size: 13px;
  color: var(--c-text-3);
}
.timer {
  width: 92px;
  height: 52px;
  border: 1.5px solid var(--c-primary);
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.timer-txt {
  font-size: 17px;
  color: var(--c-primary);
  font-family: 'Cascadia Mono', Consolas, monospace;
}
.timer-txt.red {
  color: var(--c-danger);
  font-weight: 700;
}

.note-wrap {
  border: 1.5px dashed var(--c-line-strong);
  border-radius: 10px;
  padding: 10px;
}
.note-input {
  width: 100%;
  min-height: 66px;
  font-size: 17px;
  line-height: 1.5;
}

.na-btn {
  margin-top: 10px;
  height: 44px;
  border-radius: 8px;
  background: var(--c-na-bg);
  display: flex;
  align-items: center;
  justify-content: center;
}
.na-btn text {
  font-size: 15px;
  color: var(--c-na);
}
.na-btn.on {
  background: #dfe3e8;
  border: 1.5px solid #b7bfc8;
}
.na-btn.on text {
  color: #4c545d;
  font-weight: 600;
}
.skip-hint {
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--c-primary);
  background: var(--c-primary-weak);
  border-radius: 8px;
  padding: 7px 9px;
}
.ph {
  color: var(--c-text-3);
  font-size: 16px;
}
</style>
