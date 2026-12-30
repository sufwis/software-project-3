// 本地存储层：一期单机版，数据全部保存在设备本地（uni storage / H5 localStorage）
// 表结构对齐《数据与接口约定 v0.2》：subjects / responses / scores 三张表 + meta
// 约定：
//   1. 所有记录带 uuid（客户端生成，导入导出靠它去重，幂等）
//   2. 删除用 deleted=1 标记，不物理删除（AC 要求可追溯）
//   3. responses 的 answers 三值状态：answered / na / unanswered，na 绝不存 0 分

const KEY_SUBJECTS = 'ad:subjects'
const KEY_RESPONSES = 'ad:responses'
const KEY_SCORES = 'ad:scores'
const KEY_META = 'ad:meta'

function read(key, fallback) {
  try {
    const v = uni.getStorageSync(key)
    if (!v) return fallback
    return typeof v === 'string' ? JSON.parse(v) : v
  } catch (e) {
    return fallback
  }
}

function write(key, value) {
  uni.setStorageSync(key, JSON.stringify(value))
}

export function uuid() {
  const g = typeof globalThis !== 'undefined' ? globalThis : {}
  if (g.crypto && typeof g.crypto.randomUUID === 'function') return g.crypto.randomUUID()
  const s = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'
  return s.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function nowISO() {
  return new Date().toISOString()
}

/* ------------------------------- subjects ------------------------------- */

// 受试者全局编号：医院前缀 + 4 位序号，例如 BJXW-0007（同一医院代号内顺序编号）
export function nextGlobalId(prefix = 'AD') {
  const site = prefix || getSite()
  const list = listSubjects(true).filter((s) => (s.site || 'AD') === site)
  const n = list.length + 1
  return site + '-' + String(n).padStart(4, '0')
}

export function listSubjects(includeDeleted = false) {
  const list = read(KEY_SUBJECTS, [])
  return includeDeleted ? list : list.filter((s) => !s.deleted)
}

export function getSubject(uuidVal) {
  return listSubjects(true).find((s) => s.uuid === uuidVal) || null
}

export function saveSubject(subject) {
  const list = listSubjects(true)
  const idx = list.findIndex((s) => s.uuid === subject.uuid)
  const record = {
    ...subject,
    site: subject.site || getSite(),
    updated_at: nowISO(),
    deleted: 0
  }
  if (idx >= 0) {
    record.created_at = list[idx].created_at || nowISO()
    list[idx] = record
  } else {
    record.uuid = record.uuid || uuid()
    record.created_at = nowISO()
    list.push(record)
  }
  write(KEY_SUBJECTS, list)
  return record
}

export function removeSubject(uuidVal) {
  const list = listSubjects(true)
  const target = list.find((s) => s.uuid === uuidVal)
  if (!target) return false
  target.deleted = 1
  target.updated_at = nowISO()
  write(KEY_SUBJECTS, list)
  return true
}

/* ------------------------------- responses ------------------------------ */

export function listResponses(subjectUuid = null) {
  const list = read(KEY_RESPONSES, [])
  const alive = list.filter((r) => !r.deleted)
  return subjectUuid ? alive.filter((r) => r.subject_uuid === subjectUuid) : alive
}

export function getResponse(responseUuid) {
  return read(KEY_RESPONSES, []).find((r) => r.response_uuid === responseUuid) || null
}

// 找某个受试者 + 某张量表的最新答卷（继续填写用）
export function findResponse(subjectUuid, formId) {
  const list = listResponses(subjectUuid).filter((r) => r.form_id === formId)
  if (!list.length) return null
  return list.sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))[0]
}

export function saveResponse(response) {
  const list = read(KEY_RESPONSES, [])
  const idx = list.findIndex((r) => r.response_uuid === response.response_uuid)
  const record = { ...response, updated_at: nowISO(), deleted: 0 }
  if (idx >= 0) list[idx] = record
  else {
    record.response_uuid = record.response_uuid || uuid()
    record.created_at = nowISO()
    list.push(record)
  }
  write(KEY_RESPONSES, list)
  return record
}

