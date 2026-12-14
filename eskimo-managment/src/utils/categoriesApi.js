import { API_BASE_URL } from "../config/environment.js";


const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

async function request(path, {
    method = "GET",
    body,
    signal
} = {}) {

    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado")
    }

    const response = await fetch(
        `${BASE_URL}${path}`,
        {
            method,
            signal,
            cache: "no-store",

            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },

            body: body !== undefined
                ? JSON.stringify(body)
                : undefined
        }
    )

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível concluir a operação"
        )

        error.status = response.status

        throw error
    }

    return data
}

function storePath(storeId) {
    return `/categories/store/${encodeURIComponent(storeId)}`
}

function commercialPath(storeId, categoryId) {
    return (
        `${storePath(storeId)}/` +
        `${encodeURIComponent(categoryId)}/commercial`
    )
}

// =====================================
// API DE CATEGORIAS
// =====================================

const categoriesApi = {

    async getCategories(storeId, signal) {

        const data = await request(
            storePath(storeId),
            { signal }
        )

        if (!Array.isArray(data?.categories)) {
            throw new Error(
                "Lista de categorias inválida"
            )
        }

        return data.categories
    },

    createCategory(storeId, data) {
        return request(
            storePath(storeId),
            {
                method: "POST",
                body: data
            }
        )
    },

    updateCategory(storeId, categoryId, data) {
        return request(
            `${storePath(storeId)}/${encodeURIComponent(categoryId)}`,
            {
                method: "PATCH",
                body: data
            }
        )
    },

    importCategories(storeId) {
        return request(
            `${storePath(storeId)}/import`,
            {
                method: "POST"
            }
        )
    },

    // =====================================
    // CONFIGURAÇÃO COMERCIAL
    // =====================================

    getCommercial(storeId, categoryId, signal) {
        return request(
            commercialPath(storeId, categoryId),
            { signal }
        )
    },

    updateCommercial(storeId, categoryId, data) {
        return request(
            commercialPath(storeId, categoryId),
            {
                method: "PATCH",
                body: data
            }
        )
    }

}

export default categoriesApi
