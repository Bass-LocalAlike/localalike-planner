import {defineCloudflareConfig} from '@opennextjs/cloudflare';
// Every page is rendered per request (`force-dynamic`), so no incremental cache store is configured.
export default defineCloudflareConfig();
