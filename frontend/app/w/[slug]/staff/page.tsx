"use client";

import { WorkspaceHeading } from "@/components/app/workspace-ui";

import { Select } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/modal";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app/app-context";
import {
  isWorkspaceManager,
  workspaceRoleName,
} from "@/components/app/workspace-navigation";
import { formatDate } from "@/lib/datetime";
import { ApiError } from "@/lib/api";
import { toast } from "@/lib/toast";
import {
  changeStaffRole,
  inviteStaff,
  listStaff,
  removeStaff,
  resendStaffInvite,
  revokeStaffInvite,
  type StaffInvitation,
  type StaffMember,
} from "@/lib/staff-api";

const roles = ["member", "admin", "owner"] as const;
export default function StaffPage() {
  const { current, user } = useApp();
  const manager = isWorkspaceManager(current.role);
  const router = useRouter();
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffMember["role"]>("member");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<StaffMember | null>(null);

  const load = useCallback(async () => {
    const result = await listStaff(current.id);
    setMembers(result.members);
    setInvitations(result.invitations);
    setLoadFailed(false);
  }, [current.id]);

  useEffect(() => {
    if (!manager) return;
    let cancelled = false;
    void listStaff(current.id)
      .then((result) => {
        if (!cancelled) {
          setMembers(result.members);
          setInvitations(result.invitations);
          setLoadFailed(false);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setLoadFailed(true);
          toast.error("Could not load staff", {
            description:
              cause instanceof Error ? cause.message : "Try again shortly.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [current.id, manager]);

  async function action(work: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await work();
      toast.success(success);
      router.refresh();
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.code === "invitation_delivery_failed"
      ) {
        toast.error("Invitation saved, but email was not delivered", {
          description:
            "Use Resend on the pending invitation. If it still fails, ask whoever manages your Candella email to check delivery.",
          duration: 10000,
        });
      } else {
        toast.error("Could not complete the staff action", {
          description:
            cause instanceof Error
              ? cause.message
              : "Please try again shortly.",
        });
      }
    } finally {
      try {
        await load();
      } catch {
        setLoadFailed(true);
        toast.error("Could not refresh staff list", {
          description: "Try reloading this page to see the latest changes.",
        });
      }
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void action(async () => {
      await inviteStaff(current.id, email.trim(), role);
      setEmail("");
    }, "Invitation sent. The recipient can sign in or create an account with that email.");
  }

  if (!manager) {
    return (
      <p role="alert" className="text-sm text-muted">
        Ask a workspace owner or manager to invite people or change access.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div>
        <WorkspaceHeading
          title="Team"
          description="Invite people to help run the business and choose what they can do."
        />
      </div>

      <form
        onSubmit={submit}
        className="grid gap-3 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-end"
      >
        <label className="text-sm font-medium">
          Invite by email
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="cashier@example.com"
            className="mt-2 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 outline-none focus:border-accent"
          />
        </label>
        <label className="text-sm font-medium">
          Role
          <Select
            ariaLabel="Role"
            value={role}
            onValueChange={(value) => setRole(value as StaffMember["role"])}
            className="mt-2 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 outline-none focus:border-accent"
            options={roles
              .filter((item) => current.role === "owner" || item !== "owner")
              .map((item) => ({ value: item, label: workspaceRoleName(item) }))}
          />
        </label>
        <button
          disabled={busy}
          className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
        >
          Send invite
        </button>
      </form>
      <details className="rounded-xl border border-line bg-surface px-4 py-3 text-sm">
        <summary className="cursor-pointer font-semibold">
          What can each role do?
        </summary>
        <dl className="mt-3 space-y-2 text-muted">
          <div>
            <dt className="font-semibold text-foreground">Team member</dt>
            <dd>Use checkout and look up stock at stores they can access.</dd>
          </div>
          <div>
            <dt className="font-semibold text-foreground">Manager</dt>
            <dd>
              Manage stock, purchase orders, reports, business settings and team
              members.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-foreground">Owner</dt>
            <dd>Has manager access and can grant and manage ownership.</dd>
          </div>
        </dl>
      </details>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">Members</h2>
        {loading ? (
          <p className="mt-4 text-sm text-muted">Loading staff...</p>
        ) : loadFailed ? (
          <button
            type="button"
            onClick={() =>
              void load().catch(() =>
                toast.error("Could not load staff. Please try again."),
              )
            }
            className="mt-4 text-sm font-medium text-accent-ink hover:text-accent-hover"
          >
            Could not load staff. Retry
          </button>
        ) : members.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            No team members to show. Use the invitation form to add someone.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-line">
            {members.map((member) => {
              const protectedOwner =
                current.role !== "owner" && member.role === "owner";
              const protectedSelf =
                current.role === "admin" && member.userId === user.id;
              const canEdit = !protectedOwner && !protectedSelf;
              return (
                <div
                  key={member.userId}
                  className="flex flex-wrap items-center gap-3 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {member.fullName}
                      {member.userId === user.id ? " (you)" : ""}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {member.email} · {member.status}
                    </p>
                  </div>
                  <Select
                    ariaLabel={`Role for ${member.fullName}`}
                    value={member.role}
                    disabled={busy || !canEdit || member.status !== "active"}
                    onValueChange={(value) =>
                      void action(
                        () =>
                          changeStaffRole(
                            current.id,
                            member.userId,
                            value as StaffMember["role"],
                          ),
                        "Role updated.",
                      )
                    }
                    className="rounded-lg border border-line bg-canvas px-3 py-2 text-sm disabled:opacity-50"
                    options={roles
                      .filter(
                        (item) => current.role === "owner" || item !== "owner",
                      )
                      .map((item) => ({
                        value: item,
                        label: workspaceRoleName(item),
                      }))}
                  />
                  <button
                    type="button"
                    disabled={busy || !canEdit || member.status !== "active"}
                    onClick={() => setRemoving(member)}
                    className="rounded-lg border border-line px-3 py-2 text-sm text-danger-ink disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">Pending invitations</h2>
        {loadFailed ? (
          <p className="mt-4 text-sm text-muted">Staff list is unavailable.</p>
        ) : invitations.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            Invitations will appear here until the person accepts.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-line">
            {invitations.map((invitation) => (
              <div
                key={invitation.id}
                className="flex flex-wrap items-center gap-3 py-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{invitation.email}</p>
                  <p className="text-sm text-muted">
                    {invitation.role} · Expires{" "}
                    {formatDate(invitation.expiresAt, current.timezone)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    busy ||
                    (current.role !== "owner" && invitation.role === "owner")
                  }
                  onClick={() =>
                    void action(
                      () => resendStaffInvite(current.id, invitation.id),
                      "A fresh invitation link was sent.",
                    )
                  }
                  className="rounded-lg border border-line px-3 py-2 text-sm disabled:opacity-40"
                >
                  Resend
                </button>
                <button
                  type="button"
                  disabled={
                    busy ||
                    (current.role !== "owner" && invitation.role === "owner")
                  }
                  onClick={() =>
                    void action(
                      () => revokeStaffInvite(current.id, invitation.id),
                      "Invitation revoked.",
                    )
                  }
                  className="rounded-lg border border-line px-3 py-2 text-sm text-danger-ink disabled:opacity-40"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      <ConfirmDialog
        open={!!removing}
        title={removing ? `Remove ${removing.fullName}?` : ""}
        message="Their access to this workspace stops immediately. Their past sales and actions stay in the records."
        confirmLabel="Remove access"
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const member = removing;
          if (!member) return;
          void action(
            () => removeStaff(current.id, member.userId),
            "Staff access removed.",
          ).finally(() => setRemoving(null));
        }}
      />
    </div>
  );
}
