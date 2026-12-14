import type {WorkFeed} from './model';
import {workStudioData} from './studio-adapter';
/** Feed is already permission-filtered. Browser projection changes presentation work only. */
export function workStudioResponse(feed:WorkFeed,email:string,browser=false){
 return browser?{projection:'browser' as const,workFeed:feed,currentUser:{email}}:workStudioData(feed,email);
}
