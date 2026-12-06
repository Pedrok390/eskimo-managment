
import {
    useContext,
    useRef,
    useState
} from "react"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import Popup from "../Popup/Popup"

import AddProduct from
    "../Popup/components/AddProduct/AddProduct"

import Confirmation from
    "../Popup/components/Confirmation/Confirmation"

import Categories from "./Categories"

import settingsApi from "../../utils/settingsApi"
import productsApi from "../../utils/productsApi"
import categoriesApi from "../../utils/categoriesApi"

import {
    useSettingsData
} from "../../utils/useSettingsRequest"

import eskimoLogo from "../../images/eskimo-logo.png"

// =====================================
// FUNÇÕES AUXILIARES
// =====================================

function money(value) {
    if (value === undefined || value === null) {
        return "—"
    }

    return Number(value).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    )
}

function normalizeSearch(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

function availableStock(record) {
    return Math.max(
        0,
        Number(record.stock || 0) -
        Number(record.reservedStock || 0)
    )
}

function getStatus(record) {
    if (!record.available) {
        return {
            label: "Inativo",
            type: "inactive"
        }
    }

    if (availableStock(record) <= 0) {
        return {
            label: "Sem estoque",
            type: "empty"
        }
    }

    if (
        availableStock(record) <=
        Number(record.minimumStock || 0)
    ) {
        return {
            label: "Estoque baixo",
            type: "warning"
        }
    }

    return {
        label: "Disponível",
        type: "active"
    }
}

async function loadStores(_, signal) {
    const stores = await settingsApi.getStores(signal)

    if (!Array.isArray(stores)) {
        throw new Error("Lista de unidades inválida")
    }

    return stores
}

// =====================================
// PRODUTOS DA UNIDADE
// =====================================

function StoreMenu({
    store,
    isOwner,
    busy,
    onBusyChange
}) {

    const {
        data,
        setData,
        loading,
        error,
        reload
    } = useSettingsData(
        productsApi.getStoreProducts,
        store._id
    )

    const {
        data: registeredCategories,
        loading: categoriesLoading,
        error: categoriesError,
        reload: reloadCategories
    } = useSettingsData(
        categoriesApi.getCategories,
        store._id
    )

    const [search, setSearch] = useState("")
    const [category, setCategory] = useState("")
    const [status, setStatus] = useState("")
    const [popup, setPopup] = useState(null)
    const [actionError, setActionError] = useState("")
    const [success, setSuccess] = useState("")

    const mutationRef = useRef(false)

    const records = data || []

    // Combinar categorias cadastradas e categorias
    // antigas ainda presentes nos produtos.

    const categories = [
        ...new Set([
            ...(registeredCategories || [])
                .map(item => item.name),

            ...records.map(
                record => record.product?.category
            )
        ].filter(Boolean))
    ].sort((a, b) =>
        a.localeCompare(b, "pt-BR")
    )

    const filtered = records.filter(record => {
        const product = record.product

        if (!product) return false

        const matchesSearch = normalizeSearch(
            `${product.name} ${product.category}`
        ).includes(normalizeSearch(search))

        const matchesCategory =
            !category ||
            product.category === category

        const matchesStatus =
            !status ||
            getStatus(record).type === status

        return (
            matchesSearch &&
            matchesCategory &&
            matchesStatus
        )
    })

    const availableCount = records.filter(record =>
        record.available &&
        availableStock(record) > 0
    ).length

    const emptyCount = records.filter(record =>
        record.available &&
        availableStock(record) === 0
    ).length

    const inactiveCount = records.filter(record =>
        !record.available
    ).length

    // =====================================
    // POPUPS
    // =====================================

    function handleOpenPopup(type, record = null) {

        if (busy || !isOwner) return

        setActionError("")
        setSuccess("")

        setPopup({ type, record })
    }

    function handleClosePopup() {

        if (busy || mutationRef.current) return

        setPopup(null)
        setActionError("")
    }

    // =====================================
    // ATUALIZAR LISTAGEM
    // =====================================

    function handleReload() {

        if (busy) return

        reload()
        reloadCategories()
    }

    function updateRecord(saved) {

        if (
            !saved?._id ||
            !saved.product?._id ||
            String(saved.store) !== store._id
        ) {
            throw new Error(
                "Resposta incompatível com a unidade. " +
                "Atualize o cardápio."
            )
        }

        setData(current => {

            const items = current || []

            const exists = items.some(
                record => record._id === saved._id
            )

            const updated = exists

                ? items.map(record =>
                    record._id === saved._id
                        ? saved
                        : record
                )

                : [...items, saved]

            return updated.sort((a, b) =>
                a.product.name.localeCompare(
                    b.product.name,
                    "pt-BR"
                )
            )
        })
    }

    // =====================================
    // CRIAR OU EDITAR PRODUTO
    // =====================================

    async function handleSave(payload) {

        if (
            !isOwner ||
            !popup ||
            mutationRef.current ||
            !["add", "edit"].includes(popup.type)
        ) {
            throw new Error("Operação indisponível")
        }

        mutationRef.current = true

        try {

            const saved = popup.type === "edit"

                ? await productsApi.updateProduct(
                    popup.record.product._id,
                    payload
                )

                : await productsApi.createProduct(
                    payload
                )

            updateRecord(saved)

            setSuccess(
                popup.type === "edit"
                    ? "Produto atualizado com sucesso."
                    : "Produto cadastrado com sucesso."
            )

            setPopup(null)

            // Atualizar categorias após um cadastro
            // ou alteração da categoria do produto.

            reloadCategories()

        } finally {
            mutationRef.current = false
        }
    }

    // =====================================
    // ALTERAR DISPONIBILIDADE
    // =====================================

    async function handleAvailability() {

        if (
            !isOwner ||
            busy ||
            mutationRef.current ||
            popup?.type !== "availability"
        ) {
            return
        }

        mutationRef.current = true

        onBusyChange(true)
        setActionError("")

        const record = popup.record

        try {

            const saved =
                await productsApi.updateAvailability(
                    store._id,
                    record.product._id,
                    !record.available
                )

            updateRecord(saved)

            setSuccess(
                saved.available
                    ? "Produto reativado com sucesso."
                    : "Produto desativado com sucesso."
            )

            setPopup(null)

        } catch (error) {

            setActionError(error.message)

        } finally {

            mutationRef.current = false
            onBusyChange(false)
        }
    }

    // =====================================
    // CARREGAMENTO
    // =====================================

    if (loading) {
        return (
            <p className="settings__notice">
                Carregando produtos da unidade...
            </p>
        )
    }

    if (error) {
        return (
            <div className="settings__card">

                <p className="settings__error" role="alert">
                    {error}
                </p>

                <button
                    type="button"
                    className="settings__button"
                    onClick={reload}
                >
                    Tentar novamente
                </button>

            </div>
        )
    }

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (

        <div className="menu__workspace">

            <div className="menu__metrics">

                {[
                    ["Total de produtos", records.length],
                    ["Disponíveis", availableCount],
                    ["Sem estoque", emptyCount],
                    ["Inativos", inactiveCount]
                ].map(([label, value]) => (

                    <div
                        className="menu__counter-container"
                        key={label}
                    >
                        <h3 className="menu__counter-title">
                            {label}
                        </h3>

                        <p className="menu__counter">
                            {value}
                        </p>
                    </div>

                ))}

            </div>

            {success && (
                <p className="settings__success" role="status">
                    {success}
                </p>
            )}

            {categoriesError && (
                <p className="settings__error" role="alert">
                    Não foi possível consultar o cadastro de
                    categorias. Exibindo as categorias dos produtos
                    existentes. Utilize Atualizar para tentar novamente.
                </p>
            )}

            <section className="menu__container">

                <header className="menu__container-intro">

                    <div>
                        <h2>Produtos da unidade</h2>

                        <p className="menu__description">
                            {filtered.length} produtos encontrados
                        </p>
                    </div>

                    <div className="menu__header-actions">

                        <button
                            type="button"
                            className="settings__button-secondary"
                            disabled={busy}
                            onClick={handleReload}
                        >
                            Atualizar
                        </button>

                        {isOwner && (

                            <button
                                type="button"
                                className="menu__container-button"
                                disabled={busy || categoriesLoading}
                                onClick={() =>
                                    handleOpenPopup("add")
                                }
                            >
                                + Adicionar produto
                            </button>

                        )}

                    </div>

                </header>

                {/* FILTROS */}

                <div className="menu__filters">

                    <input
                        type="search"
                        className="menu__container-search"
                        placeholder="Buscar produto..."
                        aria-label="Buscar produto"
                        value={search}
                        onChange={event =>
                            setSearch(event.target.value)
                        }
                    />

                    <select
                        aria-label="Filtrar por categoria"
                        value={category}
                        onChange={event =>
                            setCategory(event.target.value)
                        }
                    >

                        <option value="">
                            Todas as categorias
                        </option>

                        {categories.map(item => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}

                    </select>

                    <select
                        aria-label="Filtrar por situação"
                        value={status}
                        onChange={event =>
                            setStatus(event.target.value)
                        }
                    >
                        <option value="">Todos os status</option>
                        <option value="active">Disponíveis</option>
                        <option value="warning">Estoque baixo</option>
                        <option value="empty">Sem estoque</option>
                        <option value="inactive">Inativos</option>
                    </select>

                </div>

                {/* TABELA DE PRODUTOS */}

                <div className="menu__table-container">

                    <table className="menu__table">

                        <thead>
                            <tr>
                                <th>Produto</th>
                                <th>Venda</th>
                                {isOwner && <th>Custo</th>}
                                <th>Físico</th>
                                <th>Reservado</th>
                                <th>Disponível</th>
                                <th>Status</th>
                                <th>Online</th>
                                {isOwner && <th>Ações</th>}
                            </tr>
                        </thead>

                        <tbody>

                            {filtered.map(record => {

                                const product = record.product

                                const currentStatus =
                                    getStatus(record)

                                const onlineAvailable =
                                    record.available &&
                                    record.availableOnline &&
                                    availableStock(record) > 0

                                return (

                                    <tr key={record._id}>

                                        <td>
                                            <div className="menu__product">

                                                <div className="menu__table-image-container">

                                                    <img
                                                        src={
                                                            product.image?.url ||
                                                            eskimoLogo
                                                        }
                                                        className="menu__table-image"
                                                        alt={product.name}
                                                        loading="lazy"
                                                    />

                                                </div>

                                                <div>

                                                    <strong>
                                                        {product.name}
                                                    </strong>

                                                    <span>
                                                        {product.category}
                                                    </span>

                                                </div>

                                            </div>
                                        </td>

                                        <td>{money(record.price)}</td>

                                        {isOwner && (
                                            <td>{money(record.costPrice)}</td>
                                        )}

                                        <td>{record.stock ?? 0}</td>

                                        <td>{record.reservedStock ?? 0}</td>

                                        <td>{availableStock(record)}</td>

                                        <td>
                                            <span className={
                                                `menu__status menu__status--${currentStatus.type}`
                                            }>
                                                {currentStatus.label}
                                            </span>
                                        </td>

                                        <td>
                                            <span className={
                                                "menu__online " +
                                                (
                                                    onlineAvailable
                                                        ? "menu__online--enabled"
                                                        : ""
                                                )
                                            }>
                                                {onlineAvailable ? "Sim" : "Não"}
                                            </span>
                                        </td>

                                        {isOwner && (

                                            <td>

                                                <div className="menu__row-actions">

                                                    <button
                                                        type="button"
                                                        disabled={
                                                            busy ||
                                                            categoriesLoading
                                                        }
                                                        onClick={() =>
                                                            handleOpenPopup(
                                                                "edit",
                                                                record
                                                            )
                                                        }
                                                    >
                                                        Editar
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        className={
                                                            record.available
                                                                ? "menu__deactivate"
                                                                : "menu__activate"
                                                        }
                                                        onClick={() =>
                                                            handleOpenPopup(
                                                                "availability",
                                                                record
                                                            )
                                                        }
                                                    >

                                                        {record.available
                                                            ? "Desativar"
                                                            : "Reativar"}

                                                    </button>

                                                </div>

                                            </td>

                                        )}

                                    </tr>

                                )
                            })}

                            {filtered.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={isOwner ? 9 : 7}
                                        className="menu__empty"
                                    >
                                        Nenhum produto encontrado.
                                    </td>
                                </tr>
                            )}

                        </tbody>

                    </table>

                </div>

            </section>

            {/* ADICIONAR E EDITAR PRODUTOS */}

            {popup && ["add", "edit"].includes(popup.type) && (

                <Popup
                    title={
                        popup.type === "edit"
                            ? "Editar produto"
                            : "Adicionar produto"
                    }
                    onClosePopup={handleClosePopup}
                    disabled={busy}
                >

                    <AddProduct
                        key={popup.record?._id || "new"}
                        store={store}
                        record={popup.record}
                        categories={categories}
                        onSave={handleSave}
                        onCancel={handleClosePopup}
                        onBusyChange={onBusyChange}
                    />

                </Popup>

            )}

            {/* ATIVAR E DESATIVAR */}

            {popup?.type === "availability" && (

                <Popup
                    title={
                        popup.record.available
                            ? "Desativar produto"
                            : "Reativar produto"
                    }
                    size="small"
                    disabled={busy}
                    onClosePopup={handleClosePopup}
                >

                    {actionError && (

                        <p className="settings__error" role="alert">
                            {actionError}
                        </p>

                    )}

                    <Confirmation
                        message={
                            popup.record.available

                                ? `Deseja desativar ${popup.record.product.name} nesta unidade? O histórico e o estoque serão preservados.`

                                : `Deseja reativar ${popup.record.product.name} nesta unidade?`
                        }
                        confirmText={
                            busy
                                ? "Salvando..."
                                : popup.record.available
                                    ? "Desativar"
                                    : "Reativar"
                        }
                        disabled={busy}
                        onConfirm={handleAvailability}
                        onCancel={handleClosePopup}
                    />

                </Popup>

            )}

        </div>

    )
}

// =====================================
// PÁGINA PRINCIPAL DO CARDÁPIO
// =====================================

function MenuWorkspace({ userId, isOwner }) {

    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(
        loadStores,
        userId
    )

    const [storeId, setStoreId] = useState("")
    const [tab, setTab] = useState("products")
    const [busy, setBusy] = useState(false)

    const stores = data || []

    const store =
        stores.find(item => item._id === storeId) ||
        stores[0] ||
        null

    const tabs = isOwner
        ? [
            { id: "products", label: "Produtos" },
            { id: "categories", label: "Categorias" }
        ]
        : [
            { id: "products", label: "Produtos" }
        ]

    return (

        <section className="menu settings-page">

            <header className="settings__header">

                <h1>Cardápio</h1>

                <p>

                    Gerencie os produtos, categorias,
                    preços e disponibilidade da sua unidade.

                </p>

            </header>

            {loading && (
                <p className="settings__notice">
                    Carregando unidades...
                </p>
            )}

            {!loading && error && (

                <div className="settings__card">

                    <p className="settings__error" role="alert">
                        {error}
                    </p>

                    <button
                        type="button"
                        className="settings__button"
                        onClick={reload}
                    >
                        Tentar novamente
                    </button>

                </div>

            )}

            {!loading && !error && !store && (
                <p className="settings__notice">
                    Nenhuma unidade vinculada ao usuário.
                </p>
            )}

            {!loading && !error && store && (

                <>

                    {/* SELETOR DE UNIDADES */}

                    <div className="settings__store-selector">

                        <label htmlFor="menu-store">
                            Unidade selecionada
                        </label>

                        <select
                            id="menu-store"
                            value={store._id}
                            disabled={busy}
                            onChange={event =>
                                setStoreId(event.target.value)
                            }
                        >

                            {stores.map(item => (
                                <option
                                    key={item._id}
                                    value={item._id}
                                >
                                    {item.name} — {item.code}
                                </option>
                            ))}

                        </select>

                    </div>

                    {/* ABAS DO CARDÁPIO */}

                    <nav
                        className="menu__tabs"
                        aria-label="Seções do cardápio"
                    >

                        {tabs.map(item => (

                            <button
                                key={item.id}
                                type="button"
                                disabled={busy}
                                aria-pressed={tab === item.id}
                                className={
                                    "menu__tab" +
                                    (
                                        tab === item.id
                                            ? " menu__tab--active"
                                            : ""
                                    )
                                }
                                onClick={() =>
                                    setTab(item.id)
                                }
                            >
                                {item.label}
                            </button>

                        ))}

                    </nav>

                    {/* PRODUTOS */}

                    {(tab === "products" || !isOwner) && (

                        <StoreMenu
                            key={store._id}
                            store={store}
                            isOwner={isOwner}
                            busy={busy}
                            onBusyChange={setBusy}
                        />

                    )}

                    {/* CATEGORIAS */}

                    {tab === "categories" && isOwner && (

                        <Categories
                            key={store._id}
                            store={store}
                            busy={busy}
                            onBusyChange={setBusy}
                        />

                    )}

                </>

            )}

        </section>

    )
}

// =====================================
// EXPORTAR
// =====================================

export default function Menu() {

    const { currentUser } = useContext(
        CurrentUserContext
    )

    if (
        !["owner", "employee"].includes(
            currentUser?.role
        )
    ) {
        return (
            <p className="settings__error">
                Você não possui acesso ao cardápio.
            </p>
        )
    }

    const userId =
        currentUser._id ||
        currentUser.id

    return (

        <MenuWorkspace
            key={userId}
            userId={userId}
            isOwner={
                currentUser.role === "owner"
            }
        />

    )
}
