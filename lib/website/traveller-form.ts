// The page a customer sees straight after paying: who is travelling. Pure rendering.
import { dayLabel, esc, icon, layout, optionText, type RenderContext } from "./render";
import { extrasField } from "./sections";
import { MAX_TRAVELLERS, travellerCount, type Person, type TravellerForm, type TravellerOrder } from "./travellers";

/** The address people see, and the route its form posts to. */
export const TRAVELLERS = "/my-trips/travellers";
export const TRAVELLERS_POST = "/api/site/travellers";
export type TravellerNotice = "saved" | "deleted" | "invalid" | "";

export function renderTravellerForm(ctx: RenderContext, order: TravellerOrder, data: { form: TravellerForm | null; stored: boolean; notice: TravellerNotice; locked?: boolean }) {
  const lang = ctx.lang || "en", later = "/my-trips" + (lang === "en" ? "" : "?lang=" + lang), { form } = data;
  const blank: Person = { first: "", last: "", diet: "", health: "" };
  const people = form?.people.length ? form.people : Array.from({ length: travellerCount(order) }, () => blank);
  const field = (label: string, input: string) => `<label class="field"><span>${label}</span>${input}</label>`;
  const person = (p: Person, i: number) => `<fieldset class="panel traveller"><legend>Traveller ${i + 1}</legend><button type="button" class="traveller-off" aria-label="Remove this traveller" hidden>${icon("close")}</button>
<div class="field-pair">${field("First name", `<input name="first" required maxlength="80" autocomplete="off" value="${esc(p.first)}">`)}${field("Last name", `<input name="last" required maxlength="80" autocomplete="off" value="${esc(p.last)}">`)}</div>
${field("Dietary restrictions or food allergies (if any)", `<input name="diet" maxlength="300" autocomplete="off" value="${esc(p.diet)}">`)}${field("Health conditions (if any)", `<input name="health" maxlength="300" autocomplete="off" value="${esc(p.health)}">`)}</fieldset>`;
  const hidden = `<input type="hidden" name="lang" value="${esc(lang)}"><input type="hidden" name="order" value="${esc(order.id)}">`;
  const notice = data.notice === "saved" ? "Traveller details received. You can change them until the day before the trip." : data.notice === "deleted" ? "Traveller details deleted." : data.notice === "invalid" ? "Check the names, email and phone number, and tick the agreement." : "";
  const first = !data.stored && !data.notice;
  const body = `<header class="page-head my-head">${first ? `<p class="travellers-done">${icon("shield")}<span>${order.payment === "paid" ? "Payment received. One more step:" : "We are confirming your payment. You can fill this in now:"}</span></p>` : ""}<h1>Traveller details</h1><p>Your guide and the travel insurance need these details before the trip.</p></header>
${notice ? `<p class="notice${data.notice === "invalid" ? " notice-bad" : ""}" role="status">${notice}</p>` : ""}
<div class="travellers"><aside class="panel travellers-trip"><h2>${esc(order.title)}</h2><dl><div><dt>วันเดินทาง</dt><dd>${esc(dayLabel(order.day, lang))}</dd></div>${order.option ? `<div><dt>ตัวเลือก</dt><dd>${esc(optionText(order.option, lang))}</dd></div>` : ""}<div><dt>${ctx.thai ? "หมายเลขการจอง" : "Booking number"}</dt><dd>${esc(order.id)}</dd></div></dl></aside>
${data.locked ? `<div class="panel travellers-form"><p class="notice">Traveller details were already sent for this booking. Only the person who made the booking can change them.</p><p>To change a name, or food and health details, sign in with the account that made the booking, or contact us and we will update them for you.</p><div class="btn-row"><a class="btn btn-brand" href="${later}">My trips</a><a class="btn btn-soft" href="${ctx.base}/contact${lang === "en" ? "" : "?lang=" + lang}">Contact us</a></div></div></div>` : `<form method="post" action="${TRAVELLERS_POST}" class="travellers-form">${hidden}
${data.stored && !form ? `<p class="notice">Details were already sent for this booking. Sending this form replaces them.</p>` : ""}
<p class="travellers-tip">Write each name as it appears on the passport or ID card.</p>
<div id="people" data-max="${MAX_TRAVELLERS}">${people.map(person).join("")}</div>
<button type="button" id="add-person" class="btn btn-soft" hidden>${icon("users")}Add a traveller</button>
<fieldset class="panel traveller"><legend>Contact during the trip</legend><div class="field-pair">${field("อีเมล", `<input type="email" name="email" required maxlength="160" autocomplete="email" value="${esc(form?.email ?? (order.claimed ? "" : order.email))}">`)}${field("WhatsApp or phone, with country code", `<input type="tel" name="phone" required maxlength="30" autocomplete="tel" placeholder="+66 81 234 5678" value="${esc(form?.phone ?? (order.claimed ? "" : order.phone))}">`)}</div>
${field("Remarks (if any)", `<textarea name="remarks" maxlength="1000" rows="3">${esc(form?.remarks)}</textarea>`)}</fieldset>
${extrasField(form?.extra, form?.extraDetail)}
<label class="agree"><input type="checkbox" name="agree" value="yes" required><span>I agree that Local Alike keeps these details, including food and health information, and shares them with the guide and the insurer for this trip only. Everyone listed has agreed too.</span></label>
<div class="btn-row"><button class="btn btn-brand" name="action" value="save">Send traveller details</button><a class="btn btn-soft" href="${later}">${data.stored ? "My trips" : "Later, from My trips"}</a></div></form></div>
${data.stored ? `<form method="post" action="${TRAVELLERS_POST}" class="travellers-delete">${hidden}<button class="text-button" name="action" value="delete">Delete these details</button></form>` : ""}`}
<script>(function(){var box=document.getElementById('people'),add=document.getElementById('add-person');if(!box||!add)return;var max=Number(box.dataset.max);function tidy(){var all=box.querySelectorAll('.traveller');all.forEach(function(f,i){var l=f.querySelector('legend');l.textContent=l.textContent.replace(/\\d+/,i+1);f.querySelector('.traveller-off').hidden=all.length<2});add.hidden=all.length>=max}
add.addEventListener('click',function(){var copy=box.querySelector('.traveller').cloneNode(true);copy.querySelectorAll('input').forEach(function(x){x.value=''});box.append(copy);tidy();copy.querySelector('input').focus()});
box.addEventListener('click',function(e){var b=e.target.closest('.traveller-off');if(b){b.closest('.traveller').remove();tidy()}});tidy()})()</script>`;
  return layout({ ...ctx, indexable: false }, { title: "Traveller details", description: "Traveller details", active: "my-trips", path: "/", body });
}