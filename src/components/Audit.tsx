"use client";

import { useEffect, useState } from "react";
import { FileJson, FileText, Printer, ShieldCheck } from "lucide-react";
import type { Analysis } from "@/lib/analyze";
import { buildEvidence, evidenceText, sha256Hex, toMarkdown } from "@/lib/audit";
import { utcStamp } from "@/lib/format";
import type { Policy, RuleResult } from "@/lib/policy";
import type { WalletReport } from "@/lib/types";

type Built = { generatedAt: string; evidence: string; markdown: string; hash: string; base: string };

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function AuditPanel({
  mode, report, a, policy, policyName, results, fixes,
}: {
  mode: "personal" | "treasury";
  report: WalletReport;
  a: Analysis;
  policy: Policy;
  policyName: string;
  results: RuleResult[];
  fixes: string[];
}) {
  const [built, setBuilt] = useState<Built | null>(null);

  // Rebuilt whenever the wallet or the policy changes, so the export always matches the screen.
  useEffect(() => {
    let cancelled = false;
    const generatedAt = new Date().toISOString();
    const ev = buildEvidence({ mode, report, analysis: a, policy, policyName, results, fixes, generatedAt });
    const evidence = evidenceText(ev);
    const base = `wallet-checkup-${report.address.slice(0, 6)}-${generatedAt.slice(0, 16).replace(/[-:]/g, "").replace("T", "-")}`;
    sha256Hex(evidence).then((hash) => {
      if (cancelled) return;
      setBuilt({ generatedAt, evidence, hash, base, markdown: toMarkdown(ev, hash, `${base}-evidence.json`) });
    });
    return () => {
      cancelled = true;
    };
  }, [mode, report, a, policy, policyName, results, fixes]);

  return (
    <section className="wc-section wc-audit" aria-labelledby="audit-h">
      <h2 id="audit-h" className="wc-h2">Audit report</h2>
      <p className="wc-lead">
        A dated record of this check: every rule, the evidence for each finding, and the raw CoinGecko data behind it.
        The fingerprint lets anyone confirm the evidence file hasn&apos;t been changed.
      </p>
      <div className="wc-audit-grid">
        <div><span>Report time</span><b>{built ? utcStamp(built.generatedAt) : "…"}</b></div>
        <div><span>Data fetched from CoinGecko</span><b>{utcStamp(report.fetchedAt)}</b></div>
        <div><span>Policy</span><b>{policyName}</b></div>
        <div className="wc-audit-hash">
          <span><ShieldCheck size={13} aria-hidden="true" /> Evidence fingerprint (SHA-256)</span>
          <code>{built?.hash ?? "working…"}</code>
        </div>
      </div>
      <div className="wc-actions wc-no-print">
        <button type="button" className="wc-cta" disabled={!built} onClick={() => built && download(`${built.base}-report.md`, built.markdown, "text/markdown;charset=utf-8")}>
          <FileText size={15} aria-hidden="true" /> Download report (.md)
        </button>
        <button type="button" className="wc-btn" disabled={!built} onClick={() => built && download(`${built.base}-evidence.json`, built.evidence, "application/json;charset=utf-8")}>
          <FileJson size={15} aria-hidden="true" /> Download evidence (.json)
        </button>
        <button type="button" className="wc-btn" onClick={() => window.print()}>
          <Printer size={15} aria-hidden="true" /> Print or save as PDF
        </button>
      </div>
    </section>
  );
}