export function removeResponse(responseUuid) {
  const list = read(KEY_RESPONSES, [])
  const target = list.find((r) => r.response_uuid === responseUuid)
  if (!target) return false
  target.deleted = 1
  target.updated_at = nowISO()
  write(KEY_RESPONSES, list)
  return true
}

/* -------------------------------- scores -------------------------------- */

export function listScores(subjectUuid = null) {
  const list = read(KEY_SCORES, [])
  const alive = list.filter((s) => !s.deleted)
  return subjectUuid ? alive.filter((s) => s.subject_uuid === subjectUuid) : alive
}

export function getScoreByResponse(responseUuid) {
  return read(KEY_SCORES, []).find((s) => s.response_uuid === responseUuid && !s.deleted) || null
}

// 计分结果按「答卷 + 量表」唯一：重算时替换，不积累重复记录
export function saveScore(score) {
  const list = read(KEY_SCORES, [])
  let idx = list.findIndex((s) => s.score_uuid === score.score_uuid)
  if (idx < 0 && score.response_uuid) {
    idx = list.findIndex((s) => s.response_uuid === score.response_uuid && s.form_id === score.form_id)
  }
  const record = { ...score, deleted: 0 }
  if (idx >= 0) {
    record.score_uuid = list[idx].score_uuid
    list[idx] = record
  } else {
    list.push(record)
  }
  write(KEY_SCORES, list)
  return record
}

/* --------------------------------- meta --------------------------------- */

const DEFAULT_SITE = 'AD'

export function getMeta() {
  return read(KEY_META, { last_export_at: null, last_import_at: null, site: DEFAULT_SITE })
}

export function setMeta(patch) {
  const meta = { ...getMeta(), ...patch }
  write(KEY_META, meta)
  return meta
}

// 医院代号（FR-23 导出文件顶层 site；subjects 按它进对应命名空间）
export function getSite() {
  return getMeta().site || DEFAULT_SITE
}

/* --------------------------- 导入导出（离线合并） --------------------------- */

// 导出：对齐《数据与接口约定 v0.2》——单一 JSON，顶层 site（医院代号）/exported_at，data 内三张表。
// 标记删除（deleted=1）的记录也一起导出，删除操作才能随文件同步到另一台设备（FR-25）。
export function exportBundle() {
  return {
    schema: 'ad-scale-export',
    schema_version: 2,
    site: getSite(),
    exported_at: nowISO(),
    device: uni.getSystemInfoSync ? uni.getSystemInfoSync().platform || 'device' : 'device',
    data: {
      subjects: listSubjects(true).map((s) => ({ ...s, site: s.site || getSite() })),
      responses: read(KEY_RESPONSES, []),
      scores: read(KEY_SCORES, [])
    }
  }
}

// 判断两条记录「内容是否一致」：忽略本地自动维护的时间戳
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
  }
  return JSON.stringify(v === undefined ? null : v)
}

function contentKey(rec) {
  const o = {}
  Object.keys(rec || {}).forEach((k) => {
    if (k !== 'updated_at' && k !== 'created_at') o[k] = rec[k]
  })
  return canon(o)
}

function newerSide(local, incoming) {
  return (incoming.updated_at || '') > (local.updated_at || '') ? 'incoming' : 'local'
}

function readBundleData(bundle, site) {
  if (!bundle || bundle.schema !== 'ad-scale-export') {
    throw new Error('文件不是本系统的导出包（缺少 schema 标识）')
  }
  let data = bundle
  if (bundle.data !== undefined) {
    if (!bundle.data || typeof bundle.data !== 'object' || Array.isArray(bundle.data)) {
      throw new Error('导出文件缺少 data 数据段')
    }
    data = bundle.data
  }
  const out = { subjects: [], responses: [], scores: [] }
  ;['subjects', 'responses', 'scores'].forEach((k) => {
    if (data[k] === undefined) return
    if (!Array.isArray(data[k])) throw new Error('导出文件的 ' + k + ' 不是数组')
    out[k] = data[k]
  })
  out.subjects.forEach((s, i) => {
    if (!s || typeof s !== 'object' || !s.uuid) throw new Error('导出文件第 ' + (i + 1) + ' 个受试者缺少 uuid')
  })
  out.responses.forEach((r, i) => {
    if (!r || typeof r !== 'object' || !r.response_uuid) throw new Error('导出文件第 ' + (i + 1) + ' 份答卷缺少 response_uuid')
  })
  out.scores.forEach((s, i) => {
    if (!s || typeof s !== 'object' || (!s.score_uuid && !s.response_uuid)) {
      throw new Error('导出文件第 ' + (i + 1) + ' 条计分缺少 score_uuid')
    }
  })
  return { data: out, site: bundle.site || site }
}

