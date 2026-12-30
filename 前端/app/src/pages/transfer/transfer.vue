<template>
  <view class="page">
    <view class="card">
      <view class="card-title">本机数据</view>
      <view class="stat-row">
        <view class="stat">
          <text class="stat-num">{{ counts.subjects }}</text>
          <text class="t-xs">受试者</text>
        </view>
        <view class="stat">
          <text class="stat-num">{{ counts.responses }}</text>
          <text class="t-xs">答卷</text>
        </view>
        <view class="stat">
          <text class="stat-num">{{ counts.scores }}</text>
          <text class="t-xs">计分结果</text>
        </view>
      </view>
      <view class="divider"></view>
      <view class="field" @click="editSite">
        <text class="k">医院代号</text>
        <text class="v t-sm">{{ meta.site || 'AD' }}<text class="edit-link"> 修改</text></text>
      </view>
      <view class="field">
        <text class="k">上次导出</text>
        <text class="v t-sm">{{ meta.last_export_at ? fmtTime(meta.last_export_at) : '从未导出' }}</text>
      </view>
      <view class="field">
        <text class="k">上次导入</text>
        <text class="v t-sm">{{ meta.last_import_at ? fmtTime(meta.last_import_at) : '从未导入' }}</text>
      </view>
    </view>

    <!-- 导出 -->
    <view class="card">
      <view class="card-title">导出</view>
      <view class="desc">
        导出为一个 JSON 文件：顶层带医院代号 site 与导出时间 exported_at，data 内是受试者、答卷与计分三个数组。文件名带医院代号和日期，可直接发给汇总人合并。
      </view>
      <button class="btn primary block mt" @click="doExport">导出全部数据</button>
      <view v-if="lastFile" class="file-info">
        <text class="t-xs">已生成：</text>
        <text class="t-xs t-mono file-name">{{ lastFile.name }}</text>
        <text class="t-xs">{{ lastFile.sizeText }}</text>
      </view>
    </view>

    <!-- 导入 -->
    <view class="card">
      <view class="card-title">导入合并</view>
      <view class="desc">
        选择别人发来的导出文件。按 uuid 判重：本地没有就新增，内容一致跳过；内容不一致列为冲突，由你逐条确认（默认保留较新版本），不会静默覆盖。
      </view>
      <button class="btn ghost block mt" @click="pickFile">选择文件导入</button>
      <view v-if="importResult" class="import-result">
        <view class="row between">
          <text class="t-sm">新增受试者</text>
          <text class="t-md">{{ importResult.subjects }}</text>
        </view>
        <view class="row between">
          <text class="t-sm">新增答卷</text>
          <text class="t-md">{{ importResult.responses }}</text>
        </view>
        <view class="row between">
          <text class="t-sm">新增计分</text>
          <text class="t-md">{{ importResult.scores }}</text>
        </view>
        <view v-if="importResult.conflicts.length" class="conflict">
          <view class="t-sm conflict-title">发现 {{ importResult.conflicts.length }} 条冲突，请逐条确认（默认保留较新版本）</view>
          <view v-for="(c, i) in importResult.conflicts" :key="c.kind + c.uuid + '-' + i" class="conflict-item">
            <view class="conflict-head">
              <text class="t-sm">{{ conflictLabel(c) }}</text>
              <text class="tag" :class="conflictChoices[i] === 'incoming' ? 'warn' : 'gray'">{{ conflictChoices[i] === 'incoming' ? '采用导入' : '保留本地' }}</text>
            </view>
            <view class="conflict-times t-xs">
              <text>本地 {{ fmtTime(c.localUpdatedAt) || '无更新时间' }}</text>
              <text>导入 {{ fmtTime(c.incomingUpdatedAt) || '无更新时间' }}</text>
            </view>
            <view class="conflict-pick">
              <view class="pick-btn" :class="{ on: conflictChoices[i] === 'local' }" @click="chooseConflict(i, 'local')">保留本地</view>
              <view class="pick-btn" :class="{ on: conflictChoices[i] === 'incoming' }" @click="chooseConflict(i, 'incoming')">采用导入</view>
            </view>
          </view>
          <view class="t-xs conflict-tip">默认按 updated_at 较新的一方预选，可逐条改选。</view>
          <button class="btn primary block mt" @click="confirmConflicts">确认合并（{{ incomingCount }} 条采用导入）</button>
        </view>
        <view v-if="confirmSummary" class="t-xs confirm-summary">{{ confirmSummary }}</view>
      </view>
    </view>

    <!-- 危险操作 -->
    <view class="card">
      <view class="card-title">清空本机数据</view>
      <view class="desc">演示用。清空后本机的受试者、答卷、计分全部删除，不可恢复。</view>
      <button class="btn danger block mt" @click="doClear">清空并重新写入演示数据</button>
    </view>

    <view class="note">
      一期是单机版：数据只在本设备，多医院之间靠这个页面导出文件后人工合并，没有服务器。
    </view>
  </view>
