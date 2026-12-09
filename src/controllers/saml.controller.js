import { setRefreshTokenCookie } from "../configs/cookie.config.js";
import { publicCert, saml } from "../configs/saml.config.js";
import samlService from "../services/saml.service.js";

class SamlController {
    metadata=async (req,res)=>{
        const metaData=saml.generateServiceProviderMetadata(null,[publicCert]);
        res.type("application/xml").send(metaData);
    }

    login = async (req, res) => {
        const authorizationUrl = await saml.getAuthorizeUrlAsync("");
        return res.redirect(authorizationUrl);
    }

    callback = async (req, res) => {
        const { profile, loggedOut } = await saml.validatePostResponseAsync(req.body);
        const requestedMetaData = {
            userAgent: req.get('user-agent'),
            ipAddress: req.ip
        };

        const result = await samlService.login(profile, loggedOut, requestedMetaData);
        setRefreshTokenCookie(res, result.refreshToken, {
            path: "/api/v1/auth",

        });
        return res.redirect(
            `${process.env.FRONTEND_URL}/auth/sso/callback`
        );
    }
}
export default new SamlController();