/* Private admin capability. alarm.html#<capability> stores it on this device so the
   sail-plan editor and maintenance log can save. Without it every page is view-only. */
(()=>{
  'use strict';
  const STORE='kisero.adminKey',valid=k=>typeof k==='string'&&/^[a-f0-9]{64}$/.test(k);
  const read=()=>{try{const k=localStorage.getItem(STORE);return valid(k)?k:'';}catch{return '';}};
  function remember(k){if(!valid(k))return false;try{localStorage.setItem(STORE,k);return true;}catch{return false;}}
  function forget(){try{localStorage.removeItem(STORE);}catch{}}
  const headers=()=>({Authorization:'Bearer '+read(),'Content-Type':'application/json'});
  window.KiseroAdmin=Object.freeze({valid,key:read,available:()=>!!read(),remember,forget,headers});
})();
