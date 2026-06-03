// KYT scoring engine + chain abstraction + tamper-evident audit log.
//
// Design notes worth flagging:
// - Sanctions hit is a hard gate, not a weighted contributor. Any hit pins
//   the score to 100 / severe / block, overriding everything else.
// - Permissioned chains (JPM Coin, e-CNY) carry a trust bonus because the
//   counterparty identity is institutional-KYC by construction.
// - The audit log is a hash chain (each entry includes prevHash). It does
//   not prevent tampering, but it makes tampering detectable on replay.

export type ChainId = 'BTC' | 'ETH' | 'TRX' | 'JPM-COIN' | 'DCEP';

export interface ChainMeta {
  id: ChainId;
  label: string;
  type: 'public' | 'permissioned';
  trustBonus: number;
}

export const CHAINS: Record<ChainId, ChainMeta> = {
  BTC: { id: 'BTC', label: 'Bitcoin', type: 'public', trustBonus: 0 },
  ETH: { id: 'ETH', label: 'Ethereum', type: 'public', trustBonus: 0 },
  TRX: { id: 'TRX', label: 'Tron (USDT)', type: 'public', trustBonus: 0 },
  'JPM-COIN': { id: 'JPM-COIN', label: 'JPM Coin', type: 'permissioned', trustBonus: 25 },
  DCEP: { id: 'DCEP', label: 'e-CNY (DCEP)', type: 'permissioned', trustBonus: 30 },
};

export type CounterpartyCategory =
  | 'institutional-kyc'
  | 'cex-regulated'
  | 'cex-unregulated'
  | 'dex'
  | 'mixer'
  | 'darknet'
  | 'ransomware'
  | 'gambling'
  | 'sanctioned'
  | 'unknown';

export const CATEGORY_LABEL: Record<CounterpartyCategory, string> = {
  'institutional-kyc': '机构 KYC',
  'cex-regulated': '持牌交易所',
  'cex-unregulated': '无牌交易所',
  dex: '去中心化交易所',
  mixer: '混币器',
  darknet: '暗网市场',
  ransomware: '勒索软件',
  gambling: '在线博彩',
  sanctioned: '制裁实体',
  unknown: '未知对手方',
};

// Per-category risk weight (0-100). Hop decay is applied separately.
const CATEGORY_WEIGHT: Record<CounterpartyCategory, number> = {
  'institutional-kyc': 0,
  'cex-regulated': 5,
  'cex-unregulated': 30,
  dex: 20,
  mixer: 90,
  darknet: 95,
  ransomware: 100,
  gambling: 40,
  sanctioned: 100,
  unknown: 25,
};

export type BehaviorFlag =
  | 'peel-chain'
  | 'rapid-layering'
  | 'structuring'
  | 'dust-attack'
  | 'high-freq-small';

export const BEHAVIOR_LABEL: Record<BehaviorFlag, string> = {
  'peel-chain': '剥离链 (Peel chain)',
  'rapid-layering': '快速分层',
  structuring: '拆分规避申报阈值',
  'dust-attack': '粉尘攻击',
  'high-freq-small': '高频小额',
};

export type SanctionsList =
  | 'OFAC-SDN'
  | 'UN-Consolidated'
  | 'EU-CFSP'
  | 'HKMA-Watchlist';

export interface CounterpartyExposure {
  category: CounterpartyCategory;
  pctOfFunds: number;
  hops: number;
  entityLabel?: string;
}

export interface TravelRuleParty {
  name?: string;
  account?: string;
  vasp?: string;
}

export interface TravelRuleInfo {
  originator: TravelRuleParty;
  beneficiary: TravelRuleParty;
  status: 'complete' | 'partial' | 'unavailable';
  threshold: { amountUsd: number; required: boolean };
}

export interface SanctionsHit {
  list: SanctionsList;
  entity: string;
  direction: 'from' | 'to';
}

export interface BehaviorSignal {
  flag: BehaviorFlag;
  severity: number;
  note?: string;
}

export interface TxAnalysis {
  chain: ChainMeta;
  txHash: string;
  amount: string;
  amountUsd: number;
  from: string;
  to: string;
  blockTime: number;
  sanctionsHits: SanctionsHit[];
  exposure: CounterpartyExposure[];
  behaviors: BehaviorSignal[];
  jurisdictionRisk: number;
  travelRule: TravelRuleInfo;
  // Counterparty hop graph for visualisation. Each item is one hop forward
  // from `from` through intermediaries to `to`.
  flow: { label: string; address: string; category?: CounterpartyCategory }[];
}

