import { API_BASE_URL } from "../config/environment.js";


class Api {
    constructor({ baseUrl }) {
        this._baseUrl = baseUrl;
    }

    // =====================================
    // AUTENTICAÇÃO E RESPOSTAS
    // =====================================

    _getToken() {
        return localStorage.getItem("jwt");
    }

    async _checkResponse(res) {
        let data;

        try {
            data = await res.json();
        } catch {
            data = null;
        }

        if (res.ok) {
            return data;
        }

        const error = new Error(
            data?.message ||
            "Erro na requisição"
        );

        error.status = res.status;
        error.code = data?.code || null;

        throw error;
    }

    _getJsonHeaders() {
        return {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this._getToken()}`
        };
    }

    // =====================================
    // AUTENTICAÇÃO
    // =====================================

    signIn(email, password) {
        return fetch(
            `${this._baseUrl}/users/signin`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password
                })
            }
        ).then(res => this._checkResponse(res));
    }

    getCurrentUser() {
        return fetch(
            `${this._baseUrl}/users/me`,
            {
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    logout() {
        localStorage.removeItem("jwt");
    }

    // =====================================
    // PRODUTOS
    // =====================================

    getProducts() {
        return fetch(
            `${this._baseUrl}/products`
        ).then(res => this._checkResponse(res));
    }

    getProduct(productId) {
        return fetch(
            `${this._baseUrl}/products/${productId}`
        ).then(res => this._checkResponse(res));
    }

    createProduct(productData) {
        return fetch(
            `${this._baseUrl}/products`,
            {
                method: "POST",
                headers: {
                    Authorization:
                        `Bearer ${this._getToken()}`
                },
                body: productData
            }
        ).then(res => this._checkResponse(res));
    }

    updateProduct(productId, productData) {
        return fetch(
            `${this._baseUrl}/products/${productId}`,
            {
                method: "PATCH",
                headers: {
                    Authorization:
                        `Bearer ${this._getToken()}`
                },
                body: productData
            }
        ).then(res => this._checkResponse(res));
    }

    deleteProduct(productId) {
        return fetch(
            `${this._baseUrl}/products/${productId}`,
            {
                method: "DELETE",
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    updateProductAvailability(productId, available) {
        return fetch(
            `${this._baseUrl}/products/${productId}/availability`,
            {
                method: "PATCH",
                headers: this._getJsonHeaders(),
                body: JSON.stringify({
                    available
                })
            }
        ).then(res => this._checkResponse(res));
    }

    // =====================================
    // PEDIDOS - SISTEMA ANTIGO
    // =====================================

    getOrders() {
        return fetch(
            `${this._baseUrl}/orders`,
            {
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    getOrder(orderId) {
        return fetch(
            `${this._baseUrl}/orders/${orderId}`,
            {
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    updateOrderStatus(orderId, status) {
        return fetch(
            `${this._baseUrl}/orders/${orderId}/status`,
            {
                method: "PATCH",
                headers: this._getJsonHeaders(),
                body: JSON.stringify({
                    status
                })
            }
        ).then(res => this._checkResponse(res));
    }

    cancelOrder(orderId) {
        return fetch(
            `${this._baseUrl}/orders/${orderId}/cancel`,
            {
                method: "PATCH",
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    // =====================================
    // PEDIDOS ONLINE V2
    // =====================================

    getOnlineOrders(signal) {
        return fetch(
            `${this._baseUrl}/orders/online/management`,
            {
                method: "GET",
                cache: "no-store",
                headers: this._getJsonHeaders(),
                signal
            }
        ).then(res => this._checkResponse(res));
    }

    prepareOnlineOrder(orderId) {
        return fetch(
            `${this._baseUrl}/orders/online/management/${encodeURIComponent(orderId)}/prepare`,
            {
                method: "PATCH",
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    // =====================================
    // SOLICITAR ENTREGADOR
    // =====================================

    requestOnlineDelivery(orderId, packageSize) {
        return fetch(
            `${this._baseUrl}/orders/online/management/${encodeURIComponent(orderId)}/delivery`,
            {
                method: "POST",
                headers: this._getJsonHeaders(),
                body: JSON.stringify({
                    packageSize
                })
            }
        ).then(res => this._checkResponse(res));
    }

    // =====================================
    // ATUALIZAR ENTREGA
    // =====================================

    refreshOnlineDelivery(orderId) {
        return fetch(
            `${this._baseUrl}/orders/online/management/${encodeURIComponent(orderId)}/delivery/refresh`,
            {
                method: "POST",
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    // =====================================
    // RECUPERAR ENTREGA
    // =====================================

    recoverOnlineDelivery(
        orderId,
        providerDeliveryId
    ) {
        return fetch(
            `${this._baseUrl}/orders/online/management/${encodeURIComponent(orderId)}/delivery/recover`,
            {
                method: "POST",
                headers: this._getJsonHeaders(),
                body: JSON.stringify({
                    providerDeliveryId
                })
            }
        ).then(res => this._checkResponse(res));
    }

    // =====================================
    // FUNCIONÁRIOS
    // =====================================

    getEmployees() {
        return fetch(
            `${this._baseUrl}/users/employees`,
            {
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }
}

const api = new Api({
    baseUrl:
        API_BASE_URL
});

export default api;
