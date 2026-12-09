"use client";

import { useState } from "react";
import { ChevronDown, CircleCheck, CircleHelp, CircleX, SlidersHorizontal, type LucideIcon } from "lucide-react";
import type { Analysis } from "@/lib/analyze";
import { usd } from "@/lib/format";
import { RULES, RULE_ORDER, runway, type Policy, type Preset, type RuleId, type RuleResult, type RuleStatus } from "@/lib/policy";
import { splitFix } from "@/lib/present";
import Src from "./Src";

export const RULE_STATUS: Record<RuleStatus, { label: string; color: string; Icon: LucideIcon }> = {
  pass: { label: "Pass", color: "var(--ok)", Icon: CircleCheck },
  fail: { label: "Fail", color: "var(--bad)", Icon: CircleX },
  unknown: { label: "Can't tell", color: "var(--faint)", Icon: CircleHelp },
};

function RuleRow({ r }: { r: RuleResult }) {
  const st = RULE_STATUS[r.status];
  const fix = r.fix ? splitFix(r.fix).text : null;
  const hasMore = r.evidence.length > 0 || !!fix;
  return (
    <li className={`wc-rule is-${r.status}`}>
      <details>
        <summary>
          <span className="wc-rule-s"><st.Icon size={16} color={st.color} aria-hidden="true" />{st.label}</span>
          <span className="wc-rule-t">{r.title}</span>
          <span className="wc-rule-a">{r.actual}</span>
          <span className="wc-rule-d">{r.detail}</span>
          {hasMore && <span className="wc-rule-more">Evidence{fix ? " and fix" : ""} <ChevronDown size={13} aria-hidden="true" /></span>}
        </summary>
        {hasMore && (
          <div className="wc-rule-b">
            {r.evidence.length > 0 && (
              <ul className="wc-evidence">
                {r.evidence.map((e, i) => (
                  <li key={`${e.label}-${i}`}>
                    <span>{e.label}</span>
                    <b>{e.value}</b>
                    <Src ids={e.src} />
                  </li>
                ))}
              </ul>
            )}
            {fix && <p className="wc-fixline"><b>Fix:</b> {fix}</p>}
          </div>
        )}
      </details>
    </li>
  );
}

function RuleEditor({ policy, onChange }: { policy: Policy; onChange: (p: Policy) => void }) {
  const set = (id: RuleId, patch: { on?: boolean; value?: number }) =>
    onChange({ ...policy, rules: policy.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  return (
    <div className="wc-editor">
      {RULE_ORDER.map((id) => {
        const s = policy.rules.find((r) => r.id === id);
        if (!s) return null;
        const spec = RULES[id];
        return (
          <div key={id} className={`wc-edit-row ${s.on ? "" : "is-off"}`}>
            <label className="wc-edit-on">
              <input type="checkbox" checked={s.on} onChange={(e) => set(id, { on: e.target.checked })} />
              <span>{spec.title(s.value)}</span>
            </label>
            {spec.unit !== "toggle" && (
              <input
                type="range" min={spec.min} max={spec.max} step={spec.step} value={s.value} disabled={!s.on}
                onChange={(e) => set(id, { value: Number(e.target.value) })}
                aria-label={`Limit for: ${spec.title(s.value)}`}
              />
            )}
            <p className="wc-edit-help">{spec.help}</p>
          </div>
        );
      })}
    </div>
  );
}

export default function RulesSection({
  mode, a, presets, presetId, policy, results, onPreset, onRules, onSpend,
}: {
  mode: "personal" | "treasury";
  a: Analysis;
  presets: Preset[];
  presetId: string | null;
  policy: Policy;
  results: RuleResult[];
  onPreset: (id: string) => void;
  onRules: (p: Policy) => void;
  onSpend: (n: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [spendText, setSpendText] = useState(policy.monthlySpend > 0 ? String(policy.monthlySpend) : "");
  const count = (s: RuleStatus) => results.filter((r) => r.status === s).length;
  const preset = presets.find((p) => p.id === presetId);
  const rw = runway(a, policy.monthlySpend);
  const treasury = mode === "treasury";

  return (
    <section className="wc-section" aria-labelledby="rules-h">
      <h2 id="rules-h" className="wc-h2">{treasury ? "Policy check" : "Your rules"}</h2>
      <p className="wc-lead">
        {treasury
          ? "Pick a policy or set your own limits. Each rule passes or fails with the evidence behind it, ready for the audit report."
          : "Pick how careful you want to be. We test the wallet against these rules and turn every miss into a concrete fix."}
      </p>

      <div className="wc-chips wc-no-print" role="group" aria-label="Rule presets">
        {presets.map((p) => (
          <button key={p.id} type="button" className="wc-ch" aria-pressed={p.id === presetId} onClick={() => onPreset(p.id)}>
            {p.label}
          </button>
        ))}
        <button type="button" className="wc-ch" aria-pressed={presetId === null} aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
          <SlidersHorizontal size={13} aria-hidden="true" /> {presetId === null ? "Custom rules" : "Set my own"}
        </button>
      </div>
      <p className="wc-preset-blurb">{preset ? preset.blurb : "Your own limits. Copy the link to share this exact policy."}</p>

      {treasury && (
        <div className="wc-spend">
          <label htmlFor="spend">Monthly spending (USD)</label>
          <input
            id="spend" inputMode="numeric" autoComplete="off" placeholder="e.g. 50000" value={spendText}
            onChange={(e) => {
              const clean = e.target.value.replace(/[^\d]/g, "").slice(0, 12);
              setSpendText(clean);
              onSpend(clean ? Number(clean) : 0);
            }}
          />
          {rw ? (
            <span className="wc-runway">
              Dollar coins cover <b>{rw.stableMonths.toFixed(1)} months</b>. Selling everything at likely prices would cover {rw.allMonths.toFixed(1)} months.
              {" "}<Src ids={[a.balancesSrc]} />
            </span>
          ) : (
            <span className="wc-faint">Add it to check runway: how many months the dollar coins ({usd(a.stableUsd)}) would last.</span>
          )}
        </div>
      )}

      {results.length > 0 ? (
        <>
          <div className="wc-tally" aria-label="Rule results">
            {(["pass", "fail", "unknown"] as RuleStatus[]).map((s) => {
              const st = RULE_STATUS[s];
              const n = count(s);
              return n > 0 ? <span key={s}><st.Icon size={15} color={st.color} aria-hidden="true" /> {n} {st.label.toLowerCase()}</span> : null;
            })}
          </div>
          <ul className="wc-rules">
            {results.map((r) => <RuleRow key={r.id} r={r} />)}
          </ul>
        </>
      ) : (
        <p className="wc-note">No rules are switched on. Choose a preset or set your own.</p>
      )}

      {editing && (
        <div className="wc-no-print">
          <RuleEditor policy={policy} onChange={onRules} />
          <button type="button" className="wc-link" onClick={() => setEditing(false)}>Done</button>
        </div>
      )}
    </section>
  );
}
