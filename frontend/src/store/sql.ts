import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface SQLTable {
  name: string
  columns: { name: string; type: string; pk?: boolean; fk?: string }[]
  rowCount: number
}

export interface QueryPlan {
  operation: string
  table?: string
  cost: number
  rows: number
  children: QueryPlan[]
  index?: string
  filter?: string
}

export interface ParsedQuery {
  type: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'CREATE' | 'UNKNOWN'
  tables: string[]
  columns: string[]
  joins: { type: string; table: string; condition: string }[]
  whereConditions: string[]
  orderBy: string[]
  groupBy: string[]
  limit?: number
  complexity: number
  suggestions: string[]
  estimatedCost: number
}

/* ---------- 场景模板推荐 ---------- */

export type ScenarioId = 'detail' | 'aggregate' | 'risk'

export interface SQLScenario {
  id: ScenarioId
  name: string
  icon: string
  /** 场景目标描述 */
  goal: string
  color: string
}

export interface SQLTemplateItem {
  name: string
  scenario: ScenarioId
  /** 该模板适用的细分手法 */
  tag: string
  description: string
  sql: string
}

export const SQL_SCENARIOS: SQLScenario[] = [
  {
    id: 'detail',
    name: '明细查询',
    icon: '📄',
    goal: '按条件筛选、关联业务维度，定位具体记录，适合单据追踪与明细核对',
    color: 'cyan',
  },
  {
    id: 'aggregate',
    name: '聚合分析',
    icon: '📊',
    goal: '按维度分组统计、趋势与占比分析，适合经营报表与数据汇总',
    color: 'violet',
  },
  {
    id: 'risk',
    name: '风险排查',
    icon: '🚨',
    goal: '发现异常值、重复数据、性能隐患与关联缺口，适合审计与巡检',
    color: 'rose',
  },
]

export const SQL_TEMPLATE_LIST: SQLTemplateItem[] = [
  {
    name: '基础条件查询',
    scenario: 'detail',
    tag: '单表筛选',
    description: '带状态过滤与行数限制的最简起手式',
    sql: `SELECT id, username, email
FROM users
WHERE status = 'active'
LIMIT 100;`,
  },
  {
    name: '多表关联明细',
    scenario: 'detail',
    tag: '多表 JOIN',
    description: '订单关联用户与商品，补齐业务维度字段',
    sql: `SELECT u.username, o.id AS order_id, p.name AS product, o.amount
FROM users u
INNER JOIN orders o ON u.id = o.user_id
INNER JOIN products p ON o.product_id = p.id
WHERE o.status = 'completed'
ORDER BY o.created_at DESC
LIMIT 50;`,
  },
  {
    name: '时间范围分页',
    scenario: 'detail',
    tag: '范围 + 分页',
    description: '按时间区间过滤并稳定分页，避免大结果集',
    sql: `SELECT id, user_id, amount, status, created_at
FROM orders
WHERE created_at >= '2024-01-01'
  AND created_at < '2024-02-01'
ORDER BY created_at DESC, id DESC
LIMIT 20 OFFSET 0;`,
  },
  {
    name: '子查询定位记录',
    scenario: 'detail',
    tag: 'IN 子查询',
    description: '先在子查询中圈定 ID，再回表取明细',
    sql: `SELECT username, email
FROM users
WHERE id IN (
  SELECT DISTINCT user_id
  FROM orders
  WHERE amount > 1000
    AND created_at >= '2024-01-01'
)
ORDER BY username;`,
  },
  {
    name: '分组汇总指标',
    scenario: 'aggregate',
    tag: 'GROUP BY',
    description: '按品类统计订单量、营收与客单价',
    sql: `SELECT c.name AS category,
       COUNT(o.id) AS order_count,
       SUM(o.amount) AS revenue,
       AVG(o.amount) AS avg_amount
FROM categories c
LEFT JOIN products p ON c.id = p.category_id
LEFT JOIN orders o ON p.id = o.product_id
GROUP BY c.id, c.name
HAVING COUNT(o.id) > 10
ORDER BY revenue DESC;`,
  },
  {
    name: '按时间趋势统计',
    scenario: 'aggregate',
    tag: '时间分桶',
    description: '按日/月聚合，观察订单趋势',
    sql: `SELECT DATE(created_at) AS stat_date,
       COUNT(*) AS order_count,
       SUM(amount) AS daily_revenue
FROM orders
WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY DATE(created_at)
ORDER BY stat_date;`,
  },
  {
    name: 'Top N 排名',
    scenario: 'aggregate',
    tag: '排名分析',
    description: '先聚合出用户消费额，再取 Top N',
    sql: `SELECT u.id, u.username,
       COUNT(o.id) AS order_count,
       SUM(o.amount) AS total_amount
FROM users u
INNER JOIN orders o ON u.id = o.user_id
WHERE o.status = 'completed'
GROUP BY u.id, u.username
ORDER BY total_amount DESC
LIMIT 10;`,
  },
  {
    name: '异常大额订单',
    scenario: 'risk',
    tag: '离群值',
    description: '以均值倍数为阈值筛出异常金额订单',
    sql: `SELECT id, user_id, amount, created_at
FROM orders
WHERE amount > (
  SELECT AVG(amount) * 5 FROM orders
)
ORDER BY amount DESC;`,
  },
  {
    name: '重复数据排查',
    scenario: 'risk',
    tag: '重复检测',
    description: '按业务键分组找出重复记录',
    sql: `SELECT email, COUNT(*) AS dup_count
FROM users
GROUP BY email
HAVING COUNT(*) > 1
ORDER BY dup_count DESC;`,
  },
  {
    name: '孤立关联记录',
    scenario: 'risk',
    tag: '关联缺口',
    description: 'LEFT JOIN 找缺失父记录的脏数据',
    sql: `SELECT o.id AS order_id, o.user_id, o.created_at
FROM orders o
LEFT JOIN users u ON o.user_id = u.id
WHERE u.id IS NULL;`,
  },
  {
    name: '全表扫描隐患',
    scenario: 'risk',
    tag: '性能风险',
    description: '对索引列做函数运算，演示无法走索引的写法',
    sql: `SELECT *
FROM orders
WHERE YEAR(created_at) = 2024
   OR remark LIKE '%异常%';`,
  },
]

