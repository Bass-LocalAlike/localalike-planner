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
 plannedAt?: number;
 approvedRevision?: number;
 manualPosted?: boolean;
 publishedAt?: string;
 autoVideo?: boolean;
 // Conditional auto-publishing (lib/studio/publishing/plan.ts). plannedAt above is the proposed publishing time.
 /** Auto-publish once every requirement passes. Off = manual posting. */
 autoPublish?: boolean;
 /** Booking or CTA link the post promotes. Material: changing it invalidates approval. */
 ctaUrl?: string;
 /** Last Bangkok day (YYYY-MM-DD) the promotion is valid. Expired promotions never publish. */
 promoEndsAt?: string;
 rightsConfirmed?: boolean;
 rightsNote?: string;
 /** Tasks that do not block publication. */
 optionalTasks?: string[];
 /** Required tasks that were cancelled and explicitly resolved, so they no longer block. */
 resolvedTasks?: string[];
 /** Bass allowed this content beyond the two-posts-per-day rule. */
 dayLimitOverride?: {by: string; at: string};
 /** Set when the planned time passed without eligibility; cleared by choosing a new time. */
 missedAt?: string;
 /** Publication intentionally cancelled for this destination. */
 planCancelled?: boolean;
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

export function autoPublishFormats(channel:string) {
 return channel==='Instagram'?['Photo','Carousel','Video','Reel']:['Photo','Carousel','Video'];
}

export function directDestination(destination: Destination) {
 return !!destination.pageId && canAutoPublish(destination.channel) && autoPublishFormats(destination.channel).includes(destination.format) && (!videoFormat(destination.format)||destination.autoVideo===true);
}

export function canAutoPublish(channel: string) {
 return channel==='Facebook'||channel==='Instagram';
}

export function autoPublishSettings(destination: Destination,account: string,pageId: string) {
 const autoVideo=videoFormat(destination.format);
 const format=autoVideo?(destination.channel==='Instagram'?'Reel':'Video'):destination.assets.length>1?'Carousel':'Photo';
 return {account,pageId,format,autoVideo};
}
