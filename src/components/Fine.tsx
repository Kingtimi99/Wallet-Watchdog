import { Lock } from "lucide-react";

// The promises under the form, set as fine print rather than badges.
export default function FinePrint() {
  return (
    <p className="wc-fine">
      <Lock size={12} aria-hidden="true" />
      <span>Read-only</span><span>No sign-up</span><span>Every number sourced</span>
    </p>
  );
}
