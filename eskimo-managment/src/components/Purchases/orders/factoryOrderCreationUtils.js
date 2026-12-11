export const MAX_CRATES = 10000

export function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

export function readPending(key) {

    try {
        const value = sessionStorage.getItem(key)

        if (!value) return null

        const data = JSON.parse(value)

        if (
            typeof data.clientRequestId !== "string" ||
            typeof data.templateId !== "string" ||
            !Array.isArray(data.items)
        ) {
            return null
        }

        return data

    } catch {
        return null
    }
}
