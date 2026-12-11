// Shared by every page that renders a "Last updated" line (.page-updated).
export function formatUpdated(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const day = String(Number(match[3]));
  return `${day} ${months[Number(match[2]) - 1]} ${match[1]}`;
}
