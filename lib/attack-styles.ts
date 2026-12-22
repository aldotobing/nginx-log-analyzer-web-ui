export function attackPillClass(attackType: string): string {
  if (
    attackType === "SQL Injection" ||
    attackType === "Command Injection" ||
    attackType === "Brute Force"
  ) {
    return "pill pill-danger";
  }
  if (attackType === "XSS" || attackType === "Path Scanning") {
    return "pill pill-warn";
  }
  if (
    attackType === "Directory Traversal" ||
    attackType === "Sensitive Path Probe"
  ) {
    return "pill pill-violet";
  }
  return "pill";
}
