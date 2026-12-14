// Vizrt's Image Library turns dashes/underscores in a file name into spaces in the image
// Title — the field producers search. Older names were generated with dashes, so they're
// shown/copied in this form to match what Vizrt actually displays.
export function toVizrtTitle(code: string): string {
  return code.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}
