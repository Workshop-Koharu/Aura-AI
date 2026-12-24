const base=()=> (process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||"").replace(/\/+$/,"");
const key=()=>process.env.SUPABASE_SERVICE_ROLE_KEY||"";
export const isAdminApiConfigured=()=>!!(base()&&key());
export async function adminAuthRequest<T>(path:string,method="GET",body?:unknown):Promise<{data:T|null;error:string|null}>{
 if(!isAdminApiConfigured())return {data:null,error:"SUPABASE_SERVICE_ROLE_KEY is not configured"};
 try{
  const response=await fetch(base()+"/auth/v1/admin/"+path,{method,headers:{apikey:key(),Authorization:"Bearer "+key(),"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});
  const data=await response.json().catch(()=>null);
  if(!response.ok){
   const providerCode=typeof data?.code==="string"?data.code:"";
   return {data:null,error:"Supabase Auth admin request failed ("+response.status+")"+(providerCode?": "+providerCode:"")};
  }
  return {data:data as T,error:null};
 }catch{return {data:null,error:"Supabase Auth admin request failed"}}
}
