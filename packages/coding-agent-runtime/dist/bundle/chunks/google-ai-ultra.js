import { createRequire as __piCreateRequire } from "node:module"; const require = __piCreateRequire(import.meta.url);
import{createServer}from"node:http";var LOGO_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" aria-hidden="true"><path fill="#F09082" d="M165.29 165.29H517.36V400H400V282.65H165.29Z"/><path fill="#4D9ABF" d="M165.29 282.65H282.65V400H400V517.36H282.65V634.72H165.29Z"/><path fill="#F1BE58" d="M517.36 400H634.72V634.72H517.36Z"/></svg>';function escapeHtml(value){return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}function renderPage(options){let title=escapeHtml(options.title),heading=escapeHtml(options.heading),message=escapeHtml(options.message),details=options.details?escapeHtml(options.details):void 0;return`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    :root {
      --text: #fafafa;
      --text-dim: #a1a1aa;
      --page-bg: #09090b;
      --font-sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";
      --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
    }
    * { box-sizing: border-box; }
    html { color-scheme: dark; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: var(--page-bg);
      color: var(--text);
      font-family: var(--font-sans);
      text-align: center;
    }
    main {
      width: 100%;
      max-width: 560px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .logo {
      width: 72px;
      height: 72px;
      display: block;
      margin-bottom: 24px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 28px;
      line-height: 1.15;
      font-weight: 650;
      color: var(--text);
    }
    p {
      margin: 0;
      line-height: 1.7;
      color: var(--text-dim);
      font-size: 15px;
    }
    .details {
      margin-top: 16px;
      font-family: var(--font-mono);
      font-size: 13px;
      color: var(--text-dim);
      white-space: pre-wrap;
      word-break: break-word;
    }
  </style>
</head>
<body>
  <main>
    <div class="logo">${LOGO_SVG}</div>
    <h1>${heading}</h1>
    <p>${message}</p>
    ${details?`<div class="details">${details}</div>`:""}
  </main>
</body>
</html>`}function oauthSuccessHtml(message){return renderPage({title:"Authentication successful",heading:"Authentication successful",message})}function oauthErrorHtml(message,details){return renderPage({title:"Authentication failed",heading:"Authentication failed",message,details})}function sendPage(response,status,html){response.writeHead(status,{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}),response.end(html)}async function startOAuthCallbackServer(options){let{providerName,signal}=options;if(signal?.aborted)throw new Error("Login cancelled");let resolveWait=()=>{},rejectWait=()=>{},waitPromise=new Promise((resolve,reject)=>{resolveWait=resolve,rejectWait=reject});waitPromise.catch(()=>{});let claimed=!1,settled=!1,timer,onAbort=()=>finish({error:new Error("Login cancelled")}),finish=result=>{settled||(settled=!0,timer&&clearTimeout(timer),signal?.removeEventListener("abort",onAbort),"error"in result?rejectWait(result.error):resolveWait(result.value))},server=createServer((request,response)=>{(async()=>{let url=new URL(request.url??"/","http://localhost");if(request.method!=="GET"||url.pathname!==options.path){sendPage(response,404,oauthErrorHtml("Callback route not found."));return}if(options.state!==void 0&&url.searchParams.get("state")!==options.state){sendPage(response,400,oauthErrorHtml("State mismatch."));return}if(claimed||settled){sendPage(response,409,oauthErrorHtml("This sign-in has already been handled."));return}let error=url.searchParams.get("error");if(error){let description=url.searchParams.get("error_description")??error;sendPage(response,400,oauthErrorHtml(`${providerName} authorization failed.`,description)),finish({error:new Error(`${providerName} authorization failed: ${description}`)});return}let code=url.searchParams.get("code");if(!code){sendPage(response,400,oauthErrorHtml("Missing authorization code."));return}claimed=!0;try{let value=await options.complete(code);sendPage(response,200,oauthSuccessHtml(`Signed in to ${providerName}. You may now close this page.`)),finish({value})}catch(error2){let failure=error2 instanceof Error?error2:new Error(String(error2));sendPage(response,502,oauthErrorHtml(`${providerName} sign-in failed.`,failure.message)),finish({error:failure})}})()});await new Promise((resolve,reject)=>{server.once("error",reject),server.listen(options.port,options.host,()=>{server.off("error",reject),resolve()})});let address=server.address();if(!address||typeof address=="string")throw server.close(),new Error("OAuth callback server did not bind to TCP");server.on("error",error=>finish({error})),signal?.addEventListener("abort",onAbort,{once:!0}),options.timeoutMs!==void 0&&(timer=setTimeout(()=>finish({error:new Error(`${providerName} sign-in timed out`)}),options.timeoutMs));let redirectHost=options.redirectHost??options.host;return{redirectUri:`http://${redirectHost.includes(":")?`[${redirectHost}]`:redirectHost}:${address.port}${options.path}`,wait:()=>waitPromise,cancel:()=>{claimed||finish({value:void 0})},close:()=>{finish({error:new Error("OAuth callback server closed")}),server.close(),server.closeAllConnections()}}}async function waitForCallbackOrManualInput(interaction,callback,prompt){let manualAbort=new AbortController,manualError,manual=interaction.prompt({type:"manual_code",...prompt,signal:manualAbort.signal}).then(input=>(callback?.cancel(),input)).catch(error=>{manualError=error instanceof Error?error:new Error(String(error)),callback?.cancel()});try{let value=await callback?.wait();if(manualError)throw manualError;if(value!==void 0)return{type:"callback",value};let input=await manual;if(manualError)throw manualError;return{type:"manual",input:input??""}}finally{manualAbort.abort()}}function base64urlEncode(bytes){let binary="";for(let byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=/g,"")}async function generatePKCE(){let verifierBytes=new Uint8Array(32);crypto.getRandomValues(verifierBytes);let verifier=base64urlEncode(verifierBytes),data=new TextEncoder().encode(verifier),hashBuffer=await crypto.subtle.digest("SHA-256",data),challenge=base64urlEncode(new Uint8Array(hashBuffer));return{verifier,challenge}}var AUTHORIZE_URL="https://accounts.google.com/o/oauth2/v2/auth",TOKEN_URL="https://oauth2.googleapis.com/token",QUOTA_SCOPE="https://www.googleapis.com/auth/generative-language.peruserquota",SCOPES=`openid email profile ${QUOTA_SCOPE}`,CALLBACK_PATH="/oauth2callback",CALLBACK_TIMEOUT_MS=600*1e3,SIGN_IN_AGAIN="Your Google AI Ultra plan sign-in is no longer valid. Run /login to sign in again.",UNPAID_SERVICES_TERMS_URL="https://ai.google.dev/gemini-api/terms#unpaid-services",encoder=new TextEncoder;function base64url(bytes){return Buffer.from(new Uint8Array(bytes)).toString("base64url")}function randomToken(byteLength){return base64url(crypto.getRandomValues(new Uint8Array(byteLength)))}async function createDpopKey(){let{privateKey}=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},!0,["sign"]),{kty,crv,x,y,d}=await crypto.subtle.exportKey("jwk",privateKey);if(!kty||!crv||!x||!y||!d)throw new Error("Failed to export DPoP key");return{kty,crv,x,y,d}}async function createDpopProof(key,claims){let{kty,crv,x,y}=key,header={typ:"dpop+jwt",alg:"ES256",jwk:{kty,crv,x,y}},{iat=Math.floor(Date.now()/1e3),...rest}=claims,payload={...rest,htm:"POST",htu:TOKEN_URL,iat},input=`${base64url(encoder.encode(JSON.stringify(header)))}.${base64url(encoder.encode(JSON.stringify(payload)))}`,signingKey=await crypto.subtle.importKey("jwk",key,{name:"ECDSA",namedCurve:"P-256"},!1,["sign"]),signature=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},signingKey,encoder.encode(input));return`${input}.${base64url(signature)}`}async function postToken(client,params,dpop,signal){let response=await fetch(TOKEN_URL,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json",DPoP:dpop},body:new URLSearchParams({...params,client_id:client.clientId,client_secret:client.clientSecret}),signal:AbortSignal.any([signal,AbortSignal.timeout(3e4)])}),text=await response.text(),body;try{body=JSON.parse(text)}catch{body={error:`HTTP ${response.status}`,error_description:text}}let serverTime=Date.parse(response.headers.get("date")??"");return{status:response.status,body,nonce:response.headers.get("dpop-nonce")??void 0,serverTime:Number.isNaN(serverTime)?void 0:Math.floor(serverTime/1e3)}}function describeTokenError(prefix,status,body){return new Error(`${prefix}: ${status} ${body.error??""} ${body.error_description??""}`.trim())}function checkIdToken(idToken,nonce,clientId){if(!idToken)throw new Error("Google sign-in returned no ID token");let claims=JSON.parse(Buffer.from(idToken.split(".")[1]??"","base64url").toString("utf8")),issuerOk=claims.iss==="https://accounts.google.com"||claims.iss==="accounts.google.com",notExpired=(claims.exp??0)*1e3>Date.now()-6e4;if(!issuerOk||claims.aud!==clientId||claims.nonce!==nonce||!notExpired)throw new Error("Google sign-in returned an ID token that failed validation")}async function login(client,interaction){let{verifier,challenge}=await generatePKCE(),state=randomToken(32),nonce=randomToken(32),dpopKey=await createDpopKey(),finish=code=>finishSignIn(client,code,{verifier,nonce,dpopKey,redirectUri:callback.redirectUri},interaction),callback=await startOAuthCallbackServer({providerName:"Google AI Ultra plan",host:"127.0.0.1",port:0,path:CALLBACK_PATH,state,complete:finish,signal:interaction.signal,timeoutMs:CALLBACK_TIMEOUT_MS});try{let params=new URLSearchParams({client_id:client.clientId,redirect_uri:callback.redirectUri,response_type:"code",scope:SCOPES,code_challenge:challenge,code_challenge_method:"S256",state,nonce});interaction.notify({type:"auth_url",url:`${AUTHORIZE_URL}?${params.toString()}`}),interaction.notify({type:"info",message:"Requests on the Google AI Ultra plan follow Google's Unpaid Services terms: Google may log and review prompts and responses.",links:[{label:"Unpaid Services terms",url:UNPAID_SERVICES_TERMS_URL}]});let result=await waitForCallbackOrManualInput(interaction,callback,{message:"Continue with Google in your browser. If the browser is on another machine, paste the final URL from its address bar here:",placeholder:callback.redirectUri});if(result.type==="callback")return result.value;let url=new URL(result.input.trim());if(url.searchParams.get("state")!==state)throw new Error("Sign-in state mismatch");let error=url.searchParams.get("error");if(error==="access_denied")throw new Error("Sign-in was canceled");if(error)throw new Error(`Google sign-in failed: ${error}`);let code=url.searchParams.get("code");if(!code)throw new Error("Missing authorization code");return await finish(code)}finally{callback.close()}}async function finishSignIn(client,code,session,interaction){interaction.notify({type:"progress",message:"Finishing sign-in..."});let jti=base64url(await crypto.subtle.digest("SHA-256",encoder.encode(code))),{status,body}=await postToken(client,{grant_type:"authorization_code",code,code_verifier:session.verifier,redirect_uri:session.redirectUri},await createDpopProof(session.dpopKey,{jti}),interaction.signal);if(status!==200||!body.access_token||!body.refresh_token)throw describeTokenError("Google sign-in failed",status,body);if(!(body.scope??"").split(" ").includes(QUOTA_SCOPE))throw new Error("Google did not grant access to the Google AI Ultra plan. Try signing in again.");return checkIdToken(body.id_token,session.nonce,client.clientId),{type:"oauth",access:body.access_token,refresh:body.refresh_token,expires:accessExpiry(body),dpopKey:session.dpopKey}}async function refresh(client,credential,signal){let dpopKey=readDpopKey(credential),proof={...typeof credential.dpopNonce=="string"&&{nonce:credential.dpopNonce}},result=await postRefresh(client,credential.refresh,dpopKey,proof,signal);for(let retry=0;retry<2;retry++){if(result.body.error==="use_dpop_nonce"&&result.nonce&&proof.nonce!==result.nonce)proof.nonce=result.nonce;else if(result.body.error==="invalid_dpop_proof"&&proof.iat===void 0&&result.serverTime)proof.iat=result.serverTime;else break;result=await postRefresh(client,credential.refresh,dpopKey,proof,signal)}let{status,body,nonce}=result;if(status!==200||!body.access_token)throw body.error==="invalid_grant"||body.error==="unauthorized_client"?new Error(SIGN_IN_AGAIN):describeTokenError("Google token refresh failed",status,body);let dpopNonce=nonce??proof.nonce;return{...credential,access:body.access_token,expires:accessExpiry(body),...dpopNonce&&{dpopNonce}}}function readDpopKey(credential){let key=credential.dpopKey;if(![key?.kty,key?.crv,key?.x,key?.y,key?.d].every(field=>typeof field=="string"))throw new Error(SIGN_IN_AGAIN);return key}async function postRefresh(client,refreshToken,dpopKey,claims,signal){let proof=await createDpopProof(dpopKey,{jti:randomToken(24),...claims});return postToken(client,{grant_type:"refresh_token",refresh_token:refreshToken},proof,signal)}function accessExpiry(body){return Date.now()+(body.expires_in??3599)*1e3}function createGoogleAiUltraOAuth(client){return{name:"Google AI Ultra plan",isSubscription:!0,loginLabel:"Sign in with Google (AI Ultra)",signedInLabel:"Google AI Ultra plan connected",login:interaction=>login(client,interaction),refresh:(credential,signal)=>refresh(client,credential,signal),async toAuth(credential){return{headers:{Authorization:`Bearer ${credential.access}`}}}}}export{createGoogleAiUltraOAuth};
