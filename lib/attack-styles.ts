export function attackPillClass(attackType: string): string {
  if (attackType === "SQL Injection" || attackType === "Command Injection") {
    return "pill pill-danger";
  }
  if (attackType === "XSS") return "pill pill-warn";
  if (attackType === "Directory Traversal") return "pill pill-violet";
  return "pill";
}
