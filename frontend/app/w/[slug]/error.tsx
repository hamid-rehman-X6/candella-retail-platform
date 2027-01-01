"use client";

import { CircleAlert } from "lucide-react";
import { WorkspaceEmpty, workspaceButton } from "@/components/app/workspace-ui";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <WorkspaceEmpty
      icon={CircleAlert}
      title="This page could not open"
      description="Try again. If the problem continues, use the workspace menu to return to another page."
      action={
        <button
          type="button"
          className={workspaceButton.primary}
          onClick={reset}
        >
          Try again
        </button>
      }
    />
  );
}