export type DecisionAction = 'approve' | 'hold' | 'block' | 'escalate';

export const ACTION_LABEL: Record<DecisionAction, string> = {
  approve: '放行',
  hold: '暂挂补件',
  block: '阻断',
  escalate: '上报 FIU',
};

export interface RiskBreakdown {
  total: number;
  level: 'low' | 'medium' | 'high' | 'severe';
  recommendation: DecisionAction;
  components: {
    sanctions: number;
    exposure: number;
    behavior: number;
    jurisdiction: number;
    chainTrustBonus: number;
  };
  reasons: string[];
}

export function scoreTx(tx: TxAnalysis): RiskBreakdown {
  // Hard gate: any sanctions hit overrides composite scoring.
  if (tx.sanctionsHits.length > 0) {
    const hit = tx.sanctionsHits[0];
    return {
      total: 100,
      level: 'severe',
      recommendation: 'block',
      components: {
        sanctions: 100,
        exposure: 0,
        behavior: 0,
        jurisdiction: 0,
        chainTrustBonus: 0,
      },
      reasons: [
        `命中制裁名单 ${hit.list}：${hit.entity} (${hit.direction === 'from' ? '付款方' : '收款方'})`,
        '依据 FATF R.6 / 本地实施细则，须即时阻断并冻结相关额度',
      ],
    };
  }

  const exposureScore = tx.exposure.reduce((acc, e) => {
    const decayed = CATEGORY_WEIGHT[e.category] / Math.max(1, e.hops);
    return acc + decayed * e.pctOfFunds;
  }, 0);

  const behaviorScore = Math.min(
    60,
    tx.behaviors.reduce((acc, b) => Math.max(acc, b.severity), 0) +
      tx.behaviors.length * 5,
  );

  const jurisdiction = tx.jurisdictionRisk;
  const chainBonus = tx.chain.trustBonus;

  const raw = 0.5 * exposureScore + 0.3 * behaviorScore + 0.2 * jurisdiction - chainBonus;
  const total = Math.max(0, Math.min(100, Math.round(raw)));

  let level: RiskBreakdown['level'];
  let recommendation: DecisionAction;
  if (total < 25) {
    level = 'low';
    recommendation = 'approve';
  } else if (total < 55) {
    level = 'medium';
    recommendation = 'hold';
  } else if (total < 80) {
    level = 'high';
    recommendation = 'escalate';
  } else {
    level = 'severe';
    recommendation = 'block';
  }

  const reasons: string[] = [];
  const topExposure = [...tx.exposure].sort(
    (a, b) =>
      CATEGORY_WEIGHT[b.category] * b.pctOfFunds - CATEGORY_WEIGHT[a.category] * a.pctOfFunds,
  )[0];
  if (topExposure && CATEGORY_WEIGHT[topExposure.category] >= 40) {
    reasons.push(
      `${CATEGORY_LABEL[topExposure.category]}暴露 ${(topExposure.pctOfFunds * 100).toFixed(
        0,
      )}%（${topExposure.hops} 跳内）`,
    );
  }
  for (const b of tx.behaviors) {
    if (b.severity >= 40) reasons.push(`检出行为：${BEHAVIOR_LABEL[b.flag]}`);
  }
  if (jurisdiction >= 50) reasons.push(`司法辖区风险偏高 (${jurisdiction})`);
  if (chainBonus > 0)
    reasons.push(
      `${tx.chain.label} 为联盟链，对手方机构 KYC 已知，信任加成 -${chainBonus}`,
    );
  if (tx.travelRule.threshold.required && tx.travelRule.status !== 'complete') {
    reasons.push(
      `Travel Rule 字段${tx.travelRule.status === 'partial' ? '不完整' : '缺失'}（≥$${tx.travelRule.threshold.amountUsd} 应填）`,
    );
  }
  if (reasons.length === 0) reasons.push('未触发显著风险因子');

  return {
    total,
    level,
    recommendation,
    components: {
      sanctions: 0,
      exposure: Math.round(exposureScore),
      behavior: Math.round(behaviorScore),
      jurisdiction,
      chainTrustBonus: chainBonus,
    },
    reasons,
  };
}

