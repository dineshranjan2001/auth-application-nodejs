import { ErrorCode } from "../enums/errorcode.enum.js";
import authRepository from "../repositories/auth.repository.js";
import samlRepository from "../repositories/saml.repository.js";
import AppError from "../utils/app-error.utils.js";
import { generateAccessToken, generateRefreshToken, hashRefreshToken } from "../utils/token.utils.js";


const REFRESH_DAYS = process.env.REFRESH_DAYS;


class SamlService {
    login = async (profile, loggedOut, requestedMetaData) => {

        //check the profile data present or not or loggedOut is equals to true or false
        if (!profile || loggedOut) {
            throw new AppError("SAML authentication was not completed or failed", 401, ErrorCode.UNAUTHORIZED);
        }


        const issuer = profile.issuer;
        const subject = profile.nameID;
        const email = profile.email || profile.attributes?.email;
        const firstName = profile.firstName || profile.attributes?.firstName;
        const lastName = profile.lastName || profile.attributes?.lastName;

        //check the issuer,subject or email is present or not
        if (!issuer || !subject || !email) {
            throw new AppError("Required SAML identity attributes are missing", 401, ErrorCode.UNAUTHORIZED);
        }

        //check the issuer from the profile data is equals to SAML_IDP_ISSUER or not.
        if (issuer !== process.env.SAML_IDP_ISSUER) {
            throw new AppError("Invalid SAML identity provider", 401, ErrorCode.UNAUTHORIZED);
        }

        //get the externalIdentity Info based on the provider,issuer and subject
        let externalIdentity = await samlRepository.findExternalIdentity("KEYCLOAK", issuer, subject);

        //This is the variable to store and perform some action
        let getUserInfo;

        //if externalIdentity returns valid data then store the user's info in getUserInfo
        //the externalIdentity returns the externalIdentity data and user data as well in the same variable
        if (externalIdentity) {
            getUserInfo = externalIdentity.user
        } else {
            //get the fullname from the firstName,lastName from the profile's firstName and lastName.
            const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();

            //if the fullName is not valid then throw the error.
            if (!fullName) {
                throw new AppError("User name is missing from SAML profile", 400, ErrorCode.BAD_REQUEST);
            }

            //if valid the create the user with default USER role and externalIdentity data for future sso login.
            //if this userinfo is not present in our database.
            getUserInfo = await samlRepository.createSamlUser({
                name: fullName,
                email: email.toLowerCase(),
                provider: "KEYCLOAK",
                issuer,
                subject
            });
        }

        //if created SamlUser is not active
        if (!getUserInfo.isActive) {
            throw new AppError("Your account is inactive", 401, ErrorCode.UNAUTHORIZED);
        }

        //generate the refresh token and hashed it and set expires Date.
        const rawRefreshToken = generateRefreshToken();
        const hashedRefreshToken = hashRefreshToken(rawRefreshToken);
        const expiresAt = new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);

        //create a new session for the newly created saml user
        const session = await authRepository.createSession({
            userId: getUserInfo?.id,
            userAgent: requestedMetaData?.userAgent,
            ipAddress: requestedMetaData?.ipAddress,
            deviceInfo: requestedMetaData?.userAgent,
            lastUsedAt: new Date(),
            expiresAt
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
}
export default new SamlService();

/*

import { ErrorCode } from "../enums/errorcode.enum.js";
import authRepository from "../repositories/auth.repository.js";
import samlRepository from "../repositories/saml.repository.js";
import AppError from "../utils/app-error.utils.js";
import {
    generateAccessToken,
    generateRefreshToken,
    hashRefreshToken
} from "../utils/token.utils.js";

const REFRESH_DAYS = Number(process.env.REFRESH_DAYS);

class SamlService {
    login = async (profile, loggedOut, requestedMetaData) => {

        // 1. Validate SAML authentication result
        if (!profile || loggedOut) {
            throw new AppError(
                "SAML authentication was not completed or failed",
                401,
                ErrorCode.UNAUTHORIZED
            );
        }

        // 2. Extract SAML identity information
        const issuer = profile.issuer;
        const subject = profile.nameID;

        const getAttribute = (value) =>
            Array.isArray(value) ? value[0] : value;

        const email = getAttribute(
            profile.email ?? profile.attributes?.email
        );

        const firstName = getAttribute(
            profile.firstName ?? profile.attributes?.firstName
        );

        const lastName = getAttribute(
            profile.lastName ?? profile.attributes?.lastName
        );

        // 3. Validate required identity information
        if (!issuer || !subject || !email) {
            throw new AppError(
                "Required SAML identity attributes are missing",
                401,
                ErrorCode.UNAUTHORIZED
            );
        }

        // 4. Validate the Identity Provider
        if (issuer !== process.env.SAML_IDP_ISSUER) {
            throw new AppError(
                "Invalid SAML identity provider",
                401,
                ErrorCode.UNAUTHORIZED
            );
        }

        // 5. Find existing external identity
        let externalIdentity =
            await samlRepository.findExternalIdentity(
                "KEYCLOAK",
                issuer,
                subject
            );

        let user;

        if (externalIdentity) {

            // Existing SAML user
            user = externalIdentity.user;

        } else {

            // 6. Create a new SAML user
            const fullName = [firstName, lastName]
                .filter(Boolean)
                .join(" ")
                .trim();

            if (!fullName) {
                throw new AppError(
                    "User name is missing from SAML profile",
                    400,
                    ErrorCode.BAD_REQUEST
                );
            }

            user = await samlRepository.createSamlUser({
                name: fullName,
                email: email.toLowerCase(),
                provider: "KEYCLOAK",
                issuer,
                subject
            });
        }

        // 7. Check whether the user account is active
        if (!user?.isActive) {
            throw new AppError(
                "Your account is inactive",
                401,
                ErrorCode.UNAUTHORIZED
            );
        }

        // 8. Validate refresh token configuration
        if (!Number.isInteger(REFRESH_DAYS) || REFRESH_DAYS <= 0) {
            throw new AppError(
                "Invalid refresh token configuration",
                500,
                ErrorCode.INTERNAL_SERVER_ERROR
            );
        }

        // 9. Generate refresh token
        const rawRefreshToken = generateRefreshToken();
        const hashedRefreshToken = hashRefreshToken(rawRefreshToken);

        const expiresAt = new Date(
            Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000
        );

        // 10. Create application session
        const session = await authRepository.createSession({
            userId: user.id,
            userAgent: requestedMetaData?.userAgent,
            ipAddress: requestedMetaData?.ipAddress,
            deviceInfo: requestedMetaData?.userAgent,
            lastUsedAt: new Date(),
            expiresAt
        }, hashedRefreshToken);

        // 11. Generate access token
        const accessToken = generateAccessToken(
            user.id,
            session.id
        );

        // 12. Return authentication details
        return {
            accessToken,
            refreshToken: rawRefreshToken,
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        };
    };
}

export default new SamlService();

 */