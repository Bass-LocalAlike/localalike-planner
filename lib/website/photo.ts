import photos from './photos.json'
export const communityPhoto = (url:string) => (photos as Record<string,string>)[url.split('?')[0]] || url