// ─── Deterministic mock backend ─────────────────────────────────────────
// In production these come from on-chain indexers + commercial KYT feeds
// (Chainalysis, TRM, Elliptic) + internal blacklists.  Here they are
// derived from the tx hash so the demo is reproducible.

export interface ScenarioPreset {
  key: string;
  chain: ChainId;
  hash: string;
  title: string;
  blurb: string;
}

export const PRESETS: ScenarioPreset[] = [
  {
    key: 'clean',
    chain: 'BTC',
    hash: '0xCLEAN-bitcoin-merchant-settlement-0001',
    title: '正常商户结算',
    blurb: 'BTC，对手方为持牌交易所，无异常行为',
  },
  {
    key: 'mixer',
    chain: 'ETH',
    hash: '0xTORNADO-mixer-exposure-2hop-0002',
    title: '混币器二跳暴露',
    blurb: 'ETH，资金两跳内来自 Tornado Cash',
  },
  {
    key: 'sanctioned',
    chain: 'TRX',
    hash: '0xSANCTIONED-ofac-direct-counterparty-0003',
    title: '制裁名单直接命中',
    blurb: 'TRX-USDT，收款方位于 OFAC SDN',
  },
  {
    key: 'jpm',
    chain: 'JPM-COIN',
    hash: '0xJPM-COIN-interbank-settlement-0004',
    title: 'JPM Coin 行间清算',
    blurb: '联盟链，机构 KYC 双向已知',
  },
  {
    key: 'peel',
    chain: 'BTC',
    hash: '0xPEELCHAIN-rapid-layering-0005',
    title: '剥离链 + 快速分层',
    blurb: '行为图谱命中典型洗钱模式',
  },
  {
    key: 'structuring',
    chain: 'ETH',
    hash: '0xSTRUCTURING-below-threshold-0006',
    title: '阈值规避结构化拆分',
    blurb: '5 笔均略低于 $10k 申报线',
  },
];

