import type {Storage} from './core/save';

type WechatStorage={getStorageSync?(key:string):unknown;setStorageSync?(key:string,value:string):void};
/** Resolve lazily: browser localStorage access itself may throw. Never hide a
 * platform read/write failure by silently switching to a different save store. */
export function platformStorage(wechat:()=>WechatStorage|null,fallback:()=>Storage,legacyStringsOnly=false):Storage{
 return {
  getItem(key){
   const api=wechat();
   if(typeof api?.getStorageSync==='function'){
    const value=api.getStorageSync(key);
    // Keep both existing contracts: formal saves protect malformed truthy data;
    // legacy Book ignored non-string WeChat records before this adapter existed.
    return legacyStringsOnly?(typeof value==='string'&&value?value:null):(value||null) as string|null;
   }
   return fallback().getItem(key);
  },
  setItem(key,value){const api=wechat();if(typeof api?.setStorageSync==='function')api.setStorageSync(key,value);else fallback().setItem(key,value);}
 };
}
