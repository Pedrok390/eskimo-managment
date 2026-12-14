
import { lazy, Suspense, useEffect, useState } from "react"
import { Routes, Route } from "react-router-dom"

import Sidebar from "./Sidebar/Sidebar"
import OrderMonitor from "./Orders/OrderMonitor"
import ProtectedRoute from "./ProtectedRoute/ProtectedRoute"
import Login from "./Login/Login"

import api from "../utils/api"

import {
    processLoginResponse
} from "../utils/managementLogin"
import settingsApi from "../utils/settingsApi"

import CurrentUserContext from "../contexts/CurrentUserContext"

// =====================================
// PÁGINAS DO MANAGEMENT
// =====================================

const Dashboard = lazy(() => import("./Dashboard/Dashboard"))
const PDV = lazy(() => import("./PDV/PDV"))
const Menu = lazy(() => import("./Menu/Menu"))
const Inventory = lazy(() => import("./Inventory/Inventory"))
const Purchases = lazy(() => import("./Purchases/Purchases"))
const Orders = lazy(() => import("./Orders/Orders"))
const Sales = lazy(() => import("./Sales/Sales"))
const Cash = lazy(() => import("./Cash/Cash"))
const Employees = lazy(() => import("./Employees/Employees"))
const Settings = lazy(() => import("./Settings/Settings"))

const PAGES = [
    { path: "/", Component: Dashboard },
    { path: "/pdv", Component: PDV },
    { path: "/menu", Component: Menu },
    { path: "/inventory", Component: Inventory },
    { path: "/purchases", Component: Purchases },
    { path: "/orders", Component: Orders },
    { path: "/sales", Component: Sales },
    { path: "/cash", Component: Cash },
    { path: "/employees", Component: Employees },
    { path: "/settings", Component: Settings }
]

