import express from "express";
import { getADFSSettings } from "../Auth/adfs.js";
const router=express.Router();
export default router;
router.post("/",(req,res,next)=>{
    const provider=req.session?.authProvider;
    const token=req.session?.idToken;
    req.session.destroy(async error=>{
        if(error)return next(error);
        res.clearCookie("sid",{path:"/",secure:true,httpOnly:true,sameSite:"lax"});
        if(provider!=="ADFS")return res.json({logoutUrl:"/logged-out"});
        try{
            const config=await getADFSSettings();
            const url=new URL(`${config.ADFS_ISSUER.replace(/\/$/,"")}/oauth2/logout`);
            url.searchParams.set("post_logout_redirect_uri",config.ADFS_POST_LOGOUT_REDIRECT_URI||"https://intweb.maets.net/logged-out");
            if(token)url.searchParams.set("id_token_hint",token);
            res.json({logoutUrl:url.href});
        }catch(e){res.json({logoutUrl:"/logged-out"});}
    });
});
