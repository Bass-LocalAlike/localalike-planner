// Small behaviours of single pages: prices on a booking form, photographs, copy buttons, travellers, reviews.
// They live here because the website's security policy refuses scripts written into a page (proxy.ts).
(function(){
// Web fonts load beside the page and are switched on once they have arrived.
document.querySelectorAll('link[data-late]').forEach(function(l){function on(){l.media='all'}if(l.sheet)on();else l.addEventListener('load',on,{once:true})});

// The live price: one server quote for the preview and the payment.
document.querySelectorAll('[data-price-widget]').forEach(function(note){
 var f=note.closest('form'),
 total=f.querySelector('[data-total]'),old=f.querySelector('[data-subtotal]'),seq=0,timer,lastChoice,th=!!note.dataset.th,group=!!note.dataset.group;
 function money(v){return '฿'+(v/100).toLocaleString('en-US',{maximumFractionDigits:2})}
 function refresh(event){
  if(group&&event&&!['option','date','guests','coupon','points'].includes(event.target.name))return;
  // Leaving a number field fires change just before click. Keep the valid submit button enabled.
  if(group){
   var choice=JSON.stringify(['option','date','guests','coupon','points'].map(function(k){
    var field=f.elements.namedItem(k);return field&&[field.value,field.checked];
   }));
   if(lastChoice===choice)return;
   lastChoice=choice;
  }
  clearTimeout(timer);var id=++seq;
  if(group){
   var opt=f.elements.option.selectedOptions[0],service=f.querySelector('[data-service]');
   if(service&&opt){service.textContent=opt.textContent;f.elements.guests.max=opt.dataset.limit}
   if(total)total.textContent='—';
   if(old)old.hidden=true;
   var submit=f.querySelector('button[type=submit]');
   if(submit)submit.disabled=true;
   if(!f.elements.date.value){note.textContent=th?'เลือกวันเพื่อดูราคา':'Select a date to see the total';return}
   if(!f.elements.date.validity.valid||!f.elements.guests.validity.valid){note.textContent=th?'ตรวจสอบวันและจำนวนผู้เดินทาง':'Check the date and group size (1–'+f.elements.guests.max+').';return}
   note.textContent='';
  }
  timer=setTimeout(function(){
   if(group&&!f.elements.date?.value){note.textContent=th?'เลือกวันเพื่อดูราคา':'Select a date to see the total';return}
   var q=new URLSearchParams();
   new FormData(f).forEach(function(v,k){if(['trip','option','guests','date','count','coupon','points','lang'].includes(k))q.append(k,v)});
   var count=Number(q.get('guests')),button=f.querySelector('button[type=submit]');
   var custom=document.getElementById('group-enquiry');
   if(custom)custom.hidden=true;
   if(old)old.hidden=true;
   if(total)total.textContent='…';
   if(button)button.disabled=true;
   note.textContent='';
   fetch('/api/site/checkout?'+q,{credentials:'same-origin'}).then(function(r){if(!r.ok)throw Error();return r.json()}).then(function(d){
    if(id!==seq)return;
    var points=f.querySelector('[data-points]');
    if(points)points.hidden=!(q.has('points')||d.signedIn&&d.rate&&d.balance>=d.rate);
    if(!d.ok||d.couponProblem||d.pointsProblem){
     if(total)total.textContent='—';
     if(d.custom&&custom){
       custom.hidden=false;var form=custom.querySelector('form');form.elements.guests.value=count;
       form.elements.date.value=d.day||q.get('date')||'';
     }
     if(group&&d.custom&&button&&!f.action.endsWith("/checkout"))button.disabled=false;
     note.textContent=d.full?(th?'จำนวนที่ว่างไม่พอ กรุณาเลือกวันอื่น':'Too few places left. Choose another date or fewer travellers.'):d.custom?(th?'กรุณาขอใบเสนอราคา':'Request a custom quote') : d.restricted?(th?'ไม่สามารถใช้ส่วนลดร่วมกันได้':'Remove the coupon or points to use this rate.') : d.couponProblem||d.pointsProblem||(th?'ตรวจสอบวันที่และจำนวนผู้เดินทาง':'Check travel date and group size.');
     return;
    }
    if(button)button.disabled=false;
    var base=d.subtotal+(d.groupSaving||0),saved=base-d.total;
    if(total)total.textContent=money(d.total);
    if(old&&saved>0){old.hidden=false;old.textContent=money(base)}
    var parts=[money(d.total/count)+(th?' / คน':' / person')];
    if(group&&!total)parts.unshift(money(d.total)+(th?' รวม':' total'));
    if(saved>0)parts.push((th?'ประหยัด ':'Save ')+money(saved)+' ('+Number((100*saved/base).toFixed(2))+'%)');
    if(d.hint&&!(d.pointsDiscount||d.couponDiscount))parts.push(th?'เพิ่ม '+d.hint.extra+' คน รับส่วนลด '+d.hint.percent+'%':'Add '+d.hint.extra+' to unlock '+d.hint.percent+'% off');
    note.textContent=parts.join(' · ');
   }).catch(function(){if(id===seq){lastChoice=null;if(total)total.textContent='—';note.textContent=th?'กรุณาลองใหม่':'Price unavailable. Change a field to retry.'}});
  },320)
 }
 f.addEventListener('input',refresh);f.addEventListener('change',refresh);refresh();
});

// Coupon and points on a form without the live price.
(function(){if(!document.querySelector('#book [data-promo-quote]'))return;var f=document.getElementById('book');if(!f||!/checkout$/.test(f.action))return;var t=f.querySelector('[data-total]'),s=f.querySelector('[data-subtotal]'),n=f.querySelector('[data-promo-note]'),pl=f.querySelector('[data-points]'),pt=f.querySelector('[data-points-text]'),use=pt.textContent,code=f.querySelector('[name=coupon]').previousElementSibling.textContent,timer,seq=0;
function b(v){return '฿'+(v/100).toLocaleString('en-US',{maximumFractionDigits:2})}
function go(){clearTimeout(timer);timer=setTimeout(function(){var q=new URLSearchParams();new FormData(f).forEach(function(v,k){if(['trip','option','guests','date','count','coupon','points','lang'].indexOf(k)>-1)q.append(k,v)});if(!q.has('points'))q.set('points','');var id=++seq;fetch('/api/site/checkout?'+q,{credentials:'same-origin'}).then(function(r){return r.json()}).then(function(d){if(id!==seq||!d||!d.ok)return;var off=d.couponDiscount+d.pointsDiscount;s.hidden=!off;if(off){s.textContent=b(d.subtotal);t.textContent=b(d.total)}
if(d.signedIn&&d.rate&&d.balance>=d.rate){pl.hidden=false;pt.textContent=use+' · '+d.balance.toLocaleString('en-US')+(d.pointsUsed?' (−'+b(d.pointsDiscount)+')':'')}else pl.hidden=true;
var msg=[];if(d.couponDiscount)msg.push(code+' −'+b(d.couponDiscount));if(d.couponProblem)msg.push(d.couponProblem);if(d.pointsProblem&&!pl.hidden)msg.push(d.pointsProblem);n.textContent=msg.join(' · ');n.dataset.tone=d.couponProblem||d.pointsProblem?'warn':'ok'})["catch"](function(){})},350)}
f.addEventListener('input',go);f.addEventListener('change',go);go()})();

// The price and date of the chosen option.
document.querySelectorAll('#book[data-options]').forEach(function(f){var o=f.elements.option,g=f.elements.guests,d=f.querySelector('[data-date-field]'),t=f.querySelector('[data-total]');function u(){var s=o.options[o.selectedIndex],n=Math.max(1,Math.min(Number(f.dataset.options),parseInt(g.value,10)||1));var rs=Array.from(f.querySelectorAll('[data-rate]'));if(rs.length)g.value=rs.reduce((a,r)=>a+Number(r.value),0);t.textContent='฿'+(rs.length?rs.reduce((a,r)=>a+Number(r.dataset.rate)*Number(r.value),0):Number(s.dataset.price)*n).toLocaleString('th-TH');if(d){var need=s.dataset.dated==='0';d.hidden=!need;d.querySelector('input,select').required=need}}o.addEventListener('change',u);f.addEventListener('input',u);u()});

// Children on a booking by traveller type: a date of birth and an age each, and enough adults.
document.querySelectorAll('#book [data-children]').forEach(function(box){var f=box.closest('form'),d=box.dataset,under=Number(d.under),first=box.querySelector('.book-child'),model=first?first.cloneNode(true):null;
function travelDay(){var o=f.elements.option,s=o&&o.options?o.options[o.selectedIndex]:null,date=f.elements.date;return date&&date.value&&(!s||s.dataset.dated==='0')?date.value:d.today}
function ageOn(born,day){return Number(day.slice(0,4))-Number(born.slice(0,4))-(day.slice(5)<born.slice(5)?1:0)}
function part(set,name){return set.querySelector('[name='+name+']')}
function bornOf(set){var y=part(set,'child_year').value,m=part(set,'child_month').value,day=part(set,'child_day').value;if(!y||!m||!day)return'';var made=new Date(y+'-'+m+'-'+day+'T00:00:00Z');return isNaN(made)||made.toISOString().slice(8,10)!==day?'bad':y+'-'+m+'-'+day}
function option(v,t){var o=document.createElement('option');o.value=v;o.textContent=t;return o}
function list(name,hint,values){var s=document.createElement('select');s.name=name;s.required=true;s.setAttribute('aria-label',hint);s.append(option('',hint));values.forEach(function(v){s.append(option(v,v))});return s}
function two(n){return(n<10?'0':'')+n}
function blank(){if(model)return model.cloneNode(true);var set=document.createElement('fieldset');set.className='book-child';set.append(document.createElement('legend'));
var born=document.createElement('div'),label=document.createElement('span'),row=document.createElement('div'),year=Number(d.today.slice(0,4)),days=[],months=[],years=[];born.className='field book-born';born.setAttribute('role','group');born.setAttribute('aria-label',d.born);label.textContent=d.born;
for(var i=1;i<=31;i++)days.push(two(i));for(i=1;i<=12;i++)months.push(two(i));for(i=0;i<=under;i++)years.push(String(year-i));row.append(list('child_day','DD',days),list('child_month','MM',months),list('child_year','YYYY',years));born.append(label,row);
var age=document.createElement('label'),text=document.createElement('span'),input=document.createElement('input');age.className='field';text.textContent=d.age;input.type='number';input.name='child_age';input.required=true;input.min=0;input.max=under-1;input.inputMode='numeric';age.append(text,input);set.append(born,age);model=set.cloneNode(true);return set}
function check(){var day=travelDay();box.querySelectorAll('.book-child').forEach(function(set){var born=bornOf(set),age=part(set,'child_age'),year=part(set,'child_year'),dayList=part(set,'child_day'),real=born&&born!=='bad'&&born<=day?ageOn(born,day):null;
if(real!==null&&document.activeElement!==age&&!age.dataset.typed)age.value=real;
dayList.setCustomValidity(born==='bad'||born>day?d.bad:'');year.setCustomValidity(real!==null&&real>=under?d.tooOld:'');age.setCustomValidity(real!==null&&real<under&&age.value!==''&&Number(age.value)!==real?d.mismatch:'')});
var adults=Array.from(f.querySelectorAll('[data-adult]')),sum=adults.reduce(function(a,i){return a+(Number(i.value)||0)},0);if(adults[0])adults[0].setCustomValidity(sum<Number(d.adults)?d.needAdult:'')}
function build(){var names=['child_day','child_month','child_year','child_age'],kept=Array.from(box.querySelectorAll('.book-child')).map(function(set){return names.map(function(n){return part(set,n).value})}),n=0;box.textContent='';
f.querySelectorAll('[data-child]').forEach(function(i){for(var k=0;k<Math.min(20,Math.max(0,parseInt(i.value,10)||0));k++){var set=blank();names.forEach(function(name,x){part(set,name).value=kept[n]?kept[n][x]:''});set.querySelector('legend').textContent=d.child+' '+(n+1)+' · '+i.dataset.child;box.append(set);n++}});box.hidden=!n;check()}
f.addEventListener('input',function(e){var name=e.target.name;if(name==='count')build();else{if(name==='child_age')e.target.dataset.typed=e.target.value===''?'':'1';if(/^child_(day|month|year)$/.test(name))part(e.target.closest('.book-child'),'child_age').dataset.typed='';check()}});f.addEventListener('change',check);build()});

// Trip photographs.
document.querySelectorAll('.thumb').forEach(function(b){b.addEventListener('click',function(){document.getElementById('gallery-main').src=b.dataset.full;document.querySelectorAll('.thumb').forEach(function(x){x.classList.toggle('is-active',x===b)})})});

// The travellers form.
(function(){var box=document.getElementById('people'),add=document.getElementById('add-person');if(!box||!add)return;var max=Number(box.dataset.max);function tidy(){var all=box.querySelectorAll('.traveller');all.forEach(function(f,i){var l=f.querySelector('legend');l.textContent=l.textContent.replace(/\d+/,i+1);f.querySelector('.traveller-off').hidden=all.length<2});add.hidden=all.length>=max}
add.addEventListener('click',function(){var copy=box.querySelector('.traveller').cloneNode(true);var used=Array.from(box.querySelectorAll('input[name=row]')).map(function(x){return Number(x.value)||0}),row=Math.max.apply(null,used)+1;copy.querySelectorAll('input,select,textarea').forEach(function(x){if(x.name==='row')x.value=row;else if(x.type==='radio'||x.type==='checkbox'){x.checked=false;x.removeAttribute('checked')}else x.value='';x.name=x.name.replace(/^qp_\d+_/,'qp_'+row+'_')});box.append(copy);tidy();copy.querySelector('input[name=first]').focus()});
box.addEventListener('click',function(e){var b=e.target.closest('.traveller-off');if(b){b.closest('.traveller').remove();tidy()}});tidy()})();

// Copy buttons: the link is on the button, or in the field before it.
document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){
  var i=b.dataset.copy?null:b.previousElementSibling,done=function(){if(b.dataset.copied)b.textContent=b.dataset.copied};
  if(i)i.select();
  (navigator.clipboard?navigator.clipboard.writeText(i?i.value:b.dataset.copy):Promise.reject()).then(done,function(){if(i&&document.execCommand('copy'))done()});
})});
document.querySelectorAll('input[data-select]').forEach(function(i){['focus','click'].forEach(function(e){i.addEventListener(e,function(){i.select()})})});

// Long reviews.
document.querySelectorAll('.rv-more').forEach(function(b){var more=b.textContent;b.addEventListener('click',function(){var open=b.previousElementSibling.classList.toggle('is-open');b.setAttribute('aria-expanded',open);b.textContent=open?b.dataset.less:more})});
})();
