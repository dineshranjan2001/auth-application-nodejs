
import path from "node:path";
import fs from "node:fs";
import { SAML } from "@node-saml/node-saml";

const requiredEnv = (key) => {
    const value = process.env[key];

    if (!value) {
        throw new Error(`Missing environment variable: ${key}`);
    }

    return value;
};

const readCertificate = (key) => {
    const filePath = path.resolve(
        process.cwd(),
        requiredEnv(key)
    );

    return fs.readFileSync(filePath, "utf8");
};

const spEntityId = requiredEnv("SAML_SP_ENTITY_ID");
const callbackUrl = requiredEnv("SAML_CALLBACK_URL");
const idpIssuer = requiredEnv("SAML_IDP_ISSUER");
const entryPoint = requiredEnv("SAML_IDP_ENTRY_POINT");
const logoutUrl=requiredEnv("SAML_IDP_LOGOUT_URL")
const logoutCallBackUrl=requiredEnv("SAML_LOGOUT_CALLBACK_URL");

const privateKey = readCertificate("SAML_SP_PRIVATE_KEY_PATH");
export const publicCert = readCertificate("SAML_SP_CERT_PATH");
const idpCert = readCertificate("SAML_IDP_CERT_PATH");

export const saml = new SAML({
    // Service Provider
    issuer: spEntityId,
    callbackUrl,
    logoutCallbackUrl:logoutCallBackUrl,
    audience: spEntityId,

    // Identity Provider
    entryPoint,
    logoutUrl,
    idpIssuer,
    idpCert,

    // Sign outgoing AuthnRequests
    privateKey,
    publicCert,
    signatureAlgorithm: "sha256",
    digestAlgorithm: "sha256",

    // Validate incoming SAML responses
    wantAssertionsSigned: true,
    wantAuthnResponseSigned: true,

    // Require a response to match an SP-initiated request
    validateInResponseTo: "always",

    // Replay and timestamp protection
    rejectReplayedAssertions: true,
    requestIdExpirationPeriodMs: 8 * 60 * 60 * 1000,
    acceptedClockSkewMs: 60 * 1000,
    maxAssertionAgeMs: 5 * 60 * 1000,

    // NameID
    identifierFormat:
        "urn:oasis:names:tc:SAML:2.0:nameid-format:persistent",
});

