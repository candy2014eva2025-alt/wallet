import { useEffect, useMemo, useState } from 'react';
import { useWallet } from '../context/WalletContext';
import {
  ACTION_LABEL,
  AuditEntry,
  BEHAVIOR_LABEL,
  CATEGORY_LABEL,
  CHAINS,
  ChainId,
  CounterpartyCategory,
  DecisionAction,
  PRESETS,
  REASON_CODES,
  RiskBreakdown,
  TxAnalysis,
  analyzeTx,
  appendAuditEntry,
  loadAuditLog,
  scoreTx,
  verifyAuditChain,
} from './engine';
import './kyt.css';

const OPERATOR = 'op-7782@regulator.gov';

export default function KYTConsole() {
  const { setScreen } = useWallet();
  const [chain, setChain] = useState<ChainId>('ETH');
  const [hash, setHash] = useState('');
  const [analysis, setAnalysis] = useState<TxAnalysis | null>(null);
  const [risk, setRisk] = useState<RiskBreakdown | null>(null);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(loadAuditLog());
  const [chainOk, setChainOk] = useState<boolean | null>(null);
  const [action, setAction] = useState<DecisionAction>('approve');
  const [reasonCode, setReasonCode] = useState(REASON_CODES[0].code);
  const [note, setNote] = useState('');

  useEffect(() => {
    verifyAuditChain().then((r) => setChainOk(r.ok));
  }, [auditLog]);

  const run = (c: ChainId, h: string) => {
    if (!h.trim()) return;
    const a = analyzeTx(c, h.trim());
    const r = scoreTx(a);
    setAnalysis(a);
    setRisk(r);
    setAction(r.recommendation);
  };

  const submit = async () => {
    if (!analysis) return;
    await appendAuditEntry({
      operator: OPERATOR,
      chain: analysis.chain.id,
      txHash: analysis.txHash,
      action,
      reasonCode,
      note,
    });
    setAuditLog(loadAuditLog());
    setNote('');
  };

  return (
    <div className="kyt-root">
      <header className="kyt-header">
        <div className="kyt-brand">
          <span className="kyt-logo">⛬</span>
          <div>
            <div className="kyt-title">KYT 监管控制台</div>
            <div className="kyt-sub">Know Your Transaction · 国家级清算机构合规闸口</div>
          </div>
        </div>
        <div className="kyt-header-right">
          <ChainBadges />
          <span className="kyt-op">operator: {OPERATOR}</span>
          <button className="btn-ghost-sm" onClick={() => setScreen('welcome')}>返回</button>
        </div>
      </header>

      <section className="kyt-lookup">
        <div className="lookup-row">
          <select value={chain} onChange={(e) => setChain(e.target.value as ChainId)}>
            {Object.values(CHAINS).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} {c.type === 'permissioned' ? '· 联盟链' : '· 公链'}
              </option>
            ))}
          </select>
          <input
            placeholder="粘贴交易 hash 或地址（demo：用下方场景按钮）"
            value={hash}
            onChange={(e) => setHash(e.target.value)}
          />
          <button className="btn-primary-sm" onClick={() => run(chain, hash)} disabled={!hash.trim()}>
            分析
          </button>
        </div>
        <div className="preset-row">
          <span className="preset-label">演示场景：</span>
          {PRESETS.map((p) => (
            <button
              key={p.key}
              className="preset-chip"
              title={p.blurb}
              onClick={() => {
                setChain(p.chain);
                setHash(p.hash);
                run(p.chain, p.hash);
              }}
            >
              {p.title}
            </button>
          ))}
        </div>
      </section>

      {!analysis || !risk ? (
        <EmptyState />
      ) : (
        <div className="kyt-grid">
          <div className="kyt-col-main">
            <RiskCard analysis={analysis} risk={risk} />
            <ComponentBars risk={risk} />
            <ExposurePanel analysis={analysis} />
            <BehaviorPanel analysis={analysis} />
            <TravelRulePanel analysis={analysis} />
            <FlowPanel analysis={analysis} />
          </div>
          <aside className="kyt-col-side">
            <DecisionPanel
              risk={risk}
              action={action}
              setAction={setAction}
              reasonCode={reasonCode}
              setReasonCode={setReasonCode}
              note={note}
              setNote={setNote}
              onSubmit={submit}
            />
            <AuditPanel entries={auditLog} ok={chainOk} />
          </aside>
        </div>
      )}
    </div>
  );
}

