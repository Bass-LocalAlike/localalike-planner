/**
 * The one review component for the website (trip, home, community, stories, product pages).
 * It only ever receives reviews from publicReviews(): published, approved by the owner account,
 * current version and live consent. Satisfaction scores are never derived from these testimonials.
 */
import type {PublicReview} from './model';
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
export const reviewMediaUrl=(id:string)=>'/api/site/survey?media='+encodeURIComponent(id);
export function reviewCards(reviews:PublicReview[],opts:{thai:boolean;heading?:string;showTrip?:boolean;tripHref?:(slug:string)=>string}){
 if(!reviews.length)return '';
 const t=(en:string,th:string)=>opts.thai?th:en;
 const card=(r:PublicReview)=>{const long=r.text.length>320;
  const media=r.media.length?`<div class="rv-media" data-count="${r.media.length}">${r.media.map((m,i)=>m.kind==='video'?`<video src="${reviewMediaUrl(m.id)}" controls playsinline preload="none" aria-label="${t('Traveller video','วิดีโอจากนักเดินทาง')} ${i+1}"></video>`:`<img src="${reviewMediaUrl(m.id)}" loading="lazy" decoding="async" alt="${t('Photo shared by','รูปจาก')} ${esc(r.name)}">`).join('')}</div>`:'';
  return `<figure class="rv-card${r.featured?' is-featured':''}">${media}${r.rating?`<p class="rv-stars" aria-label="${r.rating}/5">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</p>`:''}<blockquote class="rv-text${long?' is-long':''}"><p>${esc(r.text).replace(/\n+/g,'</p><p>')}</p></blockquote>${long?`<button type="button" class="rv-more" aria-expanded="false">${t('Read more','อ่านต่อ')}</button>`:''}<figcaption><strong>${esc(r.name)}</strong>${r.location?`<span>${esc(r.location)}</span>`:''}${opts.showTrip&&r.tripTitle?(opts.tripHref?`<a href="${esc(opts.tripHref(r.tripSlug))}">${esc(r.tripTitle)}</a>`:`<span>${esc(r.tripTitle)}</span>`):''}</figcaption></figure>`;};
 return `<section class="block rv" aria-labelledby="rv-h"><h2 id="rv-h">${esc(opts.heading||t('What travellers say','เสียงจากนักเดินทาง'))}</h2><div class="rv-track">${reviews.map(card).join('')}</div><script>document.querySelectorAll('.rv-more').forEach(function(b){b.addEventListener('click',function(){var q=b.previousElementSibling;var open=q.classList.toggle('is-open');b.setAttribute('aria-expanded',open);b.textContent=open?${JSON.stringify(t('Show less','ย่อ'))}:${JSON.stringify(t('Read more','อ่านต่อ'))};});});</script></section>`;
}
