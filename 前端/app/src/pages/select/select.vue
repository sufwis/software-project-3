<template>
  <view class="page">
    <view class="who">
      <text class="who-name">{{ subject ? subject.name : '' }}</text>
      <text class="t-sm">{{ subject ? eduLine : '' }}</text>
    </view>

    <view v-for="group in groups" :key="group.key" class="card">
      <view class="card-title">
        {{ group.label }}
        <text class="sub">{{ group.sub }}</text>
      </view>

      <view
        v-for="f in group.items"
        :key="f.form_id"
        class="form-item"
        @click="startForm(f)"
      >
        <view class="grow">
          <view class="row wrap name-row">
            <text class="form-name">{{ f.name }}</text>
            <text class="tag" v-if="f.has_na">含不适用</text>
            <text class="tag warn" v-if="f.has_timer">限时</text>
            <text class="tag warn" v-if="draftMap[f.form_id]">草稿</text>
          </view>
          <view class="t-xs form-meta">
            {{ f.item_count }} 题 · 配置 v{{ f.version }}
            <text v-if="draftMap[f.form_id]"> · 有未完成的草稿，点开继续填</text>
            <text v-else-if="doneMap[f.form_id]"> · 已完成 <text class="done">{{ doneMap[f.form_id] }}</text></text>
          </view>
        </view>
        <text class="arrow">{{ draftMap[f.form_id] ? '续填' : (doneMap[f.form_id] ? '继续' : '开始') }} ›</text>
      </view>
    </view>

    <view class="note">
      CDR 是三卷合并计分：受试者访谈卷 + 知情者访谈卷 → 医生评分卷出分。点 CDR 会依次走完三卷。
    </view>
  </view>
</template>

<script>
import { listForms, RESPONDENT_LABEL, RESPONDENT_TIP, metricsText, getSchema, score } from '../../lib/scoring.js'
import { getSubject, listResponses, getScoreByResponse } from '../../store/db.js'

export default {
  data() {
    return {
      subjectUuid: '',
      subject: null,
      forms: [],
      responses: []
    }
  },
  computed: {
    groups() {
      const order = ['self', 'informant', 'clinician']
      const labels = {
        self: { label: '患者自评', sub: '设备交给受试者本人' },
        informant: { label: '知情者评定', sub: '受试者需回避' },
        clinician: { label: '医生施测', sub: '评估员操作' }
      }
      return order.map((key) => ({
        key,
        label: labels[key].label,
        sub: labels[key].sub,
        items: this.forms.filter((f) => f.respondent_type === key)
      })).filter((g) => g.items.length)
    },
    eduLine() {
      if (!this.subject) return ''
      const y = this.subject.edu_years
      const lv = this.subject.edu_level
      if (y === null || y === undefined) return '教育未填'
      return '教育 ' + y + ' 年' + (lv ? '（' + lv + '）' : '')
    },
    doneMap() {
      const map = {}
      this.responses.forEach((r) => {
        // 草稿不算已完成（FR-14），只有提交过的才显示分数
        if (r.status === 'draft') return
        try {
          const s = getScoreByResponse(r.response_uuid)
          let text = '访谈记录'
          if (s && s.metrics) text = metricsText(s)
          else {
            const schema = getSchema(r.form_id)
            if (schema.scoring.mode !== 'none') text = metricsText(score(r.form_id, r.answers || [], this.subject))
          }
          map[r.form_id] = text
        } catch (e) {
          map[r.form_id] = '已填'
        }
      })
      return map
    },
    // 草稿（FR-14）：同一受试者 + 同一量表存在 status=draft 的答卷，列表上标「草稿」
    draftMap() {
      const map = {}
      const CDR = ['cdr_patient', 'cdr_informant', 'cdr_rating']
      this.responses.forEach((r) => {
        if (r.status !== 'draft') return
        if (r.form_id === 'cdr_rating') map['cdr_rating'] = true
        else if (CDR.indexOf(r.form_id) >= 0) map['cdr_rating'] = true
        else map[r.form_id] = true
      })
      return map
    }
  },
  onLoad(query) {
    this.subjectUuid = query.subject
  },
  onShow() {
    this.subject = getSubject(this.subjectUuid)
    this.forms = listForms()
    this.responses = listResponses(this.subjectUuid)
  },
  methods: {
    startForm(f) {
      if (f.form_id === 'cdr_rating') {
        uni.navigateTo({ url: '/pages/form/form?subject=' + this.subjectUuid + '&form=cdr_patient&bundle=cdr' })
        return
      }
      uni.navigateTo({ url: '/pages/form/form?subject=' + this.subjectUuid + '&form=' + f.form_id })
    }
  }
}
</script>

<style scoped>
.who {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 14px;
}
.who-name {
  font-size: 20px;
  font-weight: 600;
  color: var(--c-text);
}
.form-item {
  display: flex;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid var(--c-line-2);
}
.form-item:last-child {
  border-bottom: none;
}
.form-name {
  font-size: 18px;
  font-weight: 500;
  color: var(--c-text);
  margin-right: 6px;
}
.form-meta {
  margin-top: 4px;
}
.done {
  color: var(--c-ok);
  font-weight: 600;
}
.arrow {
  font-size: 15px;
  color: var(--c-primary);
  margin-left: 10px;
  flex-shrink: 0;
}
.note {
  margin: 12px 14px 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--c-text-3);
}
</style>
