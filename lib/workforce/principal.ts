// Internal object identity, never a header or caller-submitted flag.
const agentRequests=new WeakSet<Request>();
export function markAgentRequest(request:Request){agentRequests.add(request);return request;}
export function isAgentRequest(request:Request){return agentRequests.has(request);}
