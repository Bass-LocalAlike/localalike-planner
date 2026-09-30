import { CircleDot } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status: string }) {
  const key = status.trim().toLowerCase();
  const className =
    key === "posted"
      ? "posted"
      : key === "no asset" || key === "no-asset"
        ? "blocked"
        : key === "urgent"
          ? "urgent"
          : key === "general"
            ? "general"
            : key === "drafting"
              ? "drafting"
              : key === "wait for approve"
                ? "review"
                : key === "ready to post"
                  ? "approved"
                  : key === "active"
                    ? "active"
                    : "neutral";

  return (
    <Badge variant="outline" className={`status-badge ${className}`}>
      <CircleDot />
      {status}
    </Badge>
  );
}
