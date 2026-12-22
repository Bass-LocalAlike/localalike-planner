/* Share or copy the departure's group survey link. The link carries no personal or booking details. */
(function(){
var note=document.querySelector("[data-copied]");
function copy(u){(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){if(note)note.hidden=false;}).catch(function(){window.prompt("",u);});}
document.addEventListener("click",function(e){var s=e.target.closest("[data-share]"),c=e.target.closest("[data-copy]");
 if(s){var u=s.getAttribute("data-share");if(navigator.share)navigator.share({title:document.title,url:u}).catch(function(){});else copy(u);}
 if(c)copy(c.getAttribute("data-copy"));});
})();
