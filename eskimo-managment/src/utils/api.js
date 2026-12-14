import { API_BASE_URL } from "../config/environment.js";


class Api {
    constructor({ baseUrl }) {
        this._baseUrl = baseUrl;
    }

    // =====================================
    // AUTENTICAÇÃO E RESPOSTAS
    // =====================================

    _getToken() {
        return sessionStorage.getItem("jwt");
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

    requestPasswordRecovery(email) {
        return fetch(
            this._baseUrl + "/users/recover-password",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email }),
                cache: "no-store"
            }
        ).then(res => this._checkResponse(res));
    }

    verifyPasswordRecovery(email, code) {
        return fetch(
            this._baseUrl + "/users/recover-password/verify",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email, code }),
                cache: "no-store"
            }
        ).then(res => this._checkResponse(res));
    }

    changeTemporaryPassword(token, newPassword) {
        return fetch(
            this._baseUrl +
            "/users/change-temporary-password",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    Authorization: "Bearer " + token
                },

                body: JSON.stringify({
                    newPassword
                }),

                cache: "no-store"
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
        sessionStorage.removeItem("jwt");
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

    getIfoodManagementStatus(orderId, signal) {

        return fetch(
            `${this._baseUrl}/orders/online/management/${encodeURIComponent(orderId)}/delivery/ifood`,
            {
                method: "GET",
                cache: "no-store",
                headers: this._getJsonHeaders(),
                signal
            }
        ).then(res => this._checkResponse(res));
    }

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

    getLalamoveManagementDelivery(orderId) {

        return fetch(

            this._baseUrl +

            "/orders/online/management/" +

            encodeURIComponent(orderId) +

            "/delivery/lalamove",

            {

                method: "GET",

                headers: this._getJsonHeaders(),

                cache: "no-store"
            }

        ).then(res => this._checkResponse(res));
    }

    requestLalamoveManagementDelivery(orderId) {

        return fetch(

            this._baseUrl +

            "/orders/online/management/" +

            encodeURIComponent(orderId) +

            "/delivery/lalamove",

            {

                method: "POST",

                headers: this._getJsonHeaders(),

                body: JSON.stringify({}),

                cache: "no-store"
            }

        ).then(res => this._checkResponse(res));
    }

    cancelLalamoveManagementDelivery(orderId) {

        return fetch(

            this._baseUrl +

            "/orders/online/management/" +

            encodeURIComponent(orderId) +

            "/delivery/lalamove/cancel",

            {

                method: "POST",

                headers: this._getJsonHeaders(),

                body: JSON.stringify({}),

                cache: "no-store"
            }

        ).then(res => this._checkResponse(res));
    }

    refreshLalamoveManagementDelivery(orderId) {

        return fetch(

            this._baseUrl +

            "/orders/online/management/" +

            encodeURIComponent(orderId) +

            "/delivery/lalamove/refresh",

            {

                method: "POST",

                headers: this._getJsonHeaders(),

                body: JSON.stringify({}),

                cache: "no-store"
            }

        ).then(res => this._checkResponse(res));
    }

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

    getEmployees(storeId, signal) {
        const query = storeId
            ? "?storeId=" + encodeURIComponent(storeId)
            : "";

        return fetch(
            this._baseUrl + "/users/employees" + query,
            {
                headers: this._getJsonHeaders(),
                cache: "no-store",
                signal
            }
        ).then(res => this._checkResponse(res));
    }

    createEmployee(data) {
        return fetch(
            this._baseUrl + "/users/employees",
            {
                method: "POST",
                headers: this._getJsonHeaders(),
                body: JSON.stringify(data)
            }
        ).then(res => this._checkResponse(res));
    }

    updateEmployeeAccess(userId, storeId, active) {
        const action = active ? "enable" : "disable";

        return fetch(
            this._baseUrl +
            "/users/employees/" +
            encodeURIComponent(userId) +
            "/" + action +
            "?storeId=" + encodeURIComponent(storeId),
            {
                method: "PATCH",
                headers: this._getJsonHeaders()
            }
        ).then(res => this._checkResponse(res));
    }

    updateEmployee(userId, data) {

        return fetch(

            this._baseUrl +
            "/users/employees/" +
            encodeURIComponent(userId),

            {

                method: "PATCH",

                headers: this._getJsonHeaders(),

                body: JSON.stringify(data)
            }

        ).then(res => this._checkResponse(res));
    }

    resetEmployeePassword(userId, storeId) {
        return fetch(
            this._baseUrl +
            "/users/employees/" +
            encodeURIComponent(userId) +
            "/reset-password",
            {
                method: "POST",
                headers: this._getJsonHeaders(),
                body: JSON.stringify({ storeId })
            }
        ).then(res => this._checkResponse(res));
    }
}

const api = new Api({
    baseUrl:
        API_BASE_URL
});

export default api;
