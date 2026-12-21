'use client';
import {useEffect,useState} from 'react';
// Thai wording for the People & Access screens. English text is the key, so an untranslated label still reads correctly.
const TH:Record<string,string>={
 'People & Access':'บุคลากรและสิทธิ์','Add member':'เพิ่มสมาชิก','Directory':'รายชื่อ','Organization':'โครงสร้างองค์กร','Access':'สิทธิ์การใช้งาน','Performance':'ผลการปฏิบัติงาน',
 'Search people…':'ค้นหาบุคลากร…','Department':'แผนก','Role':'บทบาท','Status':'สถานะ','List':'รายการ','Tree':'แผนผัง','Name':'ชื่อ','Position':'ตำแหน่ง','Team':'ทีม','Project':'โปรเจกต์','Access level':'ระดับสิทธิ์','Type':'ประเภท',
 'All departments':'ทุกแผนก','All roles':'ทุกบทบาท','All statuses':'ทุกสถานะ','All projects':'ทุกโปรเจกต์','All access levels':'ทุกระดับสิทธิ์','Internal and external':'ภายในและภายนอก','Internal':'ภายใน','External':'ภายนอก',
 'Columns':'คอลัมน์','Group by':'จัดกลุ่มตาม','No grouping':'ไม่จัดกลุ่ม','Clear filters':'ล้างตัวกรอง','More filters':'ตัวกรองเพิ่มเติม','Manager':'หัวหน้า','Email':'อีเมล','Employment':'การจ้างงาน','Projects':'โปรเจกต์',
 'Edit access':'แก้ไขสิทธิ์','View profile':'ดูโปรไฟล์','Preview access':'ดูตัวอย่างสิทธิ์','Remove sign-in':'ยกเลิกการเข้าสู่ระบบ','Edit organization':'แก้ไขข้อมูลองค์กร','Actions':'การทำงาน',
 'No one matches these filters.':'ไม่พบบุคลากรตามตัวกรองนี้','Loading people…':'กำลังโหลดรายชื่อ…','people':'คน','Unassigned':'ยังไม่ระบุ',
 'Profile':'โปรไฟล์','Permissions':'สิทธิ์','History':'ประวัติ','Company role':'บทบาทในบริษัท','Access preset':'ชุดสิทธิ์','Page permissions':'สิทธิ์รายหน้า','Project-specific access':'สิทธิ์รายโปรเจกต์',
 'Cancel':'ยกเลิก','Save changes':'บันทึกการเปลี่ยนแปลง','Review changes':'ตรวจสอบการเปลี่ยนแปลง','Back to editing':'กลับไปแก้ไข','Confirm and save':'ยืนยันและบันทึก','Saving…':'กำลังบันทึก…','Close':'ปิด',
 'No access':'ไม่มีสิทธิ์','View':'ดูได้','Edit':'แก้ไขได้','Allow sign-in':'อนุญาตให้เข้าสู่ระบบ','Selected projects only':'เฉพาะโปรเจกต์ที่เลือก','Search permissions…':'ค้นหาสิทธิ์…','Reset to role':'คืนค่าตามบทบาท',
 'From role':'ตามบทบาท','Changed':'ปรับเอง','Before':'ก่อน','After':'หลัง','Nothing has changed.':'ยังไม่มีการเปลี่ยนแปลง','You have unsaved changes.':'มีการแก้ไขที่ยังไม่ได้บันทึก','Discard changes':'ทิ้งการแก้ไข','Keep editing':'แก้ไขต่อ',
 'Reporting manager':'หัวหน้าสายงาน','Employment type':'ประเภทการจ้างงาน','Employee ID':'รหัสพนักงาน','Internal or external':'ภายในหรือภายนอก','No manager':'ไม่มีหัวหน้า','Account status':'สถานะบัญชี',
 'My profile':'โปรไฟล์ของฉัน','Display name':'ชื่อที่แสดง','Nickname':'ชื่อเล่น','Preferred language':'ภาษาที่ใช้','Contact number':'เบอร์ติดต่อ','Work contact':'ช่องทางติดต่องาน','Short introduction':'แนะนำตัวสั้น ๆ','Skills and expertise':'ทักษะและความเชี่ยวชาญ','Time zone':'เขตเวลา','Notifications':'การแจ้งเตือน','Appearance':'ธีม',
 'Change photo':'เปลี่ยนรูป','Upload photo':'อัปโหลดรูป','Remove photo':'ลบรูป','Use this photo':'ใช้รูปนี้','Zoom':'ขยาย','Managed by an administrator':'ดูแลโดยผู้ดูแลระบบ','Official work email':'อีเมลที่ทำงาน','Save profile':'บันทึกโปรไฟล์','System':'ตามระบบ','Light':'สว่าง','Dark':'มืด',
 'Not set up yet.':'ยังไม่เปิดใช้งาน','The employee performance management system is being prepared for a future update.':'ระบบบริหารผลการปฏิบัติงานของพนักงานกำลังเตรียมสำหรับการอัปเดตครั้งถัดไป',
 'HR Management':'งานบุคคล','Updating':'กำลังปรับปรุง','We\'re preparing a centralized workspace for HR services and employee management.':'เรากำลังเตรียมพื้นที่ทำงานกลางสำหรับงานบุคคลและการบริหารพนักงาน','Prepared for future development':'เตรียมไว้สำหรับการพัฒนาต่อ',
 'Existing leave request records':'รายการขอลาที่มีอยู่','Existing approval history':'ประวัติการอนุมัติที่มีอยู่','Existing HR database structure':'โครงสร้างฐานข้อมูลงานบุคคลที่มีอยู่','Team Management':'จัดการทีม',
 'Expand all':'ขยายทั้งหมด','Collapse all':'ย่อทั้งหมด','Fit':'พอดีจอ','Horizontal':'แนวนอน','Vertical':'แนวตั้ง','By department':'ตามแผนก','By reporting line':'ตามสายบังคับบัญชา','Add department':'เพิ่มแผนก','Add team':'เพิ่มทีม','Rename':'เปลี่ยนชื่อ','Move up':'เลื่อนขึ้น','Move down':'เลื่อนลง','Archive':'เก็บถาวร','Move to…':'ย้ายไป…','Confirm move':'ยืนยันการย้าย',
 'Exit preview':'ออกจากตัวอย่าง','Read-only preview':'ตัวอย่างแบบอ่านอย่างเดียว','Visible navigation':'เมนูที่มองเห็น','Accessible projects':'โปรเจกต์ที่เข้าถึงได้','Restricted information':'ข้อมูลที่ถูกจำกัด',
 'Active':'ใช้งาน','Inactive':'ไม่ใช้งาน','Owner':'เจ้าของ','Full':'เต็ม','Custom':'กำหนดเอง',
};
const KEY='la:lang';
export function language(){try{return localStorage.getItem(KEY)==='th'?'th':'en';}catch{return 'en';}}
export function setLanguage(value:string){try{if(value==='th')localStorage.setItem(KEY,'th');else localStorage.removeItem(KEY);}catch{}window.dispatchEvent(new Event('la:lang'));}
/** `t('Directory')` in the person's preferred language. */
export function useWords(){
 const [lang,setLang]=useState('en');
 useEffect(()=>{const sync=()=>setLang(language());sync();window.addEventListener('la:lang',sync);window.addEventListener('storage',sync);return()=>{window.removeEventListener('la:lang',sync);window.removeEventListener('storage',sync);};},[]);
 return (text:string)=>lang==='th'?TH[text]||text:text;
}
