import { Moon, Sun } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface DarkModeToggleProps {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}

export function DarkModeToggle({
  isDarkMode,
  toggleDarkMode,
}: DarkModeToggleProps) {
  return (
    <motion.button
      onClick={toggleDarkMode}
      className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-lg border border-[#cfd8d6] bg-white text-[#263238] shadow-sm transition-colors hover:bg-[#eef3f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#247a7a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f7f7] dark:border-[#303b41] dark:bg-[#121a1f] dark:text-[#e6eeeb] dark:hover:bg-[#1a242a] dark:focus-visible:ring-[#65c5bd] dark:focus-visible:ring-offset-[#0d1114]"
      aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={isDarkMode ? "sun" : "moon"}
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeInOut" }}
          className="w-5 h-5 flex items-center justify-center"
        >
          {isDarkMode ? (
            <Sun size={20} className="text-[#d29243]" />
          ) : (
            <Moon size={20} className="text-[#1f595c]" />
          )}
        </motion.div>
      </AnimatePresence>
    </motion.button>
  );
}