export function analyzeTx(chainId: ChainId, hash: string): TxAnalysis {
  const chain = CHAINS[chainId];
  const now = Date.now();
  const base: TxAnalysis = {
    chain,
    txHash: hash,
    amount: '—',
    amountUsd: 0,
    from: '0x' + simpleHash(hash + 'from').slice(0, 40),
    to: '0x' + simpleHash(hash + 'to').slice(0, 40),
    blockTime: now - 1000 * 60 * Math.floor(seed(hash) * 240),
    sanctionsHits: [],
    exposure: [],
    behaviors: [],
    jurisdictionRisk: 20,
    travelRule: {
      originator: {},
      beneficiary: {},
      status: 'unavailable',
      threshold: { amountUsd: 1000, required: true },
    },
    flow: [],
  };

  const h = hash.toUpperCase();

  if (h.includes('CLEAN')) {
    return {
      ...base,
      amount: '0.42 BTC',
      amountUsd: 28_500,
      exposure: [
        { category: 'cex-regulated', pctOfFunds: 0.95, hops: 1, entityLabel: 'Coinbase Custody' },
        { category: 'unknown', pctOfFunds: 0.05, hops: 3 },
      ],
      jurisdictionRisk: 15,
      travelRule: completeTravelRule(28_500, 'Acme Trading Ltd', 'HK-VASP-018', 'Sunrise Mart', 'US-VASP-091'),
      flow: [
        { label: '原始地址', address: base.from },
        { label: 'Coinbase 热钱包', address: '0xCB-hot-wallet', category: 'cex-regulated' },
        { label: '收款方', address: base.to },
      ],
    };
  }

  if (h.includes('TORNADO')) {
    return {
      ...base,
      amount: '38.0 ETH',
      amountUsd: 124_000,
      exposure: [
        { category: 'mixer', pctOfFunds: 0.7, hops: 2, entityLabel: 'Tornado Cash 10 ETH pool' },
        { category: 'dex', pctOfFunds: 0.2, hops: 1, entityLabel: 'Uniswap V3' },
        { category: 'unknown', pctOfFunds: 0.1, hops: 4 },
      ],
      behaviors: [{ flag: 'rapid-layering', severity: 45, note: '混币后 12 分钟内 4 次转出' }],
      jurisdictionRisk: 35,
      travelRule: {
        originator: { account: base.from },
        beneficiary: { name: 'Acme Trading Ltd', account: base.to, vasp: 'HK-VASP-018' },
        status: 'partial',
        threshold: { amountUsd: 1000, required: true },
      },
      flow: [
        { label: '原始地址 (未知)', address: base.from, category: 'unknown' },
        { label: 'Tornado Cash 池', address: '0xTC-pool-10eth', category: 'mixer' },
        { label: '中间地址 #1', address: '0xMID-1' },
        { label: '收款方 (本机构客户)', address: base.to, category: 'cex-regulated' },
      ],
    };
  }

  if (h.includes('SANCTIONED')) {
    return {
      ...base,
      amount: '250,000 USDT',
      amountUsd: 250_000,
      exposure: [
        { category: 'sanctioned', pctOfFunds: 1.0, hops: 0, entityLabel: 'Lazarus Group (DPRK)' },
      ],
      sanctionsHits: [
        { list: 'OFAC-SDN', entity: 'Lazarus Group affiliated address', direction: 'to' },
        { list: 'UN-Consolidated', entity: 'DPRK linked entity', direction: 'to' },
      ],
      jurisdictionRisk: 95,
      travelRule: {
        originator: { name: 'Acme Trading Ltd', account: base.from, vasp: 'HK-VASP-018' },
        beneficiary: { account: base.to },
        status: 'partial',
        threshold: { amountUsd: 1000, required: true },
      },
      flow: [
        { label: '本机构客户', address: base.from, category: 'cex-regulated' },
        { label: '制裁地址 (SDN)', address: base.to, category: 'sanctioned' },
      ],
    };
  }

  if (h.includes('JPM-COIN')) {
    return {
      ...base,
      amount: '5,000,000 USD',
      amountUsd: 5_000_000,
      exposure: [
        { category: 'institutional-kyc', pctOfFunds: 1.0, hops: 0, entityLabel: 'JPMorgan Chase NY' },
      ],
      jurisdictionRisk: 10,
      travelRule: completeTravelRule(
        5_000_000,
        'JPMorgan Chase NY',
        'JPM-NY-001',
        'Standard Chartered SG',
        'SCB-SG-014',
      ),
      flow: [
        { label: 'JPM 节点 (NY)', address: 'jpm-node-ny-001', category: 'institutional-kyc' },
        { label: 'SCB 节点 (SG)', address: 'scb-node-sg-014', category: 'institutional-kyc' },
      ],
    };
  }

  if (h.includes('PEELCHAIN')) {
    return {
      ...base,
      amount: '14.6 BTC',
      amountUsd: 990_000,
      exposure: [
        { category: 'darknet', pctOfFunds: 0.4, hops: 5, entityLabel: 'Hydra archive cluster' },
        { category: 'cex-unregulated', pctOfFunds: 0.45, hops: 2 },
        { category: 'unknown', pctOfFunds: 0.15, hops: 6 },
      ],
      behaviors: [
        { flag: 'peel-chain', severity: 70, note: '主地址连续 9 次保留 90% / 转出 10%' },
        { flag: 'rapid-layering', severity: 55 },
      ],
      jurisdictionRisk: 60,
      travelRule: {
        originator: { account: base.from },
        beneficiary: { account: base.to },
        status: 'unavailable',
        threshold: { amountUsd: 1000, required: true },
      },
      flow: [
        { label: '剥离起点', address: base.from, category: 'unknown' },
        { label: 'Peel #1 → #9', address: '0xPEEL-chain-9-hops' },
        { label: '无牌交易所入金', address: base.to, category: 'cex-unregulated' },
      ],
    };
  }

  if (h.includes('STRUCTURING')) {
    return {
      ...base,
      amount: '5 × 9,800 USDT',
      amountUsd: 49_000,
      exposure: [
        { category: 'cex-regulated', pctOfFunds: 0.7, hops: 1 },
        { category: 'unknown', pctOfFunds: 0.3, hops: 2 },
      ],
      behaviors: [
        { flag: 'structuring', severity: 65, note: '24h 内 5 笔，单笔均 $9,800（阈值 $10k）' },
        { flag: 'high-freq-small', severity: 40 },
      ],
      jurisdictionRisk: 40,
      travelRule: {
        originator: { name: 'Wong Ka Fai', account: base.from, vasp: 'HK-VASP-018' },
        beneficiary: { account: base.to },
        status: 'partial',
        threshold: { amountUsd: 1000, required: true },
      },
      flow: [
        { label: '客户账户', address: base.from, category: 'cex-regulated' },
        { label: '5 笔分散转出', address: '0xSPLIT-fanout-5' },
        { label: '目标 (未知)', address: base.to, category: 'unknown' },
      ],
    };
  }

  // Fallback: derive a plausible synthetic profile from the hash seed.
  const r = seed(hash);
  const usd = Math.round(1000 + r * 60_000);
  return {
    ...base,
    amount: chain.type === 'permissioned' ? `${usd.toLocaleString()} USD` : `${(r * 5).toFixed(3)} ${chain.id}`,
    amountUsd: usd,
    exposure: [
      { category: 'cex-regulated', pctOfFunds: 0.5 + r * 0.3, hops: 1 },
      { category: 'unknown', pctOfFunds: 0.2, hops: 3 },
      { category: 'dex', pctOfFunds: Math.max(0, 0.3 - r * 0.3), hops: 2 },
    ],
    behaviors: r > 0.7 ? [{ flag: 'high-freq-small', severity: 35 }] : [],
    jurisdictionRisk: Math.round(15 + r * 40),
    travelRule:
      chain.type === 'permissioned'
        ? completeTravelRule(usd, 'Member Bank A', 'BANK-A-001', 'Member Bank B', 'BANK-B-002')
        : usd >= 1000
        ? {
            originator: { account: base.from },
            beneficiary: { account: base.to },
            status: 'partial',
            threshold: { amountUsd: 1000, required: true },
          }
        : base.travelRule,
    flow: [
      { label: '付款方', address: base.from },
      { label: '收款方', address: base.to },
    ],
  };
}

