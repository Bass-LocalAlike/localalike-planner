import { htmlResponse, legalPage } from "@/lib/legal-page";

export function GET() {
  return htmlResponse(legalPage("User Data Deletion", `<p>You can request deletion of information associated with a Facebook or Instagram connection to Local Alike Performance.</p><h2>How to request deletion</h2><ol><li>Email <a href="mailto:bass@localalike.com?subject=Local%20Alike%20Performance%20data%20deletion">bass@localalike.com</a> with the subject “Local Alike Performance data deletion.”</li><li>Include the Facebook Page or Instagram username you connected and the email used to access the dashboard.</li><li>We will verify the request, disconnect the account, and delete associated stored connection information and synchronized performance data unless retention is legally required.</li></ol><p>Requests are normally completed within 30 days. You can also remove the app immediately from Facebook’s Business Integrations settings; this stops future API access.</p>`));
}
