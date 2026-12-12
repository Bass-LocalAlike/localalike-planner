export type Destination = {
 id: string;
 channel: string;
 account: string;
 pageId: string;
 language: string;
 format: string;
 caption: string;
 copy: string;
 brief?: string;
 assets: string[];
 mediaUrl: string;
 liveUrl: string;
 approvedRevision?: number;
 manualPosted?: boolean;
};

export function plannedDestinations(platforms: string, caption: string, copy = ''): Destination[] {
 const labels = [...new Set(platforms.split(',').map(label => label.trim()).filter(Boolean))];
 return labels.map((label, index) => {
  const separator = label.indexOf(':');
  const channel = separator >= 0 ? label.slice(separator + 1).trim() : label;
  return {
   id: 'legacy-' + index,
   channel: channel || label,
   account: separator >= 0 && channel ? label.slice(0, separator).trim() : '',
   pageId: '', language: '', format: '', caption, copy, assets: [], mediaUrl: '', liveUrl: '',
  };
 });
}

export const videoFormat = (format:string) => /^(video|reel)$/i.test(format);

export function destinationUrl(value: string) {
 try {
  const url = new URL(value);
  return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
 } catch { return false; }
}

export function directDestination(destination: Destination) {
 return !!destination.pageId && canAutoPublish(destination.channel) && ['Photo','Carousel'].includes(destination.format);
}

export function canAutoPublish(channel: string) {
 return channel==='Facebook'||channel==='Instagram';
}

export function autoPublishSettings(destination: Destination,account: string,pageId: string) {
 return {account,pageId,format:destination.assets.length>1?'Carousel':'Photo'};
}
