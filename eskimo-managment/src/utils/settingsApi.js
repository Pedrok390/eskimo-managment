const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:3000"
).replace(/\/+$/, "")

// =====================================
// REQUISIÇÕES AUTENTICADAS
// =====================================

async function request(path, {
    method = "GET",
    body,
    signal
} = {}) {

    const token = localStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado")
    }

    const response = await fetch(
        `${BASE_URL}${path}`,
        {
            method,
            cache: "no-store",
            signal,

            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },

            body: body !== undefined
                ? JSON.stringify(body)
                : undefined
        }
    )

    const data = await response.json().catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível concluir a operação"
        )

        error.status = response.status
        error.data = data

        throw error
    }

    return data
}

const encode = value => encodeURIComponent(value)

// =====================================
// API DE CONFIGURAÇÕES
// =====================================

const settingsApi = {

    // =====================================
    // UNIDADES
    // =====================================

    getStores(signal) {
        return request("/stores", { signal })
    },

    getCashSettings(storeId, signal) {
        return request(
            `/stores/${encode(storeId)}/cash-settings`,
            { signal }
        )
    },

    updateCashSettings(storeId, settings) {
        return request(
            `/stores/${encode(storeId)}/cash-settings`,
            {
                method: "PATCH",
                body: settings
            }
        )
    },

    // =====================================
    // CONFIGURAÇÕES FISCAIS
    // =====================================

    getFiscalSettings(storeId, signal) {
        return request(
            `/stores/${encode(storeId)}/fiscal-settings`,
            { signal }
        )
    },

    updateFiscalSettings(storeId, settings) {
        return request(
            `/stores/${encode(storeId)}/fiscal-settings`,
            {
                method: "PATCH",
                body: settings,

                signal: AbortSignal.timeout(20000)
            }
        )
    },

    // =====================================
    // CAIXAS
    // =====================================

    async getCashRegisters(storeId, signal) {
        const response = await request(
            `/cash/registers/store/${encode(storeId)}`,
            { signal }
        )

        if (!Array.isArray(response?.cashRegisters)) {
            throw new Error("Lista de caixas inválida")
        }

        return response.cashRegisters
    },

    createCashRegister(storeId, data) {
        return request(
            "/cash/registers",
            {
                method: "POST",

                body: {
                    storeId,
                    name: data.name,
                    code: data.code
                }
            }
        )
    },

    deleteCashRegister(registerId) {
        return request(
            `/cash/registers/${encode(registerId)}`,
            {
                method: "DELETE"
            }
        )
    },

    // =====================================
    // CONFIGURAÇÕES DO CAIXA
    // =====================================

    getCashRegisterSettings(registerId, signal) {
        return request(
            `/cash/registers/${encode(registerId)}/settings`,
            { signal }
        )
    },

    updateCashRegisterSettings(registerId, settings) {
        return request(
            `/cash/registers/${encode(registerId)}/settings`,
            {
                method: "PATCH",
                body: settings
            }
        )
    },

    // =====================================
    // MAQUININHAS
    // =====================================

    async getPaymentTerminals(storeId, signal) {
        const response = await request(
            `/payment-terminals/${encode(storeId)}`,
            { signal }
        )

        if (!Array.isArray(response)) {
            throw new Error("Lista de maquininhas inválida")
        }

        return response
    },

    createPaymentTerminal(storeId, data) {
        return request(
            `/payment-terminals/${encode(storeId)}`,
            {
                method: "POST",
                body: data
            }
        )
    },

    updatePaymentTerminal(storeId, terminalId, data) {
        return request(
            `/payment-terminals/${encode(storeId)}/${encode(terminalId)}`,
            {
                method: "PATCH",
                body: data
            }
        )
    }

}

export default settingsApi