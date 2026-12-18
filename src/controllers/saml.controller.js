import { clearRefreshTokenCookie, setRefreshTokenCookie } from "../configs/cookie.config.js";
import { publicCert, saml } from "../configs/saml.config.js";
import samlService from "../services/saml.service.js";

class SamlController {
    metadata = async (req, res) => {
        const metaData = saml.generateServiceProviderMetadata(null, [publicCert]);
        res.type("application/xml").send(metaData);
    }

    login = async (req, res) => {
        const authorizationUrl = await saml.getAuthorizeUrlAsync("");
        return res.redirect(authorizationUrl);
    }

    callback = async (req, res) => {
        const { profile, loggedOut } = await saml.validatePostResponseAsync(req.body);
        if (!profile || loggedOut) {
            return res.status(401).send(
                "SAML authentication was not completed"
            );
        }

        const requestedMetaData = {
            userAgent: req.get('user-agent'),
            ipAddress: req.ip
        };

        const result = await samlService.login(profile, loggedOut, requestedMetaData);
        setRefreshTokenCookie(res, result.refreshToken, {
            path: "/api/v1/auth",

        });
        // return res.redirect(
        //     `${process.env.FRONTEND_URL}/auth/sso/callback`
        // );
        return res.redirect(
            `${process.env.FRONTEND_URL}/saml-test.html?login=success`
        );
    }

    logoutCallBack = async (req, res) => {
        // IdP-initiated LogoutRequest.
        if (req?.body?.SAMLRequest) {
            const { profile } = await saml.validatePostRequestAsync(req?.body);
            if (!profile.nameID || !profile.issuer) {
                return res.status(400).send(
                    "Invalid SAML LogoutRequest"
                );
            }
            await samlService.revokeSamlSession(profile);
            const logoutResponseUrl = await saml.getLogoutResponseUrlAsync(profile, "", undefined, true);
            clearRefreshTokenCookie(res, {
                path: "/api/v1/auth",
            });
            return res.redirect(logoutResponseUrl);
        }
        // IdP-initiated LogoutResponse.
        if (req?.body?.SAMLResponse) {
            const { profile, loggedOut } = await saml.validatePostResponseAsync(req?.body);
            if (!loggedOut || profile) {
                return res.status(400).send(
                    "Invalid SAML LogoutResponse"
                );
            }
            clearRefreshTokenCookie(res, {
                path: "/api/v1/auth",
            });
            // return res.redirect(
            //     `${process.env.FRONTEND_URL}/login?logout=success`
            // );
            return res.redirect(`${process.env.FRONTEND_URL}/saml-test.html?logout=success`);
        }
        return res.status(400).send(
            "SAMLRequest or SAMLResponse is required"
        );
    }
}
export default new SamlController();