// 合并规则：按 uuid 判重；不存在新增；内容一致跳过；内容不一致记入冲突列表，不静默覆盖。
// 冲突由页面逐条确认（默认选中 updated_at 较新的一方，FR-24）：
//   页面展示后调用 applyConflictChoices(conflicts, choices) 才真正写入被选中的导入版本。
export function mergeBundle(bundle) {
  const site = getSite()
  const parsed = readBundleData(bundle, site)
  const data = parsed.data
  const stat = { subjects: 0, responses: 0, scores: 0, conflicts: [] }

  // subjects：按医院代号进入对应命名空间（缺少 site 的旧文件用导入方当前 site 补齐）
  const subjects = listSubjects(true)
  const sMap = new Map(subjects.map((s) => [s.uuid, s]))
  data.subjects.forEach((raw) => {
    const incoming = { ...raw, site: raw.site || parsed.site }
    const exist = sMap.get(incoming.uuid)
    if (!exist) {
      const rec = { ...incoming, deleted: incoming.deleted ? 1 : 0 }
      subjects.push(rec)
      sMap.set(rec.uuid, rec)
      stat.subjects++
    } else if (contentKey(exist) === contentKey(incoming)) {
      // 内容一致，跳过
    } else {
      stat.conflicts.push({
        kind: 'subject',
        uuid: incoming.uuid,
        name: incoming.name || exist.name,
        localUpdatedAt: exist.updated_at || '',
        incomingUpdatedAt: incoming.updated_at || '',
        newer: newerSide(exist, incoming),
        local: exist,
        incoming: { ...incoming, deleted: incoming.deleted ? 1 : 0, site: incoming.site || site }
      })
    }
  })
  write(KEY_SUBJECTS, subjects)

  // responses
  const responses = read(KEY_RESPONSES, [])
  const rMap = new Map(responses.map((r) => [r.response_uuid, r]))
  data.responses.forEach((raw) => {
    const incoming = { ...raw, deleted: raw.deleted ? 1 : 0 }
    const exist = rMap.get(incoming.response_uuid)
    if (!exist) {
      responses.push(incoming)
      rMap.set(incoming.response_uuid, incoming)
      stat.responses++
    } else if (contentKey(exist) === contentKey(incoming)) {
      // 内容一致，跳过
    } else {
      stat.conflicts.push({
        kind: 'response',
        uuid: incoming.response_uuid,
        form_id: incoming.form_id,
        subject_uuid: incoming.subject_uuid,
        localUpdatedAt: exist.updated_at || '',
        incomingUpdatedAt: incoming.updated_at || '',
        newer: newerSide(exist, incoming),
        local: exist,
        incoming
      })
    }
  })
  write(KEY_RESPONSES, responses)

  // scores：按 score_uuid 判重；旧计分记录没有 score_uuid 时回退到「答卷 + 量表」唯一
  const scores = read(KEY_SCORES, [])
  data.scores.forEach((raw) => {
    const incoming = { ...raw, deleted: raw.deleted ? 1 : 0 }
    let idx = incoming.score_uuid ? scores.findIndex((s) => s.score_uuid === incoming.score_uuid) : -1
    if (idx < 0 && incoming.response_uuid) {
      idx = scores.findIndex((s) => s.response_uuid === incoming.response_uuid && s.form_id === incoming.form_id)
    }
    if (idx < 0) {
      scores.push(incoming)
      stat.scores++
    } else {
      const exist = scores[idx]
      if (contentKey(exist) !== contentKey(incoming)) {
        stat.conflicts.push({
          kind: 'score',
          uuid: incoming.score_uuid || exist.score_uuid,
          form_id: incoming.form_id,
          subject_uuid: incoming.subject_uuid,
          localUpdatedAt: exist.updated_at || exist.computed_at || '',
          incomingUpdatedAt: incoming.updated_at || incoming.computed_at || '',
          newer: newerSide(
            { updated_at: exist.updated_at || exist.computed_at },
            { updated_at: incoming.updated_at || incoming.computed_at }
          ),
          local: exist,
          incoming
        })
      }
    }
  })
  write(KEY_SCORES, scores)

  setMeta({ last_import_at: nowISO() })
  return stat
}

