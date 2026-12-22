"use client";

import { LockKeyhole } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  ClearHistoryButton,
  HistoryList,
} from "./HistoryList";
import type { HistoryMeta } from "@/lib/history";

interface HistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: HistoryMeta[];
  loading?: boolean;
  openingId?: string | null;
  activeId?: string | null;
  error?: string | null;
  onOpenEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onClear: () => void | Promise<void>;
}

export function HistoryDrawer({
  open,
  onOpenChange,
  entries,
  loading = false,
  openingId = null,
  activeId = null,
  error = null,
  onOpenEntry,
  onDeleteEntry,
  onClear,
}: HistoryDrawerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent side="right" className="sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-[var(--app-border)] bg-[var(--app-surface)] p-5 pr-14 text-left">
          <DialogTitle className="text-lg">Analysis history</DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-5 app-muted">
            Reopen recent file and URL reports. Up to 12 analyses are kept in
            this browser.
          </DialogDescription>
          {entries.length > 0 && (
            <div className="mt-4 flex justify-end">
              <ClearHistoryButton
                count={entries.length}
                onClear={onClear}
                disabled={openingId !== null}
              />
            </div>
          )}
        </DialogHeader>

        <div className="custom-scrollbar flex-1 overflow-y-auto p-5">
          {error && (
            <div className="alert-error mb-4" role="alert">
              <p>{error}</p>
            </div>
          )}
          <HistoryList
            entries={entries}
            loading={loading}
            openingId={openingId}
            activeId={activeId}
            onOpen={onOpenEntry}
            onDelete={onDeleteEntry}
            variant="drawer"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface-muted)] px-5 py-3 text-[11px] leading-4 app-muted">
          <LockKeyhole className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
          Stored only on this device. Log contents are never uploaded.
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default HistoryDrawer;
