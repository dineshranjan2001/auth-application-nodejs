const isProduction = process.env.NODE_ENV === "production"
const REFRESH_COOKIE_NAME = "refreshToken";
const REFRESH_DAYS = Number(process.env.REFRESH_DAYS || 7);
const REFRESH_COOKIE_MAX_AGE = REFRESH_DAYS * 24 * 60 * 60 * 1000;
const REFRESH_COOKIE_PATH = "/api/v1/auth";

const getCookieOptions = (path, maxAge) => ({
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path,
    ...(maxAge !== undefined ? { maxAge } : {}),
});

export const setRefreshTokenCookie = (
    res,
    refreshToken,
    { path = REFRESH_COOKIE_PATH, maxAge = REFRESH_COOKIE_MAX_AGE } = {}
) => {
    res.cookie(
        REFRESH_COOKIE_NAME,
        refreshToken,
        getCookieOptions(path, maxAge)
    );
};

export const clearRefreshTokenCookie = (
    res,
    { path = REFRESH_COOKIE_PATH } = {}
) => {
    res.clearCookie(REFRESH_COOKIE_NAME, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path,
    });
};


