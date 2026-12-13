
import { useContext } from "react"

import {
    NavLink,
    useLocation
} from "react-router-dom"

import {
    FiGrid,
    FiMonitor,
    FiBookOpen,
    FiPackage,
    FiTruck,
    FiShoppingBag,
    FiFileText,
    FiDollarSign,
    FiUsers,
    FiSettings,
    FiLogOut,
    FiChevronRight,
    FiMapPin
} from "react-icons/fi"

import eskimoLogo from
    "../../images/eskimo-logo-white.png"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

// =====================================
// LINK DE NAVEGAÇÃO
// =====================================

function SidebarLink({
    to,
    icon: Icon,
    children,
    end = false
}) {
    return (
        <NavLink
            to={to}
            end={end}
            className="sidebar__button"
        >
            <Icon
                className="sidebar__icon"
                aria-hidden="true"
            />

            <span className="sidebar__button-text">
                {children}
            </span>

            <FiChevronRight
                className="sidebar__arrow"
                aria-hidden="true"
            />
        </NavLink>
    )
}

// =====================================
// SIDEBAR
// =====================================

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
        "/sales",
        "/inventory",
        "/purchases",
        "/employees"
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

        <aside className="sidebar">

            {/* IDENTIDADE VISUAL */}

            <header className="sidebar__brand">

                <img
                    className="sidebar__logo"
                    src={eskimoLogo}
                    alt="Eskimó Sorveteria"
                />

                <h1 className="sidebar__title">
                    {storeName}
                </h1>

                <span className="sidebar__subtitle">
                    Management
                </span>

            </header>

            {/* SELETOR DE UNIDADE */}

            {showStoreSelector && (

                <div className="sidebar__store-selector">

                    <label htmlFor="sidebar-store">

                        <FiMapPin aria-hidden="true" />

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

            {/* NAVEGAÇÃO */}

            <nav
                className="sidebar__nav"
                aria-label="Menu principal"
            >

                {/* GERAL */}

                <div className="sidebar__group">

                    <span className="sidebar__group-title">
                        Geral
                    </span>

                    <SidebarLink
                        to="/"
                        icon={FiGrid}
                        end
                    >
                        Dashboard
                    </SidebarLink>

                </div>

                {/* OPERAÇÃO */}

                <div className="sidebar__group">

                    <span className="sidebar__group-title">
                        Operação
                    </span>

                    {canOperate && (

                        <SidebarLink
                            to="/pdv"
                            icon={FiMonitor}
                        >
                            Caixa da loja
                        </SidebarLink>

                    )}

                    <SidebarLink
                        to="/menu"
                        icon={FiBookOpen}
                    >
                        Cardápio
                    </SidebarLink>

                    {canOperate && (
                        <SidebarLink
                            to="/inventory"
                            icon={FiPackage}
                        >
                            Estoque
                        </SidebarLink>
                    )}

                    {canOperate && (
                        <SidebarLink
                            to="/purchases"
                            icon={FiTruck}
                        >
                            Compras
                        </SidebarLink>
                    )}

                    <SidebarLink
                        to="/orders"
                        icon={FiShoppingBag}
                    >
                        Pedidos
                    </SidebarLink>

                    {canOperate && (

                        <>

                            <SidebarLink
                                to="/sales"
                                icon={FiFileText}
                            >
                                Vendas
                            </SidebarLink>

                            <SidebarLink
                                to="/cash"
                                icon={FiDollarSign}
                            >
                                Controle de caixa
                            </SidebarLink>

                        </>

                    )}

                </div>

                {/* ADMINISTRAÇÃO */}

                {isOwner && (

                    <div className="sidebar__group">

                        <span className="sidebar__group-title">
                            Administração
                        </span>

                        <SidebarLink
                            to="/employees"
                            icon={FiUsers}
                        >
                            Funcionários
                        </SidebarLink>

                        <SidebarLink
                            to="/settings"
                            icon={FiSettings}
                        >
                            Configurações
                        </SidebarLink>

                    </div>

                )}

            </nav>

            {/* RODAPÉ */}

            <footer className="sidebar__footer">

                <button
                    type="button"
                    className="sidebar__logout"
                    onClick={handleLogout}
                >

                    <FiLogOut
                        className="sidebar__icon"
                        aria-hidden="true"
                    />

                    <span>Sair</span>

                </button>

            </footer>

        </aside>

    )
}
