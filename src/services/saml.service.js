import { ErrorCode } from "../enums/errorcode.enum.js";
import authRepository from "../repositories/auth.repository.js";
import samlRepository from "../repositories/saml.repository.js";
import AppError from "../utils/app-error.utils.js";
import { generateAccessToken, generateRefreshToken, hashRefreshToken } from "../utils/token.utils.js";


const parseDurationToMilliseconds = (value) => {
    const match = /^(\d+)([smhd])$/.exec(value);

    if (!match) {
        return null;
    }

    const amount = Number(match[1]);

    const units = {
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
    };

    return amount > 0 ? amount * units[match[2]] : null;
};


class SamlService {
    #REFRESH_DAYS = parseDurationToMilliseconds(process.env.REFRESH_DAYS);
    #KEYCLOAK_BASE_URL = process.env.KEYCLOAK_BASE_URL.replace(/\/+$/, "");
    #REALM = process.env.KEYCLOAK_REALM;
    #KEYCLOAK_ADMIN_CLIENT_ID = process.env.KEYCLOAK_ADMIN_CLIENT_ID;
    #KEYCLOAK_ADMIN_CLIENT_SECRET = process.env.KEYCLOAK_ADMIN_CLIENT_SECRET;

    #getAdminAccessToken = async () => {
        if (!this.#KEYCLOAK_BASE_URL || !this.#REALM || !this.#KEYCLOAK_ADMIN_CLIENT_ID || !this.#KEYCLOAK_ADMIN_CLIENT_SECRET) {
            throw new AppError(`Keycloak admin configuration is missing`, 500, ErrorCode.INTERNAL_SERVER_ERROR);
        }

        const tokenURL = `${this.#KEYCLOAK_BASE_URL}/realms/${encodeURIComponent(this.#REALM)}/protocol/openid-connect/token`;

        const body = new URLSearchParams({
            grant_type: "client_credentials",
            client_id: process.env.KEYCLOAK_ADMIN_CLIENT_ID,
            client_secret: process.env.KEYCLOAK_ADMIN_CLIENT_SECRET,
        });

