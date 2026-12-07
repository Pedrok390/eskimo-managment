import { useContext } from "react"

import { NavLink, useLocation } from "react-router-dom"

import eskimoLogo from "../../images/eskimo-logo-white.png"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

export default function Sidebar({ handleLogout }) {

    const {
        currentUser,
        stores,
        selectedStore,
        selectedStoreId,
        canChangeStore,
        changeStore,
        hasCart,
        storesLoading
    } = useContext(CurrentUserContext)

    const { pathname } = useLocation()

    const isStorePage = [
        "/pdv",
        "/sales"
    ].includes(pathname)

    const isOwner =
        currentUser?.role === "owner"

    const canOperate = [
        "owner",
        "employee"
    ].includes(currentUser?.role)

    const showStoreSelector =
        isStorePage &&
        canChangeStore &&
        !storesLoading

    const storeName =
        isStorePage || stores?.length === 1
            ? selectedStore?.name || "Eskimó Sorveteria"
            : "Eskimó Sorveteria"

    return (

        <div className="sidebar">

            <img
                className="sidebar__logo"
                src={eskimoLogo}
                alt="Eskimó Sorveteria"
            />

            <h1 className="sidebar__title">
                {storeName}
            </h1>

            {showStoreSelector && (

                <div className="sidebar__store-selector">

                    <label htmlFor="sidebar-store">
                        Unidade atual
                    </label>

                    <select
                        id="sidebar-store"
                        value={selectedStoreId}
                        disabled={hasCart}
                        onChange={event =>
                            changeStore(event.target.value)
                        }
                    >

                        {stores.map(store => (

                            <option
                                key={store._id}
                                value={store._id}
                            >
                                {store.name}
                            </option>

                        ))}

                    </select>

                    {hasCart && (
                        <small>
                            Conclua a operação atual antes
                            de trocar de loja.
                        </small>
                    )}

                </div>

            )}

            <div className="sidebar__nav">

                <NavLink
                    to="/"
                    end
                    className="sidebar__button"
                >
                    Dashboard
                </NavLink>

                {canOperate && (

                    <NavLink
                        to="/pdv"
                        className="sidebar__button"
                    >
                        Caixa da loja
                    </NavLink>

                )}

                <NavLink
                    to="/menu"
                    className="sidebar__button"
                >
                    Cardápio
                </NavLink>

                <NavLink
                    to="/orders"
                    className="sidebar__button"
                >
                    Pedidos
                </NavLink>

                {canOperate && (

                    <>

                        <NavLink
                            to="/sales"
                            className="sidebar__button"
                        >
                            Vendas
                        </NavLink>

                        <NavLink
                            to="/cash"
                            className="sidebar__button"
                        >
                            Controle de caixa
                        </NavLink>

                    </>

                )}

                {isOwner && (

                    <>

                        <NavLink
                            to="/employees"
                            className="sidebar__button"
                        >
                            Funcionários
                        </NavLink>

                        <NavLink
                            to="/settings"
                            className="sidebar__button"
                        >
                            Configurações
                        </NavLink>

                    </>

                )}

            </div>

            <button
                type="button"
                className="sidebar__logout"
                onClick={handleLogout}
            >
                Sair
            </button>

        </div>

    )
}