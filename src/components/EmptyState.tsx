import { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  badge?: string;
}

export function EmptyState({ icon, title, description, badge }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">{icon}</div>
      <h2 className="empty-state-title">{title}</h2>
      <p className="empty-state-description">{description}</p>
      {badge && <span className="empty-state-badge">{badge}</span>}
    </div>
  );
}
