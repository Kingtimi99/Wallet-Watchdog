import { Eye } from "lucide-react";
import { utcStamp } from "@/lib/format";

// Says plainly that what's on screen is an example, so nobody mistakes it for their own wallet.
export default function ExampleNote({ what, fetchedAt }: { what: "wallet" | "coin"; fetchedAt: string }) {
  return (
    <p className="wc-example" role="note">
      <Eye size={16} aria-hidden="true" />
      <span>
        <b>This is an example{what === "wallet" ? ", not your wallet" : ""}.</b>{" "}
        A real public {what}, saved from the CoinGecko API on {utcStamp(fetchedAt)}.{" "}
        {what === "wallet" ? "Paste your own address above to check yours." : "Paste any coin's address above to check it."}
      </span>
    </p>
  );
}
