import { API_BASE_URL } from "../../config/environment.js";

const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

export function validId(value) {
    if (!/^[a-f0-9]{24}$/i.test(String(value || ""))) {
        throw new Error("Identificador inválido.")
    }

    return String(value)
}

export async function request(path, options = {}) {
    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error("Sessão expirada. Faça login novamente.")
    }

    const timeout = AbortSignal.timeout(60000)

    const signal = options.signal
        ? AbortSignal.any([options.signal, timeout])
        : timeout

    const response = await fetch(BASE_URL + path, {
        ...options,
        signal,
        cache: "no-store",
        headers: {
            ...options.headers,
            Authorization: "Bearer " + token
        }
    })

    if (!response.ok) {
        const body = await response.json().catch(() => ({}))

        const error = new Error(
            body.message || "Falha na comunicação com o servidor."
        )

        error.status = response.status

        throw error
    }

    return response
}

export async function json(path, options) {
    return (await request(path, options)).json()
}

export async function allPages(path, signal) {
    const items = []

    for (let page = 1; page <= 100; page++) {
        const result = await json(
            path + "?page=" + page + "&limit=100",
            { signal }
        )

        if (!Array.isArray(result.items)) {
            throw new Error("Resposta inválida do servidor.")
        }

        items.push(...result.items)

        if (!result.hasMore) {
            return items
        }
    }

    throw new Error("Limite de registros excedido.")
}

export async function factoryDispatchRequest(
    path,
    options
) {

    const response =
        await request(path, options)

    const data =
        await response.json()

    if (!response.ok) {

        const error = new Error(

            data.message ||

            "Não foi possível realizar a operação."
        )

        error.status = response.status

        throw error
    }

    return data
}