// 逐条确认冲突：choices[i] 为 'incoming'（采用导入版本）或 'local'（保留本地版本）
export function applyConflictChoices(conflicts, choices) {
  const result = { subjects: 0, responses: 0, scores: 0, kept: 0 }
  if (!Array.isArray(conflicts) || !conflicts.length) return result

  const subjects = listSubjects(true)
  const responses = read(KEY_RESPONSES, [])
  const scores = read(KEY_SCORES, [])
  let sChanged = false
  let rChanged = false
  let cChanged = false

  conflicts.forEach((c, i) => {
    if (!c || !c.incoming) return
    if (choices[i] !== 'incoming') {
      result.kept++
      return
    }
    const inc = c.incoming
    if (c.kind === 'subject') {
      const idx = subjects.findIndex((s) => s.uuid === inc.uuid)
      if (idx >= 0) subjects[idx] = { ...inc }
      else subjects.push({ ...inc })
      sChanged = true
      result.subjects++
    } else if (c.kind === 'response') {
      const idx = responses.findIndex((r) => r.response_uuid === inc.response_uuid)
      if (idx >= 0) responses[idx] = { ...inc }
      else responses.push({ ...inc })
      rChanged = true
      result.responses++
    } else if (c.kind === 'score') {
      let idx = inc.score_uuid ? scores.findIndex((s) => s.score_uuid === inc.score_uuid) : -1
      if (idx < 0) idx = scores.findIndex((s) => s.response_uuid === inc.response_uuid && s.form_id === inc.form_id)
      if (idx >= 0) scores[idx] = { ...inc }
      else scores.push({ ...inc })
      cChanged = true
      result.scores++
    }
  })

  if (sChanged) write(KEY_SUBJECTS, subjects)
  if (rChanged) write(KEY_RESPONSES, responses)
  if (cChanged) write(KEY_SCORES, scores)
  setMeta({ last_import_at: nowISO() })
  return result
}

export function clearAll() {
  const site = getSite()
  write(KEY_SUBJECTS, [])
  write(KEY_RESPONSES, [])
  write(KEY_SCORES, [])
  write(KEY_META, { last_export_at: null, last_import_at: null, site })
}

/* ------------------------------- 演示数据 ------------------------------- */

export function ensureSeeded() {
  if (listSubjects(true).length > 0) return
  const site = getSite()
  const demo = [
    { name: '张建国', gender: '男', age: 68, edu_years: 9, edu_level: '中学', note: '社区筛查' },
    { name: '李秀兰', gender: '女', age: 74, edu_years: 3, edu_level: '小学', note: '记忆门诊' },
    { name: '王德明', gender: '男', age: 79, edu_years: 0, edu_level: '文盲', note: '家属陪同' }
  ]
  demo.forEach((d, i) => {
    saveSubject({ ...d, site, uuid: uuid(), global_id: site + '-' + String(i + 1).padStart(4, '0') })
  })
}

