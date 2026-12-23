// 访谈跳转（schema.goto）与「跳过（skipped）」状态
//
// 算法组 v0.3 约定（见 算法/schemas/cdr_informant.json 的 note）：
//   goto 表示访谈跳转，被跳过的题前端记为 skipped，不得记为不适用(NA)。
//   skipped 与 na 一样不计分、不计入可评条目数，但要和 na / unanswered 区分开。
//
// 规则只在 cdr_informant 出现：b4_1（仍在工作吗）答「是」跳到 b4_3、答「不适用」跳到 b4_4；
// b4_4（过去骑自行车吗）答「否」跳到 b4_8。跳过的题在录入页不显示，重新改回时自动恢复。

// 按当前作答算一遍：哪些条目标记成 skipped
export function flowOf(schema, answers) {
  const items = (schema && schema.items) || []
  const index = {}
  items.forEach((it, i) => {
    index[it.item_id] = i
  })
  const skipped = new Set()
  let i = 0
  while (i < items.length) {
    const it = items[i]
    let jump = -1
    const a = answers[it.item_id]
    if (it.goto && a && a.state === 'answered') {
      const rule = (it.goto || []).find((g) => g.when === a.value)
      if (rule && index[rule.to] !== undefined && index[rule.to] > i) jump = index[rule.to]
    }
    if (jump > i) {
      for (let j = i + 1; j < jump; j++) skipped.add(items[j].item_id)
      i = jump
    } else {
      i++
    }
  }
  return { skipped }
}

// 把跳转落到 answers 上：
//   进入跳过区的题 → { state: 'skipped', value: null }（原来的作答清掉）
//   重新生效的题 → 从 skipped 退回未答（删除该条记录）
export function applyFlow(schema, answers) {
  const { skipped } = flowOf(schema, answers)
  let changed = false
  const next = { ...answers }
  ;((schema && schema.items) || []).forEach((it) => {
    const a = next[it.item_id]
    if (skipped.has(it.item_id)) {
      if (!a || a.state !== 'skipped') {
        next[it.item_id] = { item_id: it.item_id, state: 'skipped', value: null }
        changed = true
      }
    } else if (a && a.state === 'skipped') {
      delete next[it.item_id]
      changed = true
    }
  })
  return { answers: next, skipped, changed }
}