</template>

<script>
import { exportBundle, mergeBundle, applyConflictChoices, getMeta, setMeta, clearAll, ensureSeeded, listSubjects, listResponses, listScores, nowISO } from '../../store/db.js'
import { getSchema } from '../../lib/scoring.js'

export default {
  data() {
    return {
      counts: { subjects: 0, responses: 0, scores: 0 },
      meta: { last_export_at: null, last_import_at: null, site: 'AD' },
      lastFile: null,
      importResult: null,
      conflictChoices: [],
      confirmSummary: ''
    }
  },
  computed: {
    incomingCount() {
      return this.conflictChoices.filter((c) => c === 'incoming').length
    }
  },
  onShow() {
    this.refresh()
  },
  methods: {
    refresh() {
      this.counts = {
        subjects: listSubjects().length,
        responses: listResponses().length,
        scores: listScores().length
      }
      this.meta = getMeta()
    },
    fmtTime(iso) {
      return (iso || '').slice(0, 16).replace('T', ' ')
    },
    editSite() {
      uni.showModal({
        title: '医院代号',
        editable: true,
        placeholderText: '当前 ' + (this.meta.site || 'AD') + '，输入新代号',
        success: (res) => {
          if (!res.confirm) return
          const v = (res.content || '').trim().toUpperCase()
          if (!v) return
          if (!/^[A-Z0-9_-]{1,12}$/.test(v)) {
            uni.showToast({ title: '医院代号为 1-12 位字母数字', icon: 'none' })
            return
          }
          setMeta({ site: v })
          this.refresh()
          uni.showToast({ title: '医院代号已保存', icon: 'none' })
        }
      })
    },
    bundleFileName() {
      const d = new Date()
      const p = (n) => String(n).padStart(2, '0')
      const stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes())
      return (this.meta.site || 'AD') + '_AD量表_导出_' + stamp + '.json'
    },
    conflictLabel(c) {
      const kind = c.kind === 'subject' ? '受试者' : c.kind === 'response' ? '答卷' : '计分'
      if (c.kind === 'subject') return kind + ' · ' + (c.name || c.uuid)
      const form = this.formName(c.form_id)
      const subject = this.subjectName(c.kind === 'score' ? c.local && c.local.subject_uuid : c.subject_uuid)
      return kind + ' · ' + form + (subject ? ' · ' + subject : '')
    },
    formName(formId) {
      try {
        return getSchema(formId).name
      } catch (e) {
        return formId || '—'
      }
    },
    subjectName(uuidVal) {
      if (!uuidVal) return ''
      const s = listSubjects(true).find((x) => x.uuid === uuidVal)
      return s ? s.name : ''
    },
    chooseConflict(i, side) {
      this.conflictChoices[i] = side
    },
    confirmConflicts() {
      if (!this.importResult || !this.importResult.conflicts.length) return
      const conflicts = this.importResult.conflicts
      const res = applyConflictChoices(conflicts, this.conflictChoices)
      const total = conflicts.length
      const applied = res.subjects + res.responses + res.scores
      this.confirmSummary = '已确认 ' + total + ' 条冲突：采用导入 ' + applied + ' 条，保留本地 ' + res.kept + ' 条。'
      this.importResult = { ...this.importResult, conflicts: [] }
      this.conflictChoices = []
      this.refresh()
      uni.showToast({ title: '冲突已确认', icon: 'none' })
    },
    jsonErrorLine(text, err) {
      const msg = (err && err.message) || ''
      let m = msg.match(/line (\d+)/i)
      if (m) return Number(m[1])
      m = msg.match(/position (\d+)/i)
      if (!m) return 0
      const pos = Number(m[1])
      if (!Number.isFinite(pos)) return 0
      let line = 1
      for (let i = 0; i < Math.min(pos, text.length); i++) {
        if (text.charCodeAt(i) === 10) line++
      }
      return line
    },
    doExport() {
      const bundle = exportBundle()
      const text = JSON.stringify(bundle, null, 2)
      const name = this.bundleFileName()

      // H5：直接触发浏览器下载
      if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
        const blob = new Blob([text], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 2000)
        this.lastFile = { name, sizeText: (blob.size / 1024).toFixed(1) + ' KB' }
        setMeta({ last_export_at: nowISO() })
        this.refresh()
        uni.showToast({ title: '已导出', icon: 'none' })
        return
      }

      // App 端：暂用剪贴板兜底，正式版改成 plus.io 写文件
      uni.setClipboardData({
        data: text,
        success: () => {
          this.lastFile = { name, sizeText: '已复制到剪贴板' }
          setMeta({ last_export_at: nowISO() })
          this.refresh()
        }
      })
    },
    pickFile() {
      // H5：动态插一个 input[type=file]
      if (typeof document !== 'undefined') {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = '.json,application/json'
        input.onchange = () => {
          const file = input.files && input.files[0]
          if (!file) return
          const reader = new FileReader()
          reader.onload = () => this.handleImportText(String(reader.result || ''), file.name)
          reader.readAsText(file, 'utf-8')
        }
        input.click()
        return
      }
      uni.showModal({
        title: 'App 端暂未接入文件选择',
        content: '当前原型在浏览器（H5）里演示导入；App 端需要用 plus.io 打开系统文件选择器，下一版补上。',
        showCancel: false
      })
    },
    handleImportText(text, fileName) {
      let bundle = null
      try {
        bundle = JSON.parse(text)
      } catch (e) {
        const line = this.jsonErrorLine(text, e)
        uni.showModal({
          title: '文件无法解析',
          content: '不是合法的 JSON 文件' + (line ? '（第 ' + line + ' 行格式错误）' : '') + '，整个文件已拒绝导入。',
          showCancel: false
        })
        return
      }
      try {
        const stat = mergeBundle(bundle)
        this.importResult = stat
        this.conflictChoices = stat.conflicts.map((c) => (c.newer === 'incoming' ? 'incoming' : 'local'))
        this.confirmSummary = ''
        this.refresh()
        uni.showModal({
          title: '导入完成',
          content:
            '来自 ' + fileName + '\n新增受试者 ' + stat.subjects + ' 条、答卷 ' + stat.responses + ' 份、计分 ' + stat.scores + ' 条' +
            (stat.conflicts.length ? '\n另有 ' + stat.conflicts.length + ' 条冲突待逐条确认（默认保留较新版本）。' : ''),
          showCancel: false
        })
      } catch (e) {
        uni.showModal({ title: '导入被拒绝', content: e.message || '文件格式不符合约定', showCancel: false })
      }
    },
    doClear() {
      uni.showModal({
        title: '确认清空',
        content: '本机所有受试者与答卷会被删除，只保留三条演示数据。',
        confirmColor: '#B23A2E',
        success: (res) => {
          if (!res.confirm) return
          clearAll()
          ensureSeeded()
          this.importResult = null
          this.conflictChoices = []
          this.confirmSummary = ''
          this.lastFile = null
          this.refresh()
          uni.showToast({ title: '已重置', icon: 'none' })
        }
      })
    }
  }
}
</script>

