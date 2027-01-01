import { MediaItem } from "@/types";

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export interface DateGroup {
  key: string;
  label: string;
  items: MediaItem[];
}

function getItemDate(item: MediaItem): Date | null {
  const raw = item.dateTaken ?? item.modifiedAt ?? item.addedAt;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function groupItemsByDate(items: MediaItem[]): DateGroup[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;

  const groups = new Map<string, DateGroup>();

  for (const item of items) {
    const d = getItemDate(item);
    let key: string;
    let label: string;

    if (!d) {
      key = "unknown";
      label = "Unknown Date";
    } else {
      const t = d.getTime();
      if (t >= startOfToday) {
        key = "today";
        label = "Today";
      } else if (t >= startOfYesterday) {
        key = "yesterday";
        label = "Yesterday";
      } else if (t >= startOfWeek) {
        key = "this-week";
        label = "Earlier this week";
      } else {
        key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        label = d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
      }
    }

    let group = groups.get(key);
    if (!group) {
      group = { key, label, items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }

  return Array.from(groups.values());
}
