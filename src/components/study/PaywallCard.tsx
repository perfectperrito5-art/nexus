import { Button } from "@/components/ui/button";
import { formatMonth, formatTsh } from "@/lib/constants";
import { SealCheck } from "@phosphor-icons/react/dist/csr/SealCheck";
import { Hourglass } from "@phosphor-icons/react/dist/csr/Hourglass";
import { LockKey } from "@phosphor-icons/react/dist/csr/LockKey";
import { PaperPlaneTilt } from "@phosphor-icons/react/dist/csr/PaperPlaneTilt";
import { Wallet } from "@phosphor-icons/react/dist/csr/Wallet";
import { useState } from "react";
import { toast } from "sonner";

interface PaywallCardProps {
  amount: number;
  month: string;
  phone: string | null;
  status: "none" | "pending" | "paid";
  onRequest: () => Promise<void>;
  isGuest: boolean;
}

export function PaywallCard({
  amount,
  month,
  phone,
  status,
  onRequest,
  isGuest,
}: PaywallCardProps) {
  const [busy, setBusy] = useState(false);

  const handleRequest = async () => {
    if (isGuest) {
      toast.warning("Guest users are restricted for this service", {
        description: "Sign in to proceed.",
      });
      return;
    }

    setBusy(true);
    try {
      await onRequest();
      toast.success("Confirmation sent", {
        description: "An admin will verify your payment : usually within a few minutes.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send confirmation");
    } finally {
      setBusy(false);
    }
  };

  if (status === "pending") {
    return (
      <div className="paper-card flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="text-amber-600 dark:text-amber-300">
          <Hourglass className="size-11" weight="duotone" />
        </span>
        <h2 className="font-serif text-2xl font-bold">Confirmation pending</h2>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">
          Thanks! Your payment confirmation for{" "}
          <span className="font-semibold text-foreground">{formatMonth(month)}</span> is with the
          admin. As soon as it&apos;s verified, and the whole hub unlocks : check
          back soon.
        </p>
      </div>
    );
  }

  return (
    <div className="paper-card flex flex-col items-center gap-4 px-6 py-12 text-center">
      <span className="text-primary">
        <LockKey className="size-14" weight="duotone" />
      </span>
      <div>
        <p className="annotation text-lg text-muted-foreground">Nexus study pass</p>
        <h2 className="mt-1 font-serif text-2xl font-bold tracking-tight">
          This document needs a {formatMonth(month)} pass
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
          Nexus is free to browse: this monthly pass keeps the Nexus student&apos;s Library running. One payment unlocks every document for the month.
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/50 px-5 py-3">
        <Wallet className="size-5 text-primary" />
        <div className="text-left">
          <p className="font-serif text-2xl font-bold leading-none">{formatTsh(amount)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">per month · {formatMonth(month)}</p>
        </div>
      </div>

      {phone ? (
        <div className="max-w-sm rounded-xl border border-dashed border-border px-4 py-3 text-sm leading-6 text-muted-foreground">
          Pay the amount via mobile money to{" "}
          <span className="font-semibold text-foreground">{phone}</span> (DIGITAL CLUB FINANCE), then confirm below. The
          admin verifies and unlocks your access. You can reach the admin&apos;s number(<span className="font-semibold text-foreground">{phone}</span>) to confirm your payment.
        </div>
      ) : (
        <p className="max-w-sm text-xs leading-5 text-muted-foreground">
          The admin will tell you where to send the payment. Confirm below once it&apos;s sent.
        </p>
      )}

      <Button size="lg" onClick={handleRequest} disabled={busy}>
        <PaperPlaneTilt className="mr-2 size-4" />
        {busy ? "Sending…" : "I've sent the money"}
      </Button>

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <SealCheck className="size-3.5" /> Never pay before admin confirmation.
      </p>
    </div>
  );
}