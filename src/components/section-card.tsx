import type { ReactNode } from "react";

export function SectionCard({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`section-card ${className}`.trim()}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