<style scoped>
.stat-row {
  display: flex;
  gap: 10px;
}
.stat {
  flex: 1;
  background: #f7f8fa;
  border-radius: 10px;
  padding: 12px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.stat-num {
  font-size: 24px;
  font-weight: 700;
  color: var(--c-text);
}
.desc {
  font-size: 14px;
  line-height: 1.7;
  color: var(--c-text-2);
}
.mt {
  margin-top: 12px;
}
.btn.danger {
  border-color: var(--c-danger);
  color: var(--c-danger);
  background: var(--c-danger-bg);
}
.file-info {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.file-name {
  color: var(--c-primary);
  max-width: 100%;
}
.import-result {
  margin-top: 12px;
  border-top: 1px solid var(--c-line-2);
  padding-top: 10px;
}
.import-result .row {
  padding: 6px 0;
}
.conflict {
  margin-top: 8px;
  background: var(--c-warn-bg);
  border-radius: 8px;
  padding: 10px;
}
.conflict-title {
  color: var(--c-warn);
}
.conflict-row {
  margin-top: 4px;
}
.edit-link {
  color: var(--c-primary);
  font-size: 13px;
}
.conflict-item {
  margin-top: 10px;
  background: #fff;
  border: 1px solid var(--c-line-2);
  border-radius: 8px;
  padding: 10px;
}
.conflict-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.conflict-times {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--c-text-3);
}
.conflict-pick {
  margin-top: 8px;
  display: flex;
  gap: 8px;
}
.pick-btn {
  flex: 1;
  min-height: 40px;
  line-height: 40px;
  text-align: center;
  font-size: 14px;
  border-radius: 8px;
  border: 1px solid var(--c-line-strong);
  color: var(--c-text-2);
  background: #fff;
}
.pick-btn.on {
  border-color: var(--c-primary);
  color: var(--c-primary);
  background: var(--c-primary-weak);
  font-weight: 600;
}
.conflict-tip {
  margin-top: 8px;
  color: var(--c-text-3);
}
.confirm-summary {
  display: block;
  margin-top: 8px;
  color: var(--c-ok);
}
.note {
  padding: 4px 18px 20px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--c-text-3);
}
</style>
