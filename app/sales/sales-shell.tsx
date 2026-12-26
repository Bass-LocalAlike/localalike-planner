import {getChatGPTUser} from "../chatgpt-auth";
import {getPermissions,getRole} from "@/lib/access";
import {pageVisible} from "../people/page-visible";
import {SalesAccess} from "./access-context";
import Home from "../page";

// Only seed the frame for a server-verified page. Home still refreshes access and project grants.
export default async function SalesShell({initialPage,children}:React.ComponentProps<typeof Home>){
 const user=await getChatGPTUser();
 const [role,permissions]=user?await Promise.all([getRole(user.email),getPermissions(user.email)]):[null,null];
 const value=user&&role&&permissions&&initialPage&&pageVisible(permissions,initialPage)
  ?{user:{email:user.email,displayName:user.displayName},role,permissions}:null;
 return <SalesAccess value={value}><Home initialPage={initialPage}>{children}</Home></SalesAccess>;
}
