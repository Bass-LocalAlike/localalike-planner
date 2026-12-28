import "server-only";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";
import { directionCaps } from "../access";
import { WorkspaceError } from "./model";
import { actorFor } from "./store";
/** Signed in, allowed into Marketing Direction, then the workspace's own grants. External project accounts stop at step two. */
export async function workspaceActor() {
  const user = await getChatGPTUser();
  if (!user) throw new WorkspaceError("Sign in required.", 401);
  const email = user.email.trim().toLowerCase(), caps = await directionCaps(email);
  if (!caps.view) throw new WorkspaceError("Marketing Direction is not available for your account.", 403);
  // An Admin has everything here, like the Owner.
  return actorFor(email, caps.owner || (await getRole(email)) === "admin");
}
