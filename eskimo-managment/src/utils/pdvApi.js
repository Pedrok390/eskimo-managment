
const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:3000"
).replace(/\/+$/, "")

async function calculateCart({
    storeId,
    cashRegisterId,
    cashSessionId,
    items,
    signal
}) {
    const token = localStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado")
    }

    const response = await fetch(
        `${BASE_URL}/cart/pdv/calculate`,
        {
            method: "POST",

            signal,

            cache: "no-store",

            headers: {
                "Content-Type": "application/json",

                Authorization: `Bearer ${token}`
            },

            body: JSON.stringify({
                storeId,
                cashRegisterId,
                cashSessionId,
                items
            })
        }
    )

    const data = await response.json().catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível calcular o carrinho"
        )

        error.status = response.status

        throw error
    }

    if (
        !Array.isArray(data?.items) ||
        !Number.isFinite(data.total) ||
        data.total < 0
    ) {
        throw new Error("Resposta do carrinho inválida")
    }

    return data
}

const pdvApi = {
    calculateCart
}

export default pdvApi
