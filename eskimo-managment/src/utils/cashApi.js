
const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:3000"
).replace(/\/+$/, "")

// =====================================
// REQUISIÇÕES AUTENTICADAS
// =====================================

async function request(
    path,
    {
        method = "GET",
        body,
        signal
    } = {}
) {

    const token =
        localStorage.getItem("jwt")

    if (!token) {

        throw new Error(
            "Usuário não autenticado"
        )
    }

    const response = await fetch(

        `${BASE_URL}${path}`,

        {
            method,

            cache: "no-store",

            signal,

            headers: {

                "Content-Type":
                    "application/json",

                Authorization:
                    `Bearer ${token}`

            },

            body:
                body !== undefined
                    ? JSON.stringify(body)
                    : undefined

        }

    )

    let data

    try {

        data = await response.json()

    } catch {

        data = null

    }

    if (!response.ok) {

        const error = new Error(

            data?.message ||
            "Não foi possível consultar o caixa"

        )

        error.status = response.status

        error.data = data

        throw error
    }

    return data
}

// =====================================
// API DE CAIXA
// =====================================

const cashApi = {

    getRegisterState(registerId, signal) {

        return request(

            `/cash/registers/${encodeURIComponent(registerId)}/state`,

            {
                signal
            }

        )
    },

    openSession(registerId, denominations) {

        return request(

            "/cash/sessions/open",

            {
                method: "POST",

                body: {

                    cashRegisterId:
                        registerId,

                    denominations

                }
            }

        )
    }

}

export default cashApi
