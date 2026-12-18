import bcrypt from "bcrypt";
import AppError from "../utils/app-error.utils.js";
import { generateAccessToken, generateRefreshToken, hashRefreshToken } from "../utils/token.utils.js";
import authRepository from "../repositories/auth.repository.js";
import { ErrorCode } from "../enums/errorcode.enum.js";
import { saml } from "../configs/saml.config.js";
import samlService from "./saml.service.js";

const REFRESH_DAYS = process.env.REFRESH_DAYS;

class AuthService {
    register = async (userData) => {
        const { password, ...otherUserData } = userData;
        const hashedPassword = await bcrypt.hash(password, 12);
        const registeredUserData = await authRepository.register({ ...otherUserData, password: hashedPassword });
        return registeredUserData;
    }

    login = async (loginRequestData) => {
        const getUserDetails = await authRepository.fetchUserByEmail(loginRequestData?.email);
        if (!getUserDetails || !getUserDetails.isActive) {
            throw new AppError("Invalid user or user is not found", 401, ErrorCode.UNAUTHORIZED);
        }

        /*
        1. After SAML implemented into this system, password should be nullable
        2. So when user give the manual email and password check the password is present in the upcoming
        request before compare with the existing password of the requested user who ever want to login.
        */
        if (!loginRequestData?.password ||
            !await bcrypt.compare(loginRequestData?.password, getUserDetails?.password)
        ) {
            throw new AppError("Invalid email or password", 401, ErrorCode.UNAUTHORIZED);
        }

        const generateNewRefreshToken = generateRefreshToken();
        const hashedRefreshToken = hashRefreshToken(generateNewRefreshToken);
        const expiresAt = new Date(
            Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000
        );

        const newSession = await authRepository.createSession({
            userId: getUserDetails?.id,
            userAgent: loginRequestData?.userAgent,
            ipAddress: loginRequestData?.ipAddress,
            deviceInfo: loginRequestData?.userAgent,
            lastUsedAt: new Date(),
            expiresAt,
        }, hashedRefreshToken);

        const generateNewAccessToken = generateAccessToken(getUserDetails.id, newSession.id);
        return {
            accessToken: generateNewAccessToken,
            refreshToken: generateNewRefreshToken,
            user: {
                id: getUserDetails?.id,
                name: getUserDetails?.name,
                email: getUserDetails?.email,
            }
        }

    }

    refreshToken = async (refreshToken) => {
        if (!refreshToken) {
            throw new AppError("Refresh token required", 400, ErrorCode.REFRESH_TOKEN_REQUIRED);
        }
        const oldRefreshTokenHashed = hashRefreshToken(refreshToken);
        const getRefreshTokenData = await authRepository.fetchRefreshTokenByToken(oldRefreshTokenHashed);
        if (!getRefreshTokenData) {
            throw new AppError("Invalid refresh token", 400, ErrorCode.REFRESH_TOKEN_INVALID);
        }

        const newRefreshToken = generateRefreshToken();
        const hashedNewRefreshToken = hashRefreshToken(newRefreshToken);
        const operationResult = await authRepository.checkRefreshTokenAndOperationSession(oldRefreshTokenHashed, hashedNewRefreshToken, getRefreshTokenData.sessionId);
        if (operationResult.status === "REUSED") {
            throw new AppError("Refresh token reuse detected. Session revoked.", 400, ErrorCode.REFRESH_TOKEN_REUSED);
        }
        if (operationResult.status !== "SUCCESS") {
            throw new AppError("Invalid or expired refresh token", 400, ErrorCode.REFRESH_TOKEN_EXPIRED);
        }
        const accessToken = generateAccessToken(operationResult.userId, operationResult.sessionId);
        return {
            accessToken,
            refreshToken: newRefreshToken
        };
    }

    logout = async (refreshToken) => {
        let logoutUrl = null;
        let samlLogoutFailed = false;
        if (!refreshToken) {
            return {
                logoutUrl,
                samlLogoutFailed
            }
        }

        const hashedRefreshToken = hashRefreshToken(refreshToken);
        const getRefreshTokenAndSessionData = await authRepository.fetchRefreshTokenByToken(hashedRefreshToken);
        if (!getRefreshTokenAndSessionData) {
            return {
                logoutUrl,
                samlLogoutFailed
            }
        }
        const getSessionInfo = getRefreshTokenAndSessionData.session;
        if (getSessionInfo?.samlIdpIssuer === process.env.SAML_IDP_ISSUER && getSessionInfo?.samlNameId) {
            const samlProfile = {
                issuer: session.samlIdpIssuer,
                nameID: session.samlNameId,
                nameIDFormat: session.samlNameIdFormat,
                nameQualifier: session.samlNameQualifier,
                spNameQualifier: session.samlSpNameQualifier,
                sessionIndex: session.samlSessionIndex,
            }
            const samlLogoutResult = await Promise.allSettled([
                saml.getLogoutUrlAsync(samlProfile, ""),
            ]);
            if (samlLogoutResult[0].status === 'fulfilled') {
                logoutUrl = samlLogoutResult[0].value
            } else {
                samlLogoutFailed = true
            }
        }

        // Always revoke local session and refresh tokens.
        await authRepository.updateSessionAndRefreshTokenBySessionId(getRefreshTokenAndSessionData.sessionId);
        return {
            logoutUrl,
            samlLogoutFailed,
        };
    }

    logoutAll = async (userId) => {
        if (!userId) {
            throw new AppError("Unauthorized", 401, ErrorCode.UNAUTHORIZED);
        }
        // 1. revoke all local application sessions
        const logoutAllResult = await authRepository.fetchAllSessionAndUpdateSessionAndRefreshTokenByUserId(userId);

        // 2. terminate all keycloak sessions for this user.
        if (!logoutAllResult.keycloakUserId) {
            return {
                revokedSessionCount: logoutAllResult.revokedSessionCount,
                keycloakLogout: "not-linked",
            }
        }

        const keycloakLogoutResult = await Promise.allSettled([
            samlService.logoutAll(logoutAllResult?.keycloakUserId)
        ]);

        if (keycloakLogoutResult[0].status === 'rejected') {
            return {
                revokedSessionCount: result.revokedSessionCount,
                keycloakLogout: "failed",
            }
        }
        return {
            revokedSessionCount: result.revokedSessionCount,
            keycloakLogout: "success",
        };
    }

    profile = async (userId) => {
        if (!userId) {
            throw new AppError("user id is missing", 400, ErrorCode.BAD_REQUEST);
        }
        const getUserProfileInfo = await authRepository.fetchUserDetailsById(userId);
        return getUserProfileInfo;
    }
}

export default new AuthService();