export const SQL_SCENARIO_MAP: Record<ScenarioId, SQLScenario> = SQL_SCENARIOS.reduce(
  (acc, s) => { acc[s.id] = s; return acc },
  {} as Record<ScenarioId, SQLScenario>,
)

const SCHEMA: SQLTable[] = [
  { name: 'users', rowCount: 50000, columns: [
    { name: 'id', type: 'INT', pk: true }, { name: 'username', type: 'VARCHAR(50)' },
    { name: 'email', type: 'VARCHAR(100)' }, { name: 'created_at', type: 'TIMESTAMP' },
    { name: 'status', type: 'ENUM' }
  ]},
  { name: 'orders', rowCount: 200000, columns: [
    { name: 'id', type: 'INT', pk: true }, { name: 'user_id', type: 'INT', fk: 'users.id' },
    { name: 'product_id', type: 'INT', fk: 'products.id' }, { name: 'amount', type: 'DECIMAL' },
    { name: 'status', type: 'VARCHAR(20)' }, { name: 'created_at', type: 'TIMESTAMP' }
  ]},
  { name: 'products', rowCount: 10000, columns: [
    { name: 'id', type: 'INT', pk: true }, { name: 'name', type: 'VARCHAR(200)' },
    { name: 'price', type: 'DECIMAL' }, { name: 'category_id', type: 'INT', fk: 'categories.id' },
    { name: 'stock', type: 'INT' }
  ]},
  { name: 'categories', rowCount: 100, columns: [
    { name: 'id', type: 'INT', pk: true }, { name: 'name', type: 'VARCHAR(50)' },
    { name: 'parent_id', type: 'INT' }
  ]},
]

function parseSQL(sql: string): ParsedQuery {
  const up = sql.toUpperCase().trim()
  const type = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE'].find(t => up.startsWith(t)) as ParsedQuery['type'] || 'UNKNOWN'
  const tables = Array.from(sql.matchAll(/(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z_]\w*)/gi)).map(m => m[1].toLowerCase())
  const columns = type === 'SELECT' ? Array.from(sql.matchAll(/SELECT\s+([\s\S]*?)\s+FROM/gi))[0]?.[1]?.split(',').map(s => s.trim()) || [] : []
  const joins = Array.from(sql.matchAll(/(LEFT|RIGHT|INNER|OUTER|CROSS|FULL)?\s*JOIN\s+([a-zA-Z_]\w*)(?:\s+(?:AS\s+)?(?!ON\b)[a-zA-Z_]\w*)?\s+ON\s+([\s\S]*?)(?=\s*(?:LEFT|RIGHT|INNER|OUTER|CROSS|FULL)?\s*JOIN|\s+WHERE|\s+GROUP|\s+ORDER|\s+LIMIT|;|$)/gi)).map(m => ({ type: (m[1] || 'INNER').trim(), table: m[2], condition: m[3].trim() }))
  const whereMatch = sql.match(/WHERE\s+([\s\S]*?)(?:GROUP|ORDER|LIMIT|$)/i)
  const whereConditions = whereMatch ? whereMatch[1].split(/\s+AND\s+|\s+OR\s+/i).map(s => s.trim()).filter(Boolean) : []
  const orderBy = Array.from(sql.matchAll(/ORDER\s+BY\s+([\s\S]*?)(?:LIMIT|$)/gi))[0]?.[1]?.split(',').map(s => s.trim()) || []
  const groupBy = Array.from(sql.matchAll(/GROUP\s+BY\s+([\s\S]*?)(?:HAVING|ORDER|LIMIT|$)/gi))[0]?.[1]?.split(',').map(s => s.trim()) || []
  const limitMatch = sql.match(/LIMIT\s+(\d+)/i)
  const limit = limitMatch ? parseInt(limitMatch[1]) : undefined

  const complexity = tables.length + joins.length * 2 + whereConditions.length + orderBy.length + (sql.includes('DISTINCT') ? 3 : 0) + (sql.includes('HAVING') ? 2 : 0)
  const estimatedCost = tables.reduce((sum, t) => { const tbl = SCHEMA.find(s => s.name === t); return sum + (tbl?.rowCount || 1000) }, 0) * (joins.length + 1) / (limit || 100)

  const suggestions: string[] = []
  if (joins.length > 3) suggestions.push('连接表过多（>3），考虑分解查询')
  if (!whereConditions.length && type === 'SELECT') suggestions.push('无 WHERE 条件，将扫描全表')
  if (sql.includes('SELECT *')) suggestions.push('避免 SELECT *，明确指定列名')
  if (/LIKE\s+'%/i.test(sql)) suggestions.push("前缀通配符 LIKE '%...' 无法使用索引")
  if (/WHERE[^;]*?\b(YEAR|MONTH|DATE|SUBSTR|LOWER|UPPER)\s*\(/i.test(sql)) suggestions.push('WHERE 中对索引列使用函数会导致索引失效，改为范围条件')
  if (!limit && type === 'SELECT') suggestions.push('建议添加 LIMIT 限制结果集大小')

  return { type, tables, columns, joins, whereConditions, orderBy, groupBy, limit, complexity, suggestions, estimatedCost: Math.round(estimatedCost) }
}

function buildPlan(parsed: ParsedQuery): QueryPlan {
  if (parsed.tables.length === 0) return { operation: 'EMPTY', cost: 0, rows: 0, children: [] }
  const tableScans: QueryPlan[] = parsed.tables.map(t => {
    const tbl = SCHEMA.find(s => s.name === t)
    return { operation: parsed.whereConditions.length > 0 ? 'Index Scan' : 'Seq Scan', table: t, cost: (tbl?.rowCount || 1000) * 0.01, rows: Math.round((tbl?.rowCount || 1000) * (parsed.whereConditions.length > 0 ? 0.1 : 1)), children: [], index: parsed.whereConditions.length > 0 ? 'idx_' + t + '_id' : undefined }
  })
  if (tableScans.length === 1) {
    const root: QueryPlan = { operation: 'Sort', cost: tableScans[0].cost * 1.2, rows: tableScans[0].rows, children: [tableScans[0]] }
    return root
  }
  const join: QueryPlan = { operation: 'Hash Join', cost: tableScans.reduce((s, n) => s + n.cost, 0) * 1.5, rows: Math.round(tableScans[0].rows * 0.5), children: tableScans, filter: parsed.joins[0]?.condition }
  return { operation: parsed.orderBy.length ? 'Sort' : 'Result', cost: join.cost * 1.1, rows: join.rows, children: [join] }
}

/**
 * 根据当前 SQL 特征推断最匹配的分析目标（场景）。
 * 返回场景 ID 与命中理由，供“智能识别推荐”使用。
 */
export function detectScenario(sql: string, parsed?: ParsedQuery | null): { scenario: ScenarioId; reason: string } {
  const p = parsed ?? parseSQL(sql)
  const up = sql.toUpperCase()

  // 风险排查：强风险模式（单条命中即判定）或多个弱反模式
  const strongSignals: string[] = []
  const weakSignals: string[] = []
  if (/HAVING\s+COUNT\s*\([^)]*\)\s*>\s*1\b/i.test(up)) strongSignals.push('HAVING COUNT>1 找重复')
  if (/\bIS\s+NULL\b/i.test(up)) strongSignals.push('IS NULL 缺口检查')
  if (/\bAVG\s*\([^)]*\)\s*\*\s*\d|\bSTDEV|VARIANCE|\b>\s*\d+\s*STDDEV/i.test(up)) strongSignals.push('基于统计量的离群值检测')
  if (sql.includes('SELECT *')) weakSignals.push('SELECT *')
  if (/LIKE\s+'%/i.test(sql)) weakSignals.push("前缀通配 LIKE '%...'")
  if (/WHERE[^;]*?\b(YEAR|MONTH|DATE|SUBSTR|LOWER|UPPER)\s*\(/i.test(sql)) weakSignals.push('索引列上使用函数')
  if (!p.whereConditions.length && p.type === 'SELECT') weakSignals.push('无 WHERE 全表扫描')
  if (strongSignals.length || weakSignals.length >= 2) {
    const reason = strongSignals[0] || `检测到 ${weakSignals.slice(0, 2).join('、')} 等性能反模式`
    return { scenario: 'risk', reason }
  }

  // 聚合分析：含分组或聚合函数
  const aggFns = ['COUNT(', 'SUM(', 'AVG(', 'MAX(', 'MIN('].filter(f => up.includes(f))
  if (p.groupBy.length > 0 || aggFns.length >= 2 || (aggFns.length > 0 && /GROUP\s+BY/i.test(up))) {
    return { scenario: 'aggregate', reason: `含 ${p.groupBy.length ? 'GROUP BY 分组' : '聚合函数'}（${aggFns.slice(0, 3).map(f => f.slice(0, -1)).join('、') || '维度分组'}）` }
  }

  // 默认按明细查询处理
  return { scenario: 'detail', reason: p.joins.length ? `多表关联取明细（${p.joins.length} 个 JOIN）` : '按条件筛选具体记录' }
}

/** 兼容旧引用：扁平模板列表 */
export const SQL_TEMPLATES = SQL_TEMPLATE_LIST.map(t => ({ name: t.name, sql: t.sql }))

export const SCHEMA_TABLES = SCHEMA

export const useSQLStore = defineStore('sql', () => {
  const sql = ref(SQL_TEMPLATE_LIST[0].sql)
  const parsed = ref<ParsedQuery | null>(null)
  const plan = ref<QueryPlan | null>(null)
  const activeSchema = ref<SQLTable | null>(null)

  // 场景推荐状态
  const activeScenarioId = ref<ScenarioId>('detail')
  const recommendationReason = ref('')

  function analyze() {
    parsed.value = parseSQL(sql.value)
    plan.value = buildPlan(parsed.value)
  }

  const complexityLabel = computed(() => {
    const c = parsed.value?.complexity || 0
    if (c <= 2) return { label: '简单', color: 'text-green-400' }
    if (c <= 5) return { label: '中等', color: 'text-yellow-400' }
    if (c <= 8) return { label: '复杂', color: 'text-orange-400' }
    return { label: '非常复杂', color: 'text-red-400' }
  })

  const activeScenario = computed(() => SQL_SCENARIO_MAP[activeScenarioId.value])

  const recommendedTemplates = computed(() =>
    SQL_TEMPLATE_LIST.filter(t => t.scenario === activeScenarioId.value),
  )

  function selectScenario(id: ScenarioId) {
    activeScenarioId.value = id
    recommendationReason.value = ''
  }

  function applyTemplate(template: SQLTemplateItem) {
    sql.value = template.sql
    activeScenarioId.value = template.scenario
    recommendationReason.value = ''
    analyze()
  }

  /** 根据当前 SQL 智能识别分析目标，并推荐对应起手模板 */
  function recommendFromCurrentSQL() {
    const { scenario, reason } = detectScenario(sql.value, parsed.value)
    activeScenarioId.value = scenario
    recommendationReason.value = reason
  }

  return {
    sql, parsed, plan, activeSchema, complexityLabel, analyze,
    activeScenarioId, activeScenario, recommendedTemplates, recommendationReason,
    selectScenario, applyTemplate, recommendFromCurrentSQL,
  }
})
