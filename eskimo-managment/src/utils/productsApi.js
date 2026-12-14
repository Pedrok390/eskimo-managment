import { API_BASE_URL } from "../config/environment.js";


import categoriesApi from "./categoriesApi"

const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

// =====================================
// REQUISIÇÕES
// =====================================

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
                Authorization: `Bearer ${token}`,

                ...(
                    body instanceof FormData
                        ? {}
                        : {
                            "Content-Type": "application/json"
                        }
                )
            },

            body:
                body instanceof FormData
                    ? body
                    : body !== undefined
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

function normalizeSavedProduct(data) {

    if (
        !data?.product?._id ||
        !data?.storeProduct?._id
    ) {
        throw new Error(
            "Resposta de produto inválida. Atualize o cardápio."
        )
    }

    return {
        ...data.storeProduct,
        product: data.product
    }
}

// =====================================
// API DE PRODUTOS
// =====================================

const productsApi = {

    async getStoreProducts(storeId, signal) {

        const response = await request(
            `/products/management/store/${encodeURIComponent(storeId)}`,
            { signal }
        )

        if (!Array.isArray(response)) {
            throw new Error("Lista de produtos inválida")
        }

        return response
    },

    // =====================================
    // CATEGORIAS DA UNIDADE
    // =====================================

    // Reutilizar a mesma referência da API.
    // Isso permite compartilhar o cache e
    // aproveitar as invalidações em tempo real.

    getStoreCategories: categoriesApi.getCategories,

    // =====================================
    // CADASTRAR PRODUTO
    // =====================================

    async createProduct(formData) {

        const data = await request(
            "/products",
            {
                method: "POST",
                body: formData
            }
        )

        return normalizeSavedProduct(data)
    },

    // =====================================
    // ATUALIZAR PRODUTO
    // =====================================

    async updateProduct(productId, formData) {

        const data = await request(
            `/products/${encodeURIComponent(productId)}`,
            {
                method: "PATCH",
                body: formData
            }
        )

        return normalizeSavedProduct(data)
    },

    // =====================================
    // DISPONIBILIDADE
    // =====================================

    updateAvailability(storeId, productId, available) {

        const formData = new FormData()

        formData.append("storeId", storeId)
        formData.append("available", String(available))

        return this.updateProduct(
            productId,
            formData
        )
    }

}

export default productsApi
