export async function request(path,body){
 const response=await fetch('/api/tickets'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const raw=await response.text();let data;try{data=raw?JSON.parse(raw):{}}catch{throw Error(response.ok?'OpsMemory returned an invalid response.':`OpsMemory server error (${response.status}).`)}
 if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Check your input and retry.');
 return data;
}

export async function sessionRequest(path='',body){
 const response=await fetch('/api/session'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const raw=await response.text();let data;try{data=raw?JSON.parse(raw):{}}catch{throw Error(`Sign-in server error (${response.status}).`)}
 if(!response.ok)throw Error(data.detail||'Sign-in unavailable.');
 return data;
}

export async function assistantRequest(path,body){
 const response=await fetch('/api/assistant'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const raw=await response.text();let data;try{data=raw?JSON.parse(raw):{}}catch{throw Error(`Guided agent server error (${response.status}).`)}
 if(!response.ok)throw Error(data.detail||'The guided incident agent is unavailable.');
 return data;
}
