const configuredApiUrl =
    import.meta.env.VITE_API_URL?.trim();

const rawApiUrl =
    configuredApiUrl ||
    (
        import.meta.env.DEV
            ? "http://localhost:3000"
            : ""
    );

if (!rawApiUrl) {
    throw new Error("VITE_API_URL nao configurada");
}

const apiUrl = new URL(rawApiUrl);

if (
    !["http:", "https:"].includes(apiUrl.protocol) ||
    apiUrl.username ||
    apiUrl.password ||
    apiUrl.search ||
    apiUrl.hash
) {
    throw new Error("VITE_API_URL invalida");
}

export const API_BASE_URL =
    rawApiUrl.replace(/\/+$/, "");

export const PDV_TEST_ENABLED =
    import.meta.env.VITE_PDV_TEST_ENABLED === "true";
