import express from "express";
import * as oidc from "openid-client";
import { randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import { Client } from "ldapts";
import { getLoginPolicy } from "../Auth/providerPolicy.js";
import { getADFSClient, generateAuthState, generateCodeChallenge } from "../Auth/adfs.js";
import { getLDAPUserDetails } from "../API/login.js";
import { getLocalAdministrator, getProviderConfigurationForValidation } from "../Database/Queries/Authentication.js";
import { verifyLocalAdminPassword } from "../Auth/localAdmin.js";
import { resolvePermissions } from "../Auth/resolvePermissions.js";
const router=express.Router();
export default router;
const SITE="https://intweb.maets.net";
const CA=new URL("../certs/MAETS-AD19-ROOT-CA.cer",import.meta.url);
function isInfrastructureError(error) {
  // openid-client wraps an HTTP 5xx from discovery in a ClientError whose
  // .code is OAUTH_RESPONSE_IS_NOT_CONFORM and whose .cause is the Response.
  // Treat this as an outage; never treat 4xx auth denials as failover triggers.
  const visited = new Set();
  let current = error;
  while (current && typeof current === "object" && !visited.has(current)) {
    visited.add(current);
    const status = Number(current.status ?? current.statusCode ?? current.response?.status);
    if (Number.isInteger(status) && status >= 500 && status <= 599) return true;
    const code = String(current.code || "");
    if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH",
         "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN", "ADFS_UNAVAILABLE",
         "ABORT_ERR", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT"].includes(code)) return true;
    current = current.cause;
  }
  return /timeout|connect|socket hang up|temporary server failure/i.test(String(error?.message || ""));
}
// Check the actual AD FS authorization endpoint before sending a user's browser there.
// A cached OIDC discovery document alone does not establish that AD FS is online.
// Treat authentication responses (including 400/401/403/405) as reachable. Only
// transport failures and HTTP 5xx signify an infrastructure outage.
async function assertADFSAvailable() {
  const { config } = await getADFSClient();
  const endpoint = config.serverMetadata().authorization_endpoint;
  if (!endpoint) throw new Error("AD FS authorization endpoint not present in discovery metadata");
  const target = new URL(endpoint);
  if (target.protocol !== "https:") throw new Error("AD FS authorization endpoint must use HTTPS");
  await new Promise((resolve, reject) => {
    const probe = https.request(target, { method: "HEAD", timeout: 4000 }, response => {
      response.resume();
      if (response.statusCode >= 500) {
        const error = new Error(`AD FS authorization endpoint returned HTTP ${response.statusCode}`);
        error.code = "ADFS_UNAVAILABLE";
        reject(error);
      } else {
        resolve();
      }
    });
    probe.on("timeout", () => probe.destroy(Object.assign(new Error("AD FS connection timed out"), { code: "ETIMEDOUT" })));
    probe.on("error", reject);
    probe.end();
  });
}
function currentPrincipal(req){return Boolean(req.session?.user);}
async function loginPage(req,res,provider,error=""){
  req.session.passwordLoginProvider=provider;
  req.session.loginError=error;
  await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
  return res.redirect(`${SITE}${provider==="LOCAL"?"/login/admin":"/login"}`);
}
function isJsonRequest(req){return req.is("application/json");}
async function passwordError(req,res,provider,message,status=401){
  if(isJsonRequest(req)){
    req.session.passwordLoginCsrf=randomBytes(32).toString("hex");
    await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
    return res.status(status).json({error:message,csrfToken:req.session.passwordLoginCsrf});
  }
  return loginPage(req,res,provider,message);
}
function compareToken(a,b){
  if (typeof a!=="string"||typeof b!=="string"||!/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b))return false;
  return timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));
}
async function establishSession(req,user,idToken=null){
  await new Promise((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));
  req.session.user=user;
  req.session.authProvider=user.authProvider;
  if(idToken)req.session.idToken=idToken;
  await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
}
function fromLDAP(u,provider){return {
  username:u.username, displayName:u.displayName,email:u.email,groups:u.groups,dn:u.dn,
  givenName:u.givenName,sn:u.sn,employeeID:u.employeeID,department:u.department,
  manager:u.manager,title:u.title,authProvider:provider
};}
async function directoryUser(username,provider){
  const u=await getLDAPUserDetails(username);
  const user=fromLDAP(u,provider);
  // Permission lookup must not take a working AD/AD FS login offline.
  // On directory/database errors grant nothing; never reuse stale permissions.
  try {
    user.permissions = await resolvePermissions(user);
  } catch (error) {
    console.error("Permission resolution failed; issuing session with no permissions:", error);
    user.permissions = [];
  }
  return user;
}
async function startADFS(req,res){
  const {config,settings,fingerprint}=await getADFSClient();
  const {state,nonce,codeVerifier}=generateAuthState();
  req.session.oidcState=state;req.session.oidcNonce=nonce;
  req.session.codeVerifier=codeVerifier;req.session.oidcFingerprint=fingerprint;
  req.session.authInProgress=true;
  await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
  const url=oidc.buildAuthorizationUrl(config,{redirect_uri:settings.ADFS_REDIRECT_URI,
    scope:"openid profile email",code_challenge:await generateCodeChallenge(codeVerifier),
    code_challenge_method:"S256",state,nonce});
  res.redirect(url.href);
}
// Login options are server-selected; the normal page never exposes a provider selector.
async function sendLoginOptions(req,res,next,admin=false){
  try{
    if(currentPrincipal(req))return res.json({authenticated:true});
    const policy=await getLoginPolicy();
    let provider = admin
      ? (policy.available.has("LOCAL") ? "LOCAL" : "")
      : (policy.primary === "LOCAL" ? "" : policy.primary);
    let outageMessage = "";
    if (!admin && policy.primary === "ADFS" && policy.failover) {
      try { await assertADFSAvailable(); }
      catch (error) {
        if (!isInfrastructureError(error)) throw error;
        provider = "AD";
        outageMessage = "AD FS is unavailable. Sign in with Active Directory.";
      }
    }
    req.session.passwordLoginProvider=provider;
    req.session.passwordLoginCsrf=randomBytes(32).toString("hex");
    const message=req.session.loginError||outageMessage;
    delete req.session.loginError;
    await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
    res.set("Cache-Control","no-store").json({authenticated:false,preferred:provider,
      csrfToken:req.session.passwordLoginCsrf,
      adminOnly: !admin && policy.primary === "LOCAL",
      message:message||(admin&&!provider?"Local Administrator is disabled.":"")});
  }catch(e){next(e);}
}
router.get("/options",(req,res,next)=>sendLoginOptions(req,res,next,false));
router.get("/admin/options",(req,res,next)=>sendLoginOptions(req,res,next,true));
router.get("/login",async(req,res,next)=>{
  try{
    if(currentPrincipal(req))return res.redirect(SITE);
    const policy=await getLoginPolicy();
    if(policy.primary==="ADFS"){
      try{
        if (policy.failover) await assertADFSAvailable();
        return await startADFS(req,res);
      }
      catch(e){
        if(policy.failover&&isInfrastructureError(e))return loginPage(req,res,"AD","AD FS is unavailable. Sign in with Active Directory.");
        throw e;
      }
    }
    return res.redirect(`${SITE}${policy.primary==="LOCAL"?"/login/admin":"/login"}`);
  }catch(e){next(e);}
});
// An enabled local provider is always selectable from the main login route if chosen by policy;
// nonprimary providers are not advertised or bypassed by arbitrary query params.
router.post("/password",async(req,res,next)=>{
  const origin=req.get("origin");
  if(origin!==SITE)return res.status(403).send("Invalid origin");
  try{
    const {username,password,csrf}=req.body||{};
    if(!compareToken(csrf,req.session?.passwordLoginCsrf)){
      return res.status(403).json({error:"Invalid login request. Refresh and try again."});
    }
    delete req.session.passwordLoginCsrf;
    const policy=await getLoginPolicy();
    const requestedPage=req.session.passwordLoginProvider;
    if(typeof username!=="string"||username.length>100||typeof password!=="string"||password.length>1024){
      return passwordError(req,res,requestedPage,"Invalid username or password");
    }
    // The form is provider-neutral. An enabled local admin can authenticate by
    // their own username even when AD is also enabled. No provider selector is needed.
    const admin=policy.available.has("LOCAL") ? await getLocalAdministrator() : null;
    const isLocalName=Boolean(admin && username.trim().toLowerCase()===admin.Username.toLowerCase());
    const provider=requestedPage==="LOCAL" || isLocalName ? "LOCAL" : "AD";
    const adAllowed=requestedPage==="AD" && (policy.primary==="AD" ||
      (policy.primary==="ADFS" && policy.failover));
    if(provider==="LOCAL" && !policy.available.has("LOCAL") ||
       provider==="AD" && !adAllowed){
      return res.status(403).json({error:"Sign-in method unavailable"});
    }
    let user;
    if(provider==="LOCAL"){
      const valid=isLocalName && await verifyLocalAdminPassword(password,admin.PasswordHash);
      if(!valid)return passwordError(req,res,requestedPage,"Invalid username or password");
      // Local Administrator does not require legacy LDAP configuration.
      user={username:admin.Username,displayName:"Local Administrator",
        groups:[],email:"",
        authProvider:"LOCAL",isLocalAdministrator:true,permissions:[]};
    }else{
      const config=await getProviderConfigurationForValidation("AD");
      const clean=username.trim();
      if(!clean || /[\\@]/.test(clean))return passwordError(req,res,"AD","Use your AD username");
      const client=new Client({url:config.LDAP_URL,
        tlsOptions:{ca:[fs.readFileSync(CA)],rejectUnauthorized:true},timeout:5000,connectTimeout:10000});
      try{
        // A per-user bind validates password; never fall back on invalid credentials.
        await client.bind(`${clean}@${config.LDAP_DOMAIN}`,password);
      }catch(e){
        if(isInfrastructureError(e))return passwordError(req,res,"AD","Active Directory is unavailable",503);
        return passwordError(req,res,"AD","Invalid username or password");
      }finally{await client.unbind().catch(()=>{});}
      user=await directoryUser(clean,"AD");
    }
    await establishSession(req,user);
    if(isJsonRequest(req))return res.json({ok:true});
    res.redirect(SITE);
  }catch(e){next(e);}
});
router.get("/callback",async(req,res,next)=>{
  try{
    if(currentPrincipal(req))return res.redirect(SITE);
    if(!req.session?.authInProgress)return res.status(400).send("No sign-in in progress");
    const {config,settings,fingerprint}=await getADFSClient();
    if(req.session.oidcFingerprint!==fingerprint)throw new Error("AD FS configuration changed during authentication");
    const {oidcState:expectedState,oidcNonce:expectedNonce,codeVerifier}=req.session;
    if(!expectedState||!expectedNonce||!codeVerifier)throw new Error("OIDC session state missing");
    const url=new URL(req.originalUrl,SITE);
    const tokenSet=await oidc.authorizationCodeGrant(config,url,{pkceCodeVerifier:codeVerifier,
      expectedState,expectedNonce,idTokenExpected:true});
    const claims=tokenSet.claims();
    let username=claims.upn||claims.unique_name||claims.email;
    if(typeof username!=="string")throw new Error("AD FS did not supply a username");
    username=username.split("\\").pop().split("@")[0];
    const user=await directoryUser(username,"ADFS");
    await establishSession(req,user,tokenSet.id_token);
    res.redirect(SITE);
  }catch(e){
    // Do not fail over on rejected credentials, MFA or invalid token exchanges.
    delete req.session.oidcState;delete req.session.oidcNonce;
    delete req.session.codeVerifier;delete req.session.oidcFingerprint;
    delete req.session.authInProgress;
    // Outage of AD FS token endpoint: offer the explicitly configured AD fallback.
    // Authentication denials / failed MFA do not qualify as infrastructure outages.
    if (isInfrastructureError(e)) {
      try {
        const policy=await getLoginPolicy();
        if(policy.failover)return await loginPage(req,res,"AD","AD FS is unavailable. Sign in with Active Directory.");
      } catch (policyError) {return next(policyError);}
    }
    next(e);
  }
});
