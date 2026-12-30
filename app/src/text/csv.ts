/** CSV that Excel opens with fidel intact (byte-order mark), and that cannot run as a formula. */
export function csv(rows: string[][]): string {
  const cell = (s: string) => {
    if (/^[=+@\t\r]|^-(?![\d.]+$)/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
