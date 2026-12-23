// 录入层校验（FR-11 / 错误码 E2）：数值范围与时间格式，输入时即时提示
//
// 算法组的配置里没有 min / max 字段，范围只写在题干里（如「正确付款方式个数（0-3）」）。
// 不改配置的前提下，前端用一张补充表兜住 8 个数值题和 2 个时间题；
// 表里没列的，再从题干括号里解析「（a-b）」。
// 超出范围 / 格式不对时：显示红色提示，状态不给 answered（不计入已答），提交时拦截。

const RANGES = {
  moca_b: {
    fluency: { min: 0, integer: true }, // 1 分钟内说出的水果个数
    calc_pay: { min: 0, max: 3, integer: true },
    recall_delayed: { min: 0, max: 5, integer: true },
    visuo_count: { min: 0, integer: true },
    att1_errors: { min: 0, integer: true },
    att2_errors: { min: 0, integer: true }
  },
  psqi: {
    q2: { min: 0, max: 1440, integer: true }, // 入睡分钟数
    q4: { min: 0, max: 24, integer: false } // 实际睡眠小时，可小数
  }
}

export function rangeOf(formId, item) {
  const map = RANGES[formId] || {}
  if (map[item.item_id]) return map[item.item_id]
  const m = String(item.text || '').match(/（\s*(\d+(?:\.\d+)?)\s*[-–~]\s*(\d+(?:\.\d+)?)\s*）/)
  if (m) return { min: Number(m[1]), max: Number(m[2]), integer: true }
  return null
}

export function validateNumber(formId, item, raw) {
  const s = String(raw).trim()
  if (s === '') return { ok: true, empty: true }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return { ok: false, message: '请输入数字' }
  const n = Number(s)
  const r = rangeOf(formId, item) || {}
  if (r.integer && !Number.isInteger(n)) return { ok: false, message: '请填整数' }
  if (r.min !== undefined && n < r.min) return { ok: false, message: '数值超出范围：不能小于 ' + r.min }
  if (r.max !== undefined && n > r.max) return { ok: false, message: '数值超出范围：不能大于 ' + r.max }
  return { ok: true, value: s }
}

export function validateTime(raw) {
  const s = String(raw).trim()
  if (s === '') return { ok: true, empty: true }
  const m = s.match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
  if (!m) return { ok: false, message: '请按 时:分 填写，如 22:30' }
  return { ok: true, value: String(m[1]).padStart(2, '0') + ':' + m[2] }
}
