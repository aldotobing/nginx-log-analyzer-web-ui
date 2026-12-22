"use client";

import { useEffect, useState } from "react";
import { Check, Link2, X } from "lucide-react";
import { copyText } from "@/lib/browser-utils";

interface ReportSection {
  id: string;
  label: string;
}

interface ReportNavProps {
  sections: ReportSection[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function ReportNav({
  sections,
  hasActiveFilters,
  onClearFilters,
}: ReportNavProps) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const elements = sections
      .map((section) => document.getElementById(section.id))
      .filter((element): element is HTMLElement => element !== null);
    if (elements.length === 0 || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        }
      },
      { rootMargin: "-140px 0px -60% 0px", threshold: 0 }
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [sections]);

  const handleCopyLink = async () => {
    const ok = await copyText(window.location.href);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="report-nav no-print">
      <nav
        aria-label="Report sections"
        className="custom-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
      >
        {sections.map((section) => {
          const active = activeId === section.id;
          return (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="nav-pill"
              aria-current={active ? "location" : undefined}
              onClick={() => setActiveId(section.id)}
            >
              {section.label}
            </a>
          );
        })}
      </nav>
      <div className="flex shrink-0 items-center gap-1.5">
        {hasActiveFilters && (
          <button
            type="button"
            className="btn btn-sm px-2"
            onClick={onClearFilters}
            aria-label="Clear all filters"
            title="Clear all filters"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Clear filters</span>
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm px-2"
          onClick={handleCopyLink}
          aria-label={copied ? "Share link copied" : "Copy shareable link"}
          title="Copy a link that preserves active filters and time range"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 app-accent" />
          ) : (
            <Link2 className="h-3.5 w-3.5" />
          )}
          <span className="hidden xl:inline">
            {copied ? "Link copied" : "Copy link"}
          </span>
        </button>
      </div>
    </div>
  );
}

export default ReportNav;
