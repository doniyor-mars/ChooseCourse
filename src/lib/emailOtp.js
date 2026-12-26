export async function emailOtp(action,email,token) {
  let response,data
  const failure=action==='verify'?'verify_failed':'send_failed'
  try {
    response=await fetch('/api/otp',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,email,token}),signal:AbortSignal.timeout(45000),
    })
    data=await response.json()
  } catch {
    throw Object.assign(Error(),{code:failure})
  }
  if(!response.ok) throw Object.assign(Error(),{
    status:response.status,code:data.code,retry:Number(response.headers.get('Retry-After'))||60,
  })
  if(action==='verify' && data.access_token && data.refresh_token)
    return {access_token:data.access_token,refresh_token:data.refresh_token}
  if(data.sent!==true || action==='verify') throw Object.assign(Error(),{code:failure})
}
