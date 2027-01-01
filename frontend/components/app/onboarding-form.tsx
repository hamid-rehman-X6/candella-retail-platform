"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { LogoMark } from "@/components/ui/logo";
import {
  WorkspaceNotice,
  workspaceButton,
} from "@/components/app/workspace-ui";
import { TextField } from "@/components/auth/text-field";
import { industries } from "@/lib/industries";
import { ApiError } from "@/lib/api";
import { createWorkspace } from "@/lib/auth-api";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/cn";

export function OnboardingForm({
  userName,
  signedInWith,
  returnHref,
  returnLabel,
}: {
  userName: string;
  /** Email to confirm in the banner, when arriving straight from Google. */
  signedInWith?: string;
  returnHref: string;
  returnLabel: string;
}) {
  const router = useRouter();
  const firstName = userName.split(" ")[0] || userName;
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("pos_general");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (name.trim().length < 2) {
      setError("Enter a name for your business.");
      return;
    }
    setError(undefined);
    setLoading(true);
    try {
      const { workspace } = await createWorkspace({
        name,
        industryType: industry,
      });
      toast.success(`${workspace.name} is ready`, {
        description: "Your workspace has been created.",
      });
      router.push(`/w/${workspace.slug}`);
      router.refresh();
    } catch (err) {
      setLoading(false);
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't create your workspace. Please try again.",
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg">
      <Link
        href={returnHref}
        className="mb-8 inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <ArrowLeft className="h-4 w-4" />
        {returnLabel}
      </Link>
      <div className="rounded-2xl border border-line bg-surface p-5 sm:p-8">
        <div>
          <LogoMark className="h-12 w-12 rounded-2xl" />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
            Let&apos;s set up your business
          </h1>
          <p className="mt-2 text-muted">
            Welcome, {firstName}. Tell us what your business is called and what
            you sell. Then you can add your first products.
          </p>
        </div>

        {signedInWith && (
          <div className="mt-6 flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-success-ink" />
            <p className="min-w-0 text-sm text-success-ink/90">
              Signed in with Google as{" "}
              <span className="font-medium break-all text-success-ink">
                {signedInWith}
              </span>
            </p>
          </div>
        )}

        {error && (
          <div className="mt-6">
            <WorkspaceNotice error>{error}</WorkspaceNotice>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-6">
          <TextField
            label="Business name"
            placeholder="Acme Pharmacy"
            value={name}
            onChange={(e) => setName(e.target.value)}
            hint="Use the name you want your team to see in Candella."
          />

          <fieldset>
            <legend className="text-sm font-medium text-foreground">
              What do you sell?
            </legend>
            <p className="mt-1 text-xs text-muted">
              Choose the closest match. General retail works for a mix of
              products.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {industries.map((opt) => {
                const Icon = opt.icon;
                const selected = industry === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-ink",
                      selected
                        ? "border-accent/50 bg-accent/10 text-foreground"
                        : "border-line bg-foreground/[0.02] text-muted hover:border-line-strong hover:text-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name="industry"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setIndustry(opt.value)}
                    />
                    <Icon
                      aria-hidden
                      className={cn(
                        "h-4.5 w-4.5 shrink-0",
                        selected ? "text-accent-ink" : "text-subtle",
                      )}
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <button
            type="submit"
            className={workspaceButton.primary + " w-full"}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Setting up your business…
              </>
            ) : (
              <>
                Create my workspace
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