        const response = await fetch(tokenURL, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body,
        });

        if (!response.ok) {
            throw new AppError(
                `Keycloak admin token request failed (${response.status})`,
                500,
                ErrorCode.INTERNAL_SERVER_ERROR
            );
        }

        const result = await response.json();

        if (!result.access_token) {
            throw new AppError(
                "Keycloak admin access token was not returned",
                500,
                ErrorCode.INTERNAL_SERVER_ERROR
            );
        }
        return result.access_token;
    }

    #findKeycloakUserByEmail = async (email) => {
        const accessToken = await this.#getAdminAccessToken();
        const url = new URL(`${this.#KEYCLOAK_BASE_URL}/admin/realms/${this.#REALM}/users`);
        url.searchParams.set("email", email);
        url.searchParams.set("exact", "true");
        url.searchParams.set("max", "2");

        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            throw new AppError(
                `Keycloak user lookup failed (${response.status})`,
                500,
                ErrorCode.INTERNAL_SERVER_ERROR
            );
        }


        const users = await response.json();
        const matchingUsers = users.filter((user) => user?.email?.toLowerCase() === email?.toLowerCase());
        if (matchingUsers.length !== 1 || !matchingUsers[0].id) {
            throw new AppError(
                "Could not uniquely identify the Keycloak user",
                409,
                ErrorCode.BAD_REQUEST
            );
        }
        return matchingUsers[0];
    }

    login = async (profile, loggedOut, requestedMetaData) => {

        //check the profile data present or not or loggedOut is equals to true or false
        if (!profile || loggedOut) {
            throw new AppError("SAML authentication was not completed or failed", 401, ErrorCode.UNAUTHORIZED);
        }


        const issuer = profile.issuer;
        const subject = profile.nameID;
        const email = (profile.email ?? profile.email ?? profile.attributes?.email ?? profile.attributes?.mail)?.toString().trim().toLowerCase();
        const firstName = profile.firstName ?? profile.attributes?.firstName;
        const lastName = profile.lastName ?? profile.attributes?.lastName;

        //check the issuer,subject or email is present or not
        if (!issuer || !subject || !email) {
            throw new AppError(
                "Required SAML identity attributes are missing",
                401,
                ErrorCode.UNAUTHORIZED
            );
        }

        //check the issuer from the profile data is equals to SAML_IDP_ISSUER or not.
        if (issuer !== process.env.SAML_IDP_ISSUER) {
            throw new AppError(
                "Invalid SAML identity provider",
                401,
                ErrorCode.UNAUTHORIZED
            );
        }

        //get the externalIdentity Info based on the provider,issuer and subject
        if (!subject || profile.nameIDFormat !== 'urn:oasis:names:tc:SAML:2.0:nameid-format:persistent') {
            throw new AppError(
                "A persistent SAML NameID is required",
                401,
                ErrorCode.UNAUTHORIZED
            );
        }
        if (!Number.isFinite(this.#REFRESH_DAYS) || this.#REFRESH_DAYS <= 0) {
            throw new AppError(
                "Invalid refresh token expiry configuration",
                500,
                ErrorCode.INTERNAL_SERVER_ERROR
            );
        }

        //Primary identity lookup: provider+issuer+persistent NameID.
        let externalIdentity = await samlRepository.findExternalIdentity("KEYCLOAK", issuer, subject);


        //This is the variable to store and perform some action
        let getUserInfo;

        //if externalIdentity returns valid data then store the user's info in getUserInfo
        //the externalIdentity returns the externalIdentity data and user data as well in the same variable
        if (externalIdentity) {
            getUserInfo = externalIdentity?.user;
            if (!externalIdentity.providerUserId) {
                const keycloakUser = await this.#findKeycloakUserByEmail(email);
                const providerUserId = keycloakUser?.id;
                // if (!providerUserId) {
                //     throw new AppError("Unable to identify the Keycloak user", 401, ErrorCode.UNAUTHORIZED);
                // }

                await samlRepository.updateExternalIdentityUserId(
                    externalIdentity.id,
                    providerUserId
                );
            }
        } else {
            const existingUserDetails = await authRepository.fetchUserByEmail(email);

            // Never automatically link an existing local account
            // merely because its email matches the SAML email.
            if (existingUserDetails) {
                throw new AppError(
                    "An account with this email already exists. Contact an administrator to link your SSO identity.",
                    409,
                    ErrorCode.BAD_REQUEST
                );
            }

            //get the fullname from the firstName,lastName from the profile's firstName and lastName.
            const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();

            //if the fullName is not valid then throw the error.
            if (!fullName) {
                throw new AppError("User name is missing from SAML profile", 400, ErrorCode.BAD_REQUEST);
            }

            const keycloakUser = await this.#findKeycloakUserByEmail(email);

            //if valid the create the user with default USER role and externalIdentity data for future sso login.
            //if this userinfo is not present in our database.
            getUserInfo = await samlRepository.createSamlUser({
                name: fullName,
                email: email?.toLowerCase(),
                provider: "KEYCLOAK",
                issuer,
                subject,
                providerUserId: keycloakUser?.id
            });
        }

        //if created SamlUser is not active
        if (!getUserInfo?.isActive) {
            throw new AppError("Your account is inactive", 401, ErrorCode.UNAUTHORIZED);
        }

        //generate the refresh token and hashed it and set expires Date.
        const rawRefreshToken = generateRefreshToken();
        const hashedRefreshToken = hashRefreshToken(rawRefreshToken);
        const expiresAt = new Date(Date.now() + this.#REFRESH_DAYS * 24 * 60 * 60 * 1000);

        //create a new session for the newly created saml user
        const session = await authRepository.createSession({

            //store the local session details
            userId: getUserInfo?.id,
            userAgent: requestedMetaData?.userAgent,
            ipAddress: requestedMetaData?.ipAddress,
            deviceInfo: requestedMetaData?.userAgent,
            lastUsedAt: new Date(),
            expiresAt,

            // store SAML information for logout
            samlIdpIssuer: issuer,
            samlNameId: profile.nameID,
            samlNameIdFormat: profile.nameIDFormat ?? null,
            samlNameQualifier: profile.nameQualifier ?? null,
            samlSpNameQualifier: profile.spNameQualifier ?? null,
            samlSessionIndex: profile.sessionIndex ?? null,
        }, hashedRefreshToken);

        // create accessToken based on the newly created saml info and session id
        const accessToken = generateAccessToken(getUserInfo.id, session.id);

        //return accessToken,refreshToken and some user infos.
        return {
            accessToken,
            refreshToken: rawRefreshToken,
            user: {
                id: getUserInfo.id,
                name: getUserInfo.name,
                email: getUserInfo.email
            }
        };
    }


    revokeSamlSession = async (profile) => {
        if (!profile?.issuer || !profile?.nameID) {
            throw new AppError(
                "Invalid SAML logout identity",
                400,
                ErrorCode.BAD_REQUEST
            );
        }

        return samlRepository.revokeSamlSessions({
            issuer: profile.issuer,
            nameID: profile.nameID,
            sessionIndex: profile.sessionIndex ?? null,
        });
    }

    //Keycloak logout-all for a particular user
    logoutAll = async (keycloakUserId) => {
        if (!keycloakUserId) {
            throw new AppError(`Keycloak user ID is required`, 400, ErrorCode.BAD_REQUEST);
        }

        const accessToken = await this.#getAdminAccessToken();
        const url = `${this.#KEYCLOAK_BASE_URL}/admin/realms/${this.#REALM}/users/${encodeURIComponent(keycloakUserId)}/logout`;
        const response = await fetch(url, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${accessToken}`
            }
        });

        if (!response.ok) {
            throw new AppError(`Keycloak logout failed: ${response.status}`, 401, ErrorCode.UNAUTHORIZED);
        }
        return true;
    }
}
export default new SamlService();