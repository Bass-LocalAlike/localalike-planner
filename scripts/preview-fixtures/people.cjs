// Shared synthetic cast and date helpers for every preview fixture. Nobody here is a real person.
const ME={name:'Mali Preview',email:'mali.preview@example.test',department:'marketing',title:'Marketing Lead'};
const PEOPLE=[ME,
 {name:'Somchai Sample',email:'somchai.sample@example.test',department:'sales',title:'Sales Head'},
 {name:'Niran Demo',email:'niran.demo@example.test',department:'marketing',title:'Content Creator'},
 {name:'Ploy Placeholder',email:'ploy.placeholder@example.test',department:'marketing',title:'Graphic Designer'},
 {name:'Krit Testcase',email:'krit.testcase@example.test',department:'operations',title:'Operations Coordinator'},
 {name:'Anong Fixture',email:'anong.fixture@example.test',department:'sales',title:'Sales Executive'},
 {name:'Tawan Mockup',email:'tawan.mockup@example.test',department:'projects',title:'Project Manager'},
 {name:'Dao Synthetic',email:'dao.synthetic@example.test',department:'finance',title:'Finance Officer'},
 {name:'Pim Example',email:'pim.example@example.test',department:'marketing',title:'Social Media Admin'},
 {name:'Lek Dummy',email:'lek.dummy@example.test',department:'operations',title:'Community Liaison'},
 {name:'Fah Prototype',email:'fah.prototype@example.test',department:'sales',title:'Sales Staff'},
 {name:'Chai Longname-Wongsakul Na Ayutthaya',email:'chai.longname@example.test',department:'central',title:'Executive Assistant to the Managing Director'},
];
const pad=n=>String(n).padStart(2,'0');
/** YYYY-MM-DD in Asia/Bangkok, offset in days from today. */
function day(offset=0){const now=new Date(Date.now()+7*3600e3+offset*864e5);return now.getUTCFullYear()+'-'+pad(now.getUTCMonth()+1)+'-'+pad(now.getUTCDate());}
/** ISO timestamp offset in days (and optional Bangkok hour/minute) from now. */
function iso(offset=0,hour,minute=0){if(hour===undefined)return new Date(Date.now()+offset*864e5).toISOString();return new Date(day(offset)+'T'+pad(hour)+':'+pad(minute)+':00+07:00').toISOString();}
const pick=(list,i)=>list[((i%list.length)+list.length)%list.length];
module.exports={ME,PEOPLE,day,iso,pick,pad};
