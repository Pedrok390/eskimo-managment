
import { useEffect, useState } from "react"

import { Routes, Route } from "react-router-dom"

import Sidebar from "./Sidebar/Sidebar"
import Menu from "./Menu/Menu"
import Dashboard from "./Dashboard/Dashboard"
import Orders from "./Orders/Orders"
import OrderMonitor from "./Orders/OrderMonitor"
import ProtectedRoute from "./ProtectedRoute/ProtectedRoute"
import Login from "./Login/Login"

import api from "../utils/api"

import CurrentUserContext from "../contexts/CurrentUserContext"

function App() {
    const [isLoggedIn, setIsLoggedIn] = useState(false)

    const [isAuthChecking, setIsAuthChecking] =
        useState(true)

    const [products, setProducts] = useState([])
    const [popup, setPopup] = useState(null)

    const [currentUser, setCurrentUser] =
        useState(null)

    // =====================================
    // VERIFICAR AUTENTICAÇÃO
    // =====================================

    useEffect(() => {
        let active = true

        const token =
            localStorage.getItem("jwt")

        if (!token) {
            setIsAuthChecking(false)
            return
        }

        api.getCurrentUser()
            .then(user => {
                if (
                    !active ||
                    localStorage.getItem("jwt") !== token
                ) {
                    return
                }

                setCurrentUser(user)
                setIsLoggedIn(true)
            })
            .catch(() => {
                if (
                    !active ||
                    localStorage.getItem("jwt") !== token
                ) {
                    return
                }

                localStorage.removeItem("jwt")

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
    // CARREGAR PRODUTOS
    // =====================================

    useEffect(() => {
        let active = true

        api.getProducts()
            .then(products => {
                if (active) {
                    setProducts(products)
                }
            })
            .catch(error => {
                console.error(error)
            })

        return () => {
            active = false
        }
    }, [])

    // =====================================
    // LOGIN
    // =====================================

    function handleLogin(email, password) {
        return api.signIn(email, password)
            .then(data => {
                if (!data?.token) {
                    throw new Error(
                        "Token não recebido."
                    )
                }

                localStorage.setItem(
                    "jwt",
                    data.token
                )

                return api.getCurrentUser()
            })
            .then(user => {
                setCurrentUser(user)
                setIsLoggedIn(true)
                setIsAuthChecking(false)
            })
            .catch(error => {
                api.logout()

                setCurrentUser(null)
                setIsLoggedIn(false)
                setIsAuthChecking(false)

                throw error
            })
    }

    // =====================================
    // LOGOUT
    // =====================================

    function handleLogout() {
        api.logout()

        setCurrentUser(null)
        setIsLoggedIn(false)
        setIsAuthChecking(false)
        setPopup(null)
    }

    // =====================================
    // POPUPS
    // =====================================

    function handleOpenPopup(popupItem) {
        setPopup(popupItem)
    }

    function handleClosePopup() {
        setPopup(null)
    }

    // =====================================
    // CRIAR PRODUTO
    // =====================================

    function handleCreateProduct(productData) {
        return api.createProduct(productData)
            .then(newProduct => {
                setProducts(currentProducts => [
                    ...currentProducts,
                    newProduct
                ])

                handleClosePopup()
            })
    }

    // =====================================
    // ATUALIZAR PRODUTO
    // =====================================

    function handleUpdateProduct(
        productId,
        productData
    ) {
        return api.updateProduct(
            productId,
            productData
        )
            .then(updatedProduct => {
                setProducts(currentProducts =>
                    currentProducts.map(product =>
                        product._id === updatedProduct._id
                            ? updatedProduct
                            : product
                    )
                )

                handleClosePopup()
            })
    }

    // =====================================
    // EXCLUIR PRODUTO
    // =====================================

    function handleDeleteProduct(product) {
        return api.deleteProduct(product._id)
            .then(() => {
                setProducts(currentProducts =>
                    currentProducts.filter(
                        currentProduct =>
                            currentProduct._id !== product._id
                    )
                )
            })
    }

    // =====================================
    // MONITOR DE PEDIDOS
    // =====================================

    const monitorEnabled =
        isLoggedIn &&
        !isAuthChecking &&
        Boolean(currentUser)

    const monitorKey =
        monitorEnabled
            ? String(
                currentUser._id ||
                currentUser.id ||
                "authenticated"
            )
            : "guest"

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (
        <CurrentUserContext.Provider
            value={{ currentUser }}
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
                            />
                        }
                    />

                    <Route
                        path="/"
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
                                        <Dashboard />
                                    </div>
                                </div>
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/menu"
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
                                        <Menu
                                            products={products}
                                            popup={popup}
                                            onOpenPopup={handleOpenPopup}
                                            onClosePopup={handleClosePopup}
                                            handleCreateProduct={handleCreateProduct}
                                            handleUpdateProduct={handleUpdateProduct}
                                            handleDeleteProduct={handleDeleteProduct}
                                        />
                                    </div>
                                </div>
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/orders"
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
                                        <Orders />
                                    </div>
                                </div>
                            </ProtectedRoute>
                        }
                    />
                </Routes>
            </OrderMonitor>
        </CurrentUserContext.Provider>
    )
}

export default App