// 演示用答卷：只在明确调用时写入（导入页的「重置」会调用），让列表与统计页不是空的
export function seedSampleResponses(scoreFn) {
  const subjects = listSubjects()
  if (!subjects.length || listResponses().length > 0) return

  const zhang = subjects.find((s) => s.name === '张建国')
  const li = subjects.find((s) => s.name === '李秀兰')

  // 张建国：SCD-Q9 有一定的记忆主诉（7/9）
  if (zhang) {
    const answers = [
      { item_id: 'q1', state: 'answered', value: '是' },
      { item_id: 'q2', state: 'answered', value: '是' },
      { item_id: 'q3', state: 'answered', value: '是' },
      { item_id: 'q4', state: 'answered', value: '经常' },
      { item_id: 'q5', state: 'answered', value: '偶尔' },
      { item_id: 'q6', state: 'answered', value: '是' },
      { item_id: 'q7', state: 'answered', value: '偶尔' },
      { item_id: 'q8', state: 'answered', value: '是' },
      { item_id: 'q9', state: 'answered', value: '是' }
    ]
    const rec = saveResponse({
      response_uuid: uuid(),
      subject_uuid: zhang.uuid,
      form_id: 'scd_q9',
      form_version: 1,
      scoring_version: 1,
      respondent_type: 'self',
      answers,
      status: 'submitted'
    })
    if (typeof scoreFn === 'function') scoreFn(rec, zhang)
  }

  // 李秀兰：MMSE 24/30（小学教育，节点 20）
  if (li) {
    const wrong = ['ori_weekday', 'calc_79', 'calc_65', 'rec_tree', 'cmd_lap', 'draw_pentagons']
    const ids = [
      'ori_year', 'ori_season', 'ori_month', 'ori_day', 'ori_weekday',
      'ori_city', 'ori_district', 'ori_street', 'ori_floor', 'ori_place',
      'mem_ball', 'mem_flag', 'mem_tree',
      'calc_93', 'calc_86', 'calc_79', 'calc_72', 'calc_65',
      'rec_ball', 'rec_flag', 'rec_tree',
      'naming_watch', 'naming_pencil', 'repeat_sentence', 'read_close_eyes',
      'cmd_paper', 'cmd_fold', 'cmd_lap',
      'write_sentence', 'draw_pentagons'
    ]
    const answers = ids.map((id) => ({
      item_id: id,
      state: 'answered',
      value: wrong.indexOf(id) >= 0 ? '错误' : '正确'
    }))
    const rec = saveResponse({
      response_uuid: uuid(),
      subject_uuid: li.uuid,
      form_id: 'mmse',
      form_version: 1,
      scoring_version: 1,
      respondent_type: 'clinician',
      answers,
      status: 'submitted'
    })
    if (typeof scoreFn === 'function') scoreFn(rec, li)
  }

  // 王德明：CDR 三卷（受试者访谈 / 知情者访谈 / 医生六域评分），演示多卷合并计分
  const wang = subjects.find((s) => s.name === '王德明')
  if (wang) {
    const push = (formId, answers, respondent) =>
      saveResponse({
        response_uuid: uuid(),
        subject_uuid: wang.uuid,
        form_id: formId,
        form_version: 1,
        scoring_version: 1,
        respondent_type: respondent,
        answers,
        status: 'submitted'
      })

    // 受试者访谈卷：只留前几条关键作答，其余保持未答（访谈记录卷不要求填满）
    push(
      'cdr_patient',
      [
        { item_id: 'a1_1', state: 'answered', value: '是' },
        { item_id: 'a1_2', state: 'answered', value: '记得上周买菜、孙女来访两件事' }
      ],
      'self'
    )

    // 知情者访谈卷：同样只留示范性作答
    push(
      'cdr_informant',
      [
        { item_id: 'b1_1', state: 'answered', value: '是' },
        { item_id: 'b1_1a', state: 'answered', value: '是' },
        { item_id: 'b1_2', state: 'answered', value: '有时' }
      ],
      'informant'
    )

    // 医生评分卷：六域全填。记忆（主项 M）=1，且定向、判断也为 1 → 满足「≥3 个次要项与 M 相同」，
    // global CDR = 1；SB = 1+1+1+0.5+0.5+0 = 4.0
    const rating = [
      { item_id: 'mem', value: '1 轻度' },
      { item_id: 'ori', value: '1 轻度' },
      { item_id: 'jud', value: '1 轻度' },
      { item_id: 'soc', value: '0.5 可疑' },
      { item_id: 'hom', value: '0.5 可疑' },
      { item_id: 'self', value: '0 健康' }
    ].map((x) => ({ item_id: x.item_id, state: 'answered', value: x.value }))
    const rec3 = push('cdr_rating', rating, 'clinician')
    if (typeof scoreFn === 'function') scoreFn(rec3, wang)
  }
}
