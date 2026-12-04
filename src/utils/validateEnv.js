
const validateEnv = () => {

    const keys = [

        "MONGODB_URI",

        "CORS_ORIGIN",

        "ACCESS_TOKEN_SECRET",

        "ACCESS_TOKEN_EXPIRY",

        "REFRESH_TOKEN_SECRET",

        "REFRESH_TOKEN_EXPIRY",

        "CLOUDINARY_CLOUD_NAME",

        "CLOUDINARY_API_KEY",

        "CLOUDINARY_API_SECRET"
    ];


    const missing = keys.filter(
        key => !process.env[key]?.trim()
    );


    if (missing.length > 0) {

        throw new Error(
            `Missing environment variables: ${missing.join(", ")}`
        );
    }


    const port = Number(process.env.PORT || 8000);

    if (
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535
    ) {

        throw new Error("Invalid PORT value");
    }


    const access = process.env.ACCESS_TOKEN_SECRET;

    const refresh = process.env.REFRESH_TOKEN_SECRET;


    if (access.length < 32 || refresh.length < 32) {

        throw new Error(
            "JWT secrets must contain at least 32 characters"
        );
    }


    if (access === refresh) {

        throw new Error(
            "Access and refresh token secrets must be different"
        );
    }


    const origin = process.env.CORS_ORIGIN?.trim();

    let url;

    try {
        url = new URL(origin);
    } catch {
        throw new Error("Invalid CORS_ORIGIN");
    }

    if (
        !["http:", "https:"].includes(url.protocol) ||
        url.origin !== origin
    ) {
        throw new Error(
            "CORS_ORIGIN must be a valid origin without trailing slash"
        );
    }

        console.log("Environment variables validated");
    };


export { validateEnv };
