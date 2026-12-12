export type Destination = {
 id: string;
 channel: string;
 account: string;
 pageId: string;
 language: string;
 format: string;
 caption: string;
 copy: string;
 assets: string[];
 mediaUrl: string;
 liveUrl: string;
 approvedRevision?: number;
};

export function plannedDestinations(platforms: string, caption: string): Destination[] {
 return [...new Set(platforms.split(',').map(label => label.trim()).filter(Boolean))].map((label, index) => ({
  id: 'legacy-' + index, channel: label.split(':').at(-1)!.trim(), account: label.includes(':') ? label.split(':')[0].trim() : '',
  pageId: '', language: '', format: '', caption, copy: '', assets: [], mediaUrl: '', liveUrl: '',
 }));
}

export function destinationUrl(value: string) {
 try {
  const url = new URL(value);
  return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
 } catch { return false; }
}

export function directDestination(destination: Destination) {
 return !!destination.pageId && ['Facebook','Instagram'].includes(destination.channel) && ['Photo','Carousel'].includes(destination.format);
}
