"use client";

import { Moon, Sun } from "lucide-react";

interface DarkModeToggleProps {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}

export function DarkModeToggle({
  isDarkMode,
  toggleDarkMode,
}: DarkModeToggleProps) {
  return (
    <button
      type="button"
      onClick={toggleDarkMode}
      className="btn h-9 w-9 px-0"
      aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
      title={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDarkMode ? (
        <Sun className="h-4 w-4 text-warn" />
      ) : (
        <Moon className="h-4 w-4 app-accent" />
      )}
    </button>
  );
}

export default DarkModeToggle;