function completeTravelRule(
  usd: number,
  origName: string,
  origVasp: string,
  benName: string,
  benVasp: string,
): TravelRuleInfo {
  return {
    originator: { name: origName, account: 'IBAN-***-' + origVasp, vasp: origVasp },
    beneficiary: { name: benName, account: 'IBAN-***-' + benVasp, vasp: benVasp },
    status: 'complete',
    threshold: { amountUsd: 1000, required: usd >= 1000 },
  };
}

function seed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}

function simpleHash(s: string): string {
  let h = 2166136261;
  let out = '';
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
    if (i % 2 === 0) out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return (out + '0'.repeat(40)).slice(0, 40);
}

// ─── Audit log: hash-chained, append-only ───────────────────────────────

export interface AuditEntry {
  ts: number;
  operator: string;
  chain: ChainId;
  txHash: string;
  action: DecisionAction;
  reasonCode: string;
  note: string;
  prevHash: string;
  entryHash: string;
}

const AUDIT_KEY = 'kyt:audit-log:v1';

export function loadAuditLog(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    return raw ? (JSON.parse(raw) as AuditEntry[]) : [];
  } catch {
    return [];
  }
}

export async function appendAuditEntry(
  partial: Omit<AuditEntry, 'ts' | 'prevHash' | 'entryHash'>,
): Promise<AuditEntry> {
  const log = loadAuditLog();
  const prevHash = log.length ? log[log.length - 1].entryHash : 'GENESIS';
  const ts = Date.now();
  const payload = { ...partial, ts, prevHash };
  const entryHash = await sha256(JSON.stringify(payload));
  const entry: AuditEntry = { ...payload, entryHash };
  log.push(entry);
  localStorage.setItem(AUDIT_KEY, JSON.stringify(log));
  return entry;
}

export async function verifyAuditChain(): Promise<{ ok: boolean; brokenAt?: number }> {
  const log = loadAuditLog();
  let prev = 'GENESIS';
  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    const { entryHash, ...rest } = e;
    if (rest.prevHash !== prev) return { ok: false, brokenAt: i };
    const recomputed = await sha256(JSON.stringify(rest));
    if (recomputed !== entryHash) return { ok: false, brokenAt: i };
    prev = entryHash;
  }
  return { ok: true };
}

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const REASON_CODES: { code: string; label: string }[] = [
  { code: 'R-01', label: '风险可控，符合既有客户画像' },
  { code: 'R-02', label: '已取得客户补充说明 (KYC++)' },
  { code: 'R-03', label: '混币器暴露超出风险偏好' },
  { code: 'R-04', label: '行为模式疑似洗钱 (peel/structuring)' },
  { code: 'R-05', label: '命中制裁名单，依法阻断并冻结' },
  { code: 'R-06', label: 'Travel Rule 信息缺失且无法补正' },
  { code: 'R-07', label: '辖区风险超阈值' },
  { code: 'R-99', label: '其他 (见自由文本)' },
];
