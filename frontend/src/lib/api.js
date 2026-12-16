export async function request(path,body){
 const response=await fetch('/api/tickets'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 let data;try{data=await response.json()}catch{throw Error('OpsMemory couldn’t reach the server.')}
 if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Check your input and retry.');
 return data;
}

export async function sessionRequest(path='',body){
 const response=await fetch('/api/session'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await response.json();
 if(!response.ok)throw Error(data.detail||'Sign-in unavailable.');
 return data;
}

export async function assistantRequest(path,body){
 const response=await fetch('/api/assistant'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json();
 if(!response.ok)throw Error(data.detail||'The guided incident agent is unavailable.');
 return data;
}