function App() {

    const [isLoggedIn, setIsLoggedIn] =
        useState(false)

    const [isAuthChecking, setIsAuthChecking] =
        useState(true)

    const [currentUser, setCurrentUser] =
        useState(null)

    const [stores, setStores] =
        useState([])

    const [selectedStoreId, setSelectedStoreId] =
        useState("")

    const [storesLoading, setStoresLoading] =
        useState(true)

    const [storesError, setStoresError] =
        useState("")

    const [storesRevision, setStoresRevision] =
        useState(0)

    const [hasCart, setHasCart] =
        useState(false)

    // =====================================
    // AUTENTICAÇÃO
    // =====================================

    useEffect(() => {

        let active = true

        const token =
            sessionStorage.getItem("jwt")

        if (!token) {
            setIsAuthChecking(false)
            return
        }

        api.getCurrentUser()
            .then(user => {

                if (
                    !active ||
                    sessionStorage.getItem("jwt") !== token
                ) {
                    return
                }

                setCurrentUser(user)
                setIsLoggedIn(true)

            })
            .catch(() => {

                if (
                    !active ||
                    sessionStorage.getItem("jwt") !== token
                ) {
                    return
                }

                sessionStorage.removeItem("jwt")

                setCurrentUser(null)
                setIsLoggedIn(false)

            })
            .finally(() => {

                if (active) {
                    setIsAuthChecking(false)
                }

            })

        return () => {
            active = false
        }

    }, [])

    // =====================================
    // CARREGAR UNIDADES AUTORIZADAS
    // =====================================

    useEffect(() => {

        if (!currentUser || !isLoggedIn) {

            setStores([])
            setSelectedStoreId("")
            setStoresError("")
            setStoresLoading(false)
            setHasCart(false)

            return
        }

        let active = true

        const controller =
            new AbortController()

        setStoresLoading(true)
        setStoresError("")
        setStores([])
        setSelectedStoreId("")

        settingsApi.getStores(controller.signal)
            .then(response => {

                if (!active) return

                if (!Array.isArray(response)) {
                    throw new Error(
                        "Lista de unidades inválida"
                    )
                }

                let allowed = response.filter(
                    store => store.active !== false
                )

                if (currentUser.role !== "owner") {

                    const employeeStoreId =
                        currentUser.store?._id ||
                        currentUser.store

                    if (employeeStoreId) {

                        allowed = allowed.filter(store =>
                            String(store._id) ===
                            String(employeeStoreId)
                        )

                    }

                    if (allowed.length > 1) {

                        throw new Error(
                            "Não foi possível identificar " +
                            "a unidade do funcionário."
                        )

                    }

                }

                setStores(allowed)

                setSelectedStoreId(
                    allowed[0]?._id || ""
                )

            })
            .catch(error => {

                if (
                    !active ||
                    error.name === "AbortError"
                ) {
                    return
                }

                setStoresError(error.message)

            })
            .finally(() => {

                if (active) {
                    setStoresLoading(false)
                }

            })

        return () => {

            active = false

            controller.abort()

        }

    }, [
        currentUser,
        isLoggedIn,
        storesRevision
    ])

    // =====================================
    // UNIDADE SELECIONADA
    // =====================================

    const selectedStore =
        stores.find(
            store => store._id === selectedStoreId
        ) || null

    const canChangeStore =
        currentUser?.role === "owner" &&
        stores.length > 1

    function changeStore(storeId) {

        if (
            !canChangeStore ||
            hasCart ||
            storesLoading
        ) {
            return
        }

        if (!stores.some(
            store => store._id === storeId
        )) {
            return
        }

        setSelectedStoreId(storeId)

    }

    function reloadStores() {

        if (hasCart) return

        setStoresRevision(
            value => value + 1
        )

    }

    // =====================================
    // LOGIN
    // =====================================

    async function completeLogin(token) {

        sessionStorage.setItem("jwt", token)

        try {

            const user = await api.getCurrentUser()

            if (
                !user ||
                user.active !== true ||
                user.mustChangePassword === true ||
                !["owner", "employee"].includes(user.role)
            ) {

                throw new Error(
                    "Nao foi possivel confirmar o acesso."
                )
            }

            setStoresLoading(true)
            setCurrentUser(user)
            setIsLoggedIn(true)
            setIsAuthChecking(false)

        } catch (error) {

            handleLogout()

            throw error
        }
    }

    async function handleLogin(email, password) {

        handleLogout()

        try {

            const response =
                await api.signIn(email, password)

            return await processLoginResponse(
                response,
                completeLogin
            )

        } catch (error) {

            handleLogout()

            throw error
        }
    }

    async function handleChangeTemporaryPassword(
        token,
        newPassword
    ) {

        const response =
            await api.changeTemporaryPassword(
                token,
                newPassword
            )

        if (
            response?.mustChangePassword !== false ||
            typeof response.token !== "string" ||
            !response.token
        ) {

            throw new Error(
                "Nao foi possivel confirmar a troca de senha."
            )
        }

        await completeLogin(response.token)

        return true
    }

    // =====================================
    // LOGOUT
    // =====================================

    function handleLogout() {

        api.logout()

        setCurrentUser(null)
        setIsLoggedIn(false)
        setIsAuthChecking(false)
        setHasCart(false)

    }

    // =====================================
    // MONITOR DE PEDIDOS ONLINE
    // =====================================

    const monitorEnabled =
        isLoggedIn &&
        !isAuthChecking &&
        Boolean(currentUser)

    const monitorKey = monitorEnabled
        ? String(
            currentUser._id ||
            currentUser.id
        )
        : "guest"

    // =====================================
    // INTERFACE PRINCIPAL
    // =====================================

    return (

        <CurrentUserContext.Provider
            value={{
                currentUser,

                stores,

                selectedStore,

                selectedStoreId,

                storesLoading,

                storesError,

                canChangeStore,

                changeStore,

                reloadStores,

                hasCart,

                setHasCart
            }}
        >

            <OrderMonitor
                key={monitorKey}
                enabled={monitorEnabled}
            >

                <Routes>

                    <Route
                        path="/signin"
                        element={
                            <Login
                                handleLogin={handleLogin}
                                handleChangeTemporaryPassword={
                                    handleChangeTemporaryPassword
                                }
                            />
                        }
                    />

                    {PAGES.map(({ path, Component }) => (

                        <Route
                            key={path}
                            path={path}
                            element={

                                <ProtectedRoute
                                    isLoggedIn={isLoggedIn}
                                    isAuthChecking={isAuthChecking}
                                >

                                    <div className="page">

                                        <Sidebar
                                            handleLogout={handleLogout}
                                        />

                                        <div className="page__menu">

                                            <Suspense
                                                fallback={
                                                    <div role="status" aria-live="polite">
                                                        {"Carregando p\u00e1gina..."}
                                                    </div>
                                                }
                                            >
                                                <Component key={path} />
                                            </Suspense>

                                        </div>

                                    </div>

                                </ProtectedRoute>

                            }
                        />

                    ))}

                </Routes>

            </OrderMonitor>

        </CurrentUserContext.Provider>

    )

}

export default App
