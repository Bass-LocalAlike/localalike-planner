export type ContentItem = {
  row: number;
  id?: string;
  preferenceId?: string;
  date: string;
  publishDate?: string;
  status: string;
  project: string;
  platform: string;
  platforms?: string[];
  type: string;
  topic: string;
  note: string;
  views: number | null;
  interactions: number | null;
  clicks: number | null;
  mark?: string;
  words?: string;
  briefLink?: string;
  caption?: string;
  norteStatus?: string;
  bilingualReview?: string;
  callToAction?: string;
  finalUrl?: string;
  noAds?: string;
  facebookPostLink?: string;
  instagramPostLink?: string;
  assignedBy?: string;
  viewers?: string | null;
  spent?: string | null;
  metaMatched?: string[];
  metaWarnings?: string[];
};

export type PlannerDropdown = {
  header: string;
  options: string[];
  colors?: Record<string, string>;
};

export type PlannerDropdowns = Record<string, PlannerDropdown>;