function ChainBadges() {
  return (
    <div className="chain-badges">
      <span className="badge-dot ok" /> BTC
      <span className="badge-dot ok" /> ETH
      <span className="badge-dot ok" /> TRX
      <span className="badge-dot ok" /> JPM
      <span className="badge-dot ok" /> e-CNY
    </div>
  );
}

function EmptyState() {
  return (
    <div className="kyt-empty">
      <div className="kyt-empty-icon">⌕</div>
      <div className="kyt-empty-title">尚未选择交易</div>
      <div className="kyt-empty-sub">
        粘贴一笔交易 hash，或从上方"演示场景"挑一个看一下完整工作流。
      </div>
    </div>
  );
}

function RiskCard({ analysis, risk }: { analysis: TxAnalysis; risk: RiskBreakdown }) {
  return (
    <div className={`risk-card risk-${risk.level}`}>
      <div className="risk-score-wrap">
        <div className="risk-score">{risk.total}</div>
        <div className="risk-score-of">/ 100</div>
      </div>
      <div className="risk-meta">
        <div className="risk-level">
          {levelLabel(risk.level)} · 建议{ACTION_LABEL[risk.recommendation]}
        </div>
        <div className="risk-tx-line">
          <span className="kv-mono">{analysis.chain.label}</span>
          <span className="kv-mono">{analysis.amount}</span>
          <span className="kv-mono">≈ ${analysis.amountUsd.toLocaleString()}</span>
          <span className="kv-mono">{new Date(analysis.blockTime).toLocaleString()}</span>
        </div>
        <div className="risk-tx-line addr">
          <span>付款方</span>
          <code>{trimAddr(analysis.from)}</code>
          <span>→</span>
          <span>收款方</span>
          <code>{trimAddr(analysis.to)}</code>
        </div>
        <ul className="risk-reasons">
          {risk.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ComponentBars({ risk }: { risk: RiskBreakdown }) {
  const items: { label: string; value: number; tone: string }[] = [
    { label: '对手方暴露', value: risk.components.exposure, tone: 'red' },
    { label: '行为模式', value: risk.components.behavior, tone: 'amber' },
    { label: '辖区风险', value: risk.components.jurisdiction, tone: 'blue' },
  ];
  return (
    <div className="panel">
      <div className="panel-title">风险分构成</div>
      <div className="bars">
        {items.map((it) => (
          <div className="bar-row" key={it.label}>
            <div className="bar-label">{it.label}</div>
            <div className="bar-track">
              <div className={`bar-fill ${it.tone}`} style={{ width: `${Math.min(100, it.value)}%` }} />
            </div>
            <div className="bar-val">{it.value}</div>
          </div>
        ))}
        {risk.components.chainTrustBonus > 0 && (
          <div className="bar-row">
            <div className="bar-label">链信任加成</div>
            <div className="bar-track">
              <div className="bar-fill green" style={{ width: `${risk.components.chainTrustBonus}%` }} />
            </div>
            <div className="bar-val">−{risk.components.chainTrustBonus}</div>
          </div>
        )}
      </div>
      <div className="panel-note">
        公式：0.5 × 对手方 + 0.3 × 行为 + 0.2 × 辖区 − 链信任，制裁命中走硬闸。
      </div>
    </div>
  );
}

function ExposurePanel({ analysis }: { analysis: TxAnalysis }) {
  return (
    <div className="panel">
      <div className="panel-title">对手方暴露 (N 跳内)</div>
      {analysis.sanctionsHits.length > 0 && (
        <div className="sanction-strip">
          ⚠ 制裁命中：
          {analysis.sanctionsHits.map((s, i) => (
            <span key={i} className="sanction-chip">
              {s.list} · {s.entity} · {s.direction === 'to' ? '收款方' : '付款方'}
            </span>
          ))}
        </div>
      )}
      <div className="exposure-list">
        {analysis.exposure.map((e, i) => (
          <div className="exposure-row" key={i}>
            <CategoryChip cat={e.category} />
            <div className="exposure-bar">
              <div className="exposure-fill" style={{ width: `${e.pctOfFunds * 100}%` }} />
            </div>
            <div className="exposure-pct">{(e.pctOfFunds * 100).toFixed(0)}%</div>
            <div className="exposure-hop">{e.hops} 跳</div>
            <div className="exposure-entity">{e.entityLabel ?? '—'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BehaviorPanel({ analysis }: { analysis: TxAnalysis }) {
  if (analysis.behaviors.length === 0) {
    return (
      <div className="panel">
        <div className="panel-title">行为信号</div>
        <div className="panel-empty">未检出可疑行为模式</div>
      </div>
    );
  }
  return (
    <div className="panel">
      <div className="panel-title">行为信号</div>
      {analysis.behaviors.map((b, i) => (
        <div className="behavior-row" key={i}>
          <div className="behavior-flag">{BEHAVIOR_LABEL[b.flag]}</div>
          <div className="behavior-sev">severity {b.severity}</div>
          {b.note && <div className="behavior-note">{b.note}</div>}
        </div>
      ))}
    </div>
  );
}

function TravelRulePanel({ analysis }: { analysis: TxAnalysis }) {
  const tr = analysis.travelRule;
  const required = tr.threshold.required;
  return (
    <div className="panel">
      <div className="panel-title">
        Travel Rule (FATF R.16)
        <span className={`tr-status tr-${tr.status}`}>
          {tr.status === 'complete' ? '已完整' : tr.status === 'partial' ? '部分缺失' : '完全缺失'}
        </span>
      </div>
      {!required ? (
        <div className="panel-empty">金额低于 ${tr.threshold.amountUsd}，本地实施细则未强制要求。</div>
      ) : (
        <div className="tr-grid">
          <div className="tr-col">
            <div className="tr-col-title">付款方 (Originator)</div>
            <div>姓名：{tr.originator.name ?? <em className="missing">缺失</em>}</div>
            <div>账户：{tr.originator.account ?? <em className="missing">缺失</em>}</div>
            <div>VASP：{tr.originator.vasp ?? <em className="missing">缺失</em>}</div>
          </div>
          <div className="tr-col">
            <div className="tr-col-title">收款方 (Beneficiary)</div>
            <div>姓名：{tr.beneficiary.name ?? <em className="missing">缺失</em>}</div>
            <div>账户：{tr.beneficiary.account ?? <em className="missing">缺失</em>}</div>
            <div>VASP：{tr.beneficiary.vasp ?? <em className="missing">缺失</em>}</div>
          </div>
        </div>
      )}
      {analysis.chain.type === 'permissioned' && (
        <div className="panel-note">联盟链：双向 VASP 由共识层强制提供，字段始终完整。</div>
      )}
    </div>
  );
}

function FlowPanel({ analysis }: { analysis: TxAnalysis }) {
  return (
    <div className="panel">
      <div className="panel-title">资金流向（聚合视图）</div>
      <div className="flow-strip">
        {analysis.flow.map((node, i) => (
          <div key={i} className="flow-node-wrap">
            <div className={`flow-node ${node.category ?? ''}`}>
              <div className="flow-node-label">{node.label}</div>
              <div className="flow-node-addr">{trimAddr(node.address)}</div>
              {node.category && (
                <div className="flow-node-cat">{CATEGORY_LABEL[node.category]}</div>
              )}
            </div>
            {i < analysis.flow.length - 1 && <div className="flow-arrow">→</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function DecisionPanel({
  risk,
  action,
  setAction,
  reasonCode,
  setReasonCode,
  note,
  setNote,
  onSubmit,
}: {
  risk: RiskBreakdown;
  action: DecisionAction;
  setAction: (a: DecisionAction) => void;
  reasonCode: string;
  setReasonCode: (c: string) => void;
  note: string;
  setNote: (n: string) => void;
  onSubmit: () => void;
}) {
  const overrideRecommendation = action !== risk.recommendation;
  return (
    <div className="panel decision">
      <div className="panel-title">决策</div>
      <div className="decision-actions">
        {(['approve', 'hold', 'escalate', 'block'] as DecisionAction[]).map((a) => (
          <button
            key={a}
            className={`decision-btn ${a} ${action === a ? 'on' : ''}`}
            onClick={() => setAction(a)}
          >
            {ACTION_LABEL[a]}
          </button>
        ))}
      </div>
      {overrideRecommendation && (
        <div className="override-warn">
          ⚠ 你选择的动作偏离系统建议（{ACTION_LABEL[risk.recommendation]}），请在备注中说明依据。
        </div>
      )}
      <label className="field-label">原因码</label>
      <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
        {REASON_CODES.map((r) => (
          <option key={r.code} value={r.code}>
            {r.code} · {r.label}
          </option>
        ))}
      </select>
      <label className="field-label">补充说明（写入审计链）</label>
      <textarea
        rows={4}
        placeholder="法律抗辩用的自由文本——发生纠纷时这是关键证据。"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <button className="btn-primary-sm submit-btn" onClick={onSubmit}>
        提交决策并写入审计链
      </button>
    </div>
  );
}

function AuditPanel({ entries, ok }: { entries: AuditEntry[]; ok: boolean | null }) {
  const sorted = useMemo(() => [...entries].reverse().slice(0, 8), [entries]);
  return (
    <div className="panel audit">
      <div className="panel-title">
        审计链
        <span className={`tr-status tr-${ok ? 'complete' : ok === null ? 'partial' : 'unavailable'}`}>
          {ok === null ? '校验中' : ok ? '完整' : '已被篡改'}
        </span>
      </div>
      {sorted.length === 0 ? (
        <div className="panel-empty">尚无决策记录</div>
      ) : (
        <div className="audit-list">
          {sorted.map((e) => (
            <div className="audit-row" key={e.entryHash}>
              <div className="audit-line1">
                <span className={`audit-action ${e.action}`}>{ACTION_LABEL[e.action]}</span>
                <span className="audit-ts">{new Date(e.ts).toLocaleString()}</span>
              </div>
              <div className="audit-line2">
                {e.chain} · {trimHash(e.txHash)} · {e.reasonCode}
              </div>
              <div className="audit-line3">
                hash: <code>{e.entryHash.slice(0, 12)}…</code>
                <span className="audit-prev">prev: {e.prevHash.slice(0, 8)}…</span>
              </div>
              {e.note && <div className="audit-note">"{e.note}"</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CategoryChip({ cat }: { cat: CounterpartyCategory }) {
  return <span className={`cat-chip cat-${cat}`}>{CATEGORY_LABEL[cat]}</span>;
}

function levelLabel(l: RiskBreakdown['level']) {
  return { low: '低风险', medium: '中风险', high: '高风险', severe: '极高风险' }[l];
}

function trimAddr(a: string) {
  if (a.length <= 14) return a;
  return `${a.slice(0, 8)}…${a.slice(-6)}`;
}

function trimHash(h: string) {
  if (h.length <= 18) return h;
  return `${h.slice(0, 10)}…${h.slice(-6)}`;
}
