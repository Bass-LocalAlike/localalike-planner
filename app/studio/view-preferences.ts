import type {CSSProperties} from 'react';
import {contentExhibitionId, contentProjectId, taskProjectId} from '@/lib/studio/project-scope';
import type {Dataset, Entry} from '@/lib/studio/model';

export const densities = ['Compact', 'Comfortable', 'Expanded'] as const;
export const projectPalette = ['#2455a4', '#6b429a', '#08776b', '#945314', '#a33d69', '#48647a'];
export type StudioPreferences = {
 density: typeof densities[number];
 hideCompleted: boolean;
 byProject: boolean;
 colors: Record<string, string>;
};
export const defaultPreferences: StudioPreferences = {
 density: 'Comfortable', hideCompleted: false, byProject: false, colors: {},
};

export function projectAccent(data: Dataset, entry: Entry, preferences: StudioPreferences): CSSProperties | undefined {
 if (!preferences.byProject) return;
 const id = entry.source === 'Planner' ? contentProjectId(data, entry.record) || contentExhibitionId(data, entry.record) :
  entry.source === 'Tracker' ? taskProjectId(data, entry) : entry.record.id;
 const color = preferences.colors[id];
 if (projectPalette.includes(color)) return {'--studio-project-accent': color} as CSSProperties;
}
