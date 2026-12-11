import {
    useContext,
    useEffect,
    useState,
    useRef
} from "react"

import {
    FiPackage,
    FiLock,
    FiRefreshCw,
    FiSearch,
    FiAlertTriangle,
    FiDollarSign,
    FiTrendingUp,
    FiCheckCircle,
    FiArchive,
    FiFilter,
    FiGrid,
    FiRepeat,
    FiArrowDown,
    FiArrowUp,
    FiClipboard
} from "react-icons/fi"

import CurrentUserContext from "../../contexts/CurrentUserContext"

import inventoryApi from "../../utils/inventoryApi"
import Popup from "../Popup/Popup"

// =====================================
// CONFIGURAÇÕES
// =====================================

const STATUS_NAMES = {
    normal: "Normal",
    low_stock: "Estoque baixo",
    fully_reserved: "Totalmente reservado",
    out_of_stock: "Sem estoque",
    review: "Revisão necessária"
}

const ISSUE_NAMES = {
    product_not_found: "Produto não identificado",
    invalid_stock: "Estoque físico inválido",
    invalid_reserved_stock: "Reserva inválida",
    invalid_minimum_stock: "Estoque mínimo inválido",
    reserved_exceeds_stock: "Reserva superior ao estoque físico"
}

const numberFormatter =
    new Intl.NumberFormat("pt-BR")

const currencyFormatter =
    new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL"
    })

function formatNumber(value) {
    return Number.isSafeInteger(value)
        ? numberFormatter.format(value)
        : "—"
}

function formatMoney(value) {
    return Number.isSafeInteger(value)
        ? currencyFormatter.format(value / 100)
        : "—"
}

function normalizeText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

function formatUpdatedAt(value) {
    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })
        : "—"
}

// =====================================
// INDICADORES
// =====================================

function InventoryMetric({
    title,
    value,
    description,
    icon: Icon,
    tone = "default"
}) {
    return (
        <article className="inventory__metric">

            <div className="inventory__metric-heading">
                <span>{title}</span>

                <div className="inventory__metric-icon">
                    <Icon />
                </div>
            </div>

            <strong className={
                `inventory__metric-value inventory__metric-value_${tone}`
            }>
                {value}
            </strong>

            {description && (
                <small>{description}</small>
            )}

        </article>
    )
}

function InventoryMetrics({ data }) {
    const { summary, permissions } = data

    const restockCount = data.items.filter(item =>
        item.replenishmentQuantity > 0
    ).length

    return (
        <section className="inventory__metrics">

            <InventoryMetric
                title="Produtos cadastrados"
                value={formatNumber(summary.totalProducts)}
                description={`${summary.activeProducts} disponíveis para venda`}
                icon={FiPackage}
            />

            <InventoryMetric
                title="Estoque físico"
                value={formatNumber(summary.totalStock)}
                description="Unidades registradas no estoque"
                icon={FiArchive}
            />

            <InventoryMetric
                title="Estoque reservado"
                value={formatNumber(summary.totalReservedStock)}
                description="Comprometido com pedidos"
                icon={FiLock}
                tone="warning"
            />

            <InventoryMetric
                title="Estoque disponível"
                value={formatNumber(summary.totalAvailableStock)}
                description="Saldo livre para novas operações"
                icon={FiCheckCircle}
                tone="positive"
            />

            <InventoryMetric
                title="Estoque baixo"
                value={formatNumber(summary.statuses.low_stock)}
                description="Produtos no mínimo ou abaixo dele"
                icon={FiAlertTriangle}
                tone="warning"
            />

            <InventoryMetric
                title="Sem estoque físico"
                value={formatNumber(summary.statuses.out_of_stock)}
                description="Produtos com saldo físico zero"
                icon={FiPackage}
                tone="negative"
            />

            <InventoryMetric
                title="Produtos para reposição"
                value={formatNumber(restockCount)}
                description="Abaixo do estoque mínimo"
                icon={FiTrendingUp}
                tone="warning"
            />

            <InventoryMetric
                title="Totalmente reservados"
                value={formatNumber(summary.statuses.fully_reserved)}
                description="Sem saldo livre, apesar do estoque físico"
                icon={FiLock}
            />

            {permissions.viewCosts && (
                <InventoryMetric
                    title={
                        summary.costValueComplete
                            ? "Custo estimado do estoque"
                            : "Custo conhecido do estoque"
                    }
                    value={
                        formatMoney(
                            summary.costValueComplete
                                ? summary.costValueInCents
                                : summary.knownCostValueInCents
                        )
                    }
                    description={
                        summary.costValueComplete
                            ? "Com base no custo cadastrado"
                            : "Valor parcial — existem dados indisponíveis"
                    }
                    icon={FiDollarSign}
                />
            )}

            <InventoryMetric
                title="Valor potencial de venda"
                value={formatMoney(summary.retailValueInCents)}
                description="Estoque físico ao preço cadastrado"
                icon={FiDollarSign}
            />

        </section>
    )
}

// =====================================
// TABELA DE ESTOQUE
// =====================================

function InventoryTable({
    items,
    permissions,
    onMovement
}) {
    return (
        <div className="inventory__table-wrapper">

            <table className="inventory__table">

                <thead>
                    <tr>
                        <th>Produto</th>
                        <th>Físico</th>
                        <th>Reservado</th>
                        <th>Disponível</th>
                        <th>Mínimo</th>
                        <th>Reposição</th>

                        {permissions.viewCosts && (
                            <>
                                <th>Custo unitário</th>
                                <th>Custo total</th>
                            </>
                        )}

                        <th>Situação</th>

                        {permissions.manualMovements && (
                            <th>Ações</th>
                        )}
                    </tr>
                </thead>

                <tbody>

                    {items.map(item => (
                        <tr key={item.storeProductId}>

                            <td>
                                <div className="inventory__product">

                                    <div className="inventory__product-image">
                                        {item.image ? (
                                            <img
                                                src={item.image}
                                                alt=""
                                                loading="lazy"
                                            />
                                        ) : (
                                            <FiPackage />
                                        )}
                                    </div>

                                    <div className="inventory__product-name">

                                        <strong>{item.name}</strong>

                                        <small>{item.category}</small>

                                        {!item.available && (
                                            <small className="inventory__inactive">
                                                Indisponível para venda
                                            </small>
                                        )}

                                        {item.issues.length > 0 && (
                                            <small className="inventory__issue">
                                                {item.issues.map(issue =>
                                                    ISSUE_NAMES[issue] || issue
                                                ).join(" · ")}
                                            </small>
                                        )}

                                    </div>

                                </div>
                            </td>

                            <td>{formatNumber(item.stock)}</td>

                            <td className="inventory__reserved">
                                {formatNumber(item.reservedStock)}
                            </td>

                            <td>
                                <strong className={
                                    `inventory__quantity inventory__quantity_${item.status}`
                                }>
                                    {formatNumber(item.availableStock)}
                                </strong>
                            </td>

                            <td>{formatNumber(item.minimumStock)}</td>

                            <td>
                                {formatNumber(item.replenishmentQuantity)}
                            </td>

                            {permissions.viewCosts && (
                                <>
                                    <td>
                                        {formatMoney(item.unitCostInCents)}
                                    </td>

                                    <td>
                                        {formatMoney(item.stockCostInCents)}
                                    </td>
                                </>
                            )}

                            <td>
                                <span className={
                                    `inventory__status inventory__status_${item.status}`
                                }>
                                    {STATUS_NAMES[item.status]}
                                </span>
                            </td>

                            {permissions.manualMovements && (
                                <td>
                                    <button
                                        type="button"
                                        className="inventory__row-action"
                                        disabled={!canMoveInventoryItem(item)}
                                        title={`Movimentar ${item.name}`}
                                        aria-label={`Movimentar ${item.name}`}
                                        onClick={() =>
                                            onMovement(
                                                item.storeProductId,
                                                "adjustment"
                                            )
                                        }
                                    >
                                        <FiRepeat />
                                        Movimentar
                                    </button>
                                </td>
                            )}

                        </tr>
                    ))}

                </tbody>

            </table>

            {items.length === 0 && (
                <div className="inventory__empty">

                    <FiPackage />

                    <strong>Nenhum produto encontrado</strong>

                    <p>
                        Verifique os filtros utilizados.
                    </p>

                </div>
            )}

        </div>
    )
}

// =====================================
// FILTROS DE ESTOQUE
// =====================================

function InventoryProducts({ data, onMovement }) {
    const [search, setSearch] = useState("")
    const [category, setCategory] = useState("")
    const [status, setStatus] = useState("")
    const [availability, setAvailability] = useState("all")

    const query = normalizeText(search)

    const items = data.items.filter(item => {
        const matchesSearch =
            !query ||
            normalizeText(
                `${item.name} ${item.category}`
            ).includes(query)

        const matchesCategory =
            !category ||
            item.category === category

        const matchesStatus =
            !status ||
            item.status === status

        const matchesAvailability =
            availability === "all" ||
            (
                availability === "active"
                    ? item.available
                    : !item.available
            )

        return (
            matchesSearch &&
            matchesCategory &&
            matchesStatus &&
            matchesAvailability
        )
    })

    function clearFilters() {
        setSearch("")
        setCategory("")
        setStatus("")
        setAvailability("all")
    }

    return (
        <section className="inventory__panel">

            <div className="inventory__section-heading">
                <div>
                    <h2>Produtos em estoque</h2>
                    <p>
                        Consulte os saldos e a necessidade de reposição.
                    </p>
                </div>

                <FiPackage />
            </div>

            <div className="inventory__filters">

                <label className="inventory__field inventory__field_search">

                    <span>Pesquisar produto</span>

                    <div className="inventory__search">

                        <FiSearch />

                        <input
                            type="search"
                            value={search}
                            placeholder="Nome do produto..."
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                </label>

                <label className="inventory__field">

                    <span>Categoria</span>

                    <select
                        value={category}
                        onChange={event =>
                            setCategory(event.target.value)
                        }
                    >
                        <option value="">
                            Todas as categorias
                        </option>

                        {data.categories.map(name => (
                            <option key={name} value={name}>
                                {name}
                            </option>
                        ))}
                    </select>

                </label>

                <label className="inventory__field">

                    <span>Situação</span>

                    <select
                        value={status}
                        onChange={event =>
                            setStatus(event.target.value)
                        }
                    >
                        <option value="">
                            Todas as situações
                        </option>

                        {Object.entries(STATUS_NAMES).map(
                            ([id, name]) => (
                                <option key={id} value={id}>
                                    {name}
                                </option>
                            )
                        )}
                    </select>

                </label>

                <label className="inventory__field">

                    <span>Disponibilidade comercial</span>

                    <select
                        value={availability}
                        onChange={event =>
                            setAvailability(event.target.value)
                        }
                    >
                        <option value="all">Todos</option>
                        <option value="active">Disponíveis</option>
                        <option value="inactive">Indisponíveis</option>
                    </select>

                </label>

            </div>

            <div className="inventory__results">

                <span>
                    Exibindo {formatNumber(items.length)}
                    {" de "}
                    {formatNumber(data.items.length)}
                    {" produtos"}
                </span>

                <button
                    type="button"
                    className="inventory__button"
                    onClick={clearFilters}
                >
                    <FiFilter />
                    Limpar filtros
                </button>

            </div>

            <InventoryTable
                items={items}
                permissions={data.permissions}
                onMovement={onMovement}
            />

            <p className="inventory__note">
                Reposição indica a quantidade necessária
                para alcançar o estoque mínimo cadastrado,
                considerando o saldo disponível.
            </p>

        </section>
    )
}

// =====================================
// ÁREA DE TRABALHO
// =====================================

// =====================================
// NAVEGAÇÃO DO ESTOQUE
// =====================================

const INVENTORY_TABS = [
    {
        id: "overview",
        name: "Visão geral",
        Icon: FiGrid
    },
    {
        id: "stock",
        name: "Estoque atual",
        Icon: FiPackage
    },
    {
        id: "movements",
        name: "Movimentações",
        Icon: FiRepeat
    },
    {
        id: "count",
        name: "Inventário físico",
        Icon: FiClipboard
    }
]

function InventoryNavigation({
    activeTab,
    onChange,
    disabled,
    canCount
}) {
    const tabs = INVENTORY_TABS.filter(tab =>
        tab.id !== "count" || canCount
    )
    return (
        <nav
            className={
                `inventory__navigation ${
                    canCount
                        ? "inventory__navigation_count"
                        : ""
                }`
            }
            aria-label="Seções do estoque"
        >
            {tabs.map(tab => {
                const Icon = tab.Icon

                const active =
                    activeTab === tab.id

                return (
                    <button
                        key={tab.id}
                        type="button"
                        disabled={disabled}
                        aria-pressed={active}
                        className={
                            `inventory__nav-tab ${
                                active
                                    ? "inventory__nav-tab_active"
                                    : ""
                            }`
                        }
                        onClick={() => onChange(tab.id)}
                    >
                        <Icon aria-hidden="true" />
                        <span>{tab.name}</span>
                    </button>
                )
            })}
        </nav>
    )
}

// =====================================
// TIPOS DE MOVIMENTAÇÃO
// =====================================

const MOVEMENT_TYPES = [
    {
        id: "purchase",
        name: "Entrada de mercadoria",
        description:
            "Adicionar mercadorias recebidas ao estoque.",
        Icon: FiArrowDown,
        tone: "positive"
    },
    {
        id: "loss",
        name: "Perda ou avaria",
        description:
            "Registrar produtos danificados, vencidos ou perdidos.",
        Icon: FiArrowUp,
        tone: "negative"
    },
    {
        id: "adjustment",
        name: "Ajuste de estoque",
        description:
            "Corrigir diferenças no saldo registrado.",
        Icon: FiRepeat,
        tone: "neutral"
    }
]

function canMoveInventoryItem(item) {
    return (
        item.status !== "review" &&
        Boolean(item.productId) &&
        Number.isSafeInteger(item.stock) &&
        Number.isSafeInteger(item.reservedStock) &&
        Number.isSafeInteger(item.availableStock)
    )
}

// =====================================
// PAINEL DE MOVIMENTAÇÕES
// =====================================

function InventoryMovements({
    data,
    onMovement
}) {
    if (!data.permissions.manualMovements) {
        return (
            <section className="inventory__panel">

                <div className="inventory__section-heading">
                    <div>
                        <h2>Movimentações</h2>
                        <p>
                            Entradas, perdas e ajustes manuais
                            são exclusivos do proprietário.
                        </p>
                    </div>

                    <FiLock />
                </div>

                <p className="inventory__note">
                    Consulte o histórico de movimentações
                    da sua unidade abaixo.
                </p>

            </section>
        )
    }

    const hasEligibleProducts =
        data.items.some(canMoveInventoryItem)

    return (
        <section className="inventory__panel">

            <div className="inventory__section-heading">

                <div>
                    <h2>Movimentações de estoque</h2>
                    <p>
                        Registre entradas, perdas e ajustes
                        da unidade selecionada.
                    </p>
                </div>

                <FiRepeat />

            </div>

            <div className="inventory__movement-options">

                {MOVEMENT_TYPES.map(item => {
                    const Icon = item.Icon

                    return (
                        <button
                            type="button"
                            key={item.id}
                            disabled={!hasEligibleProducts}
                            className={
                                `inventory__movement-option inventory__movement-option_${item.tone}`
                            }
                            onClick={() =>
                                onMovement("", item.id)
                            }
                        >
                            <div className="inventory__movement-icon">
                                <Icon />
                            </div>

                            <strong>{item.name}</strong>

                            <p>{item.description}</p>

                        </button>
                    )
                })}

            </div>

            {!hasEligibleProducts && (
                <p className="inventory__note">
                    Nenhum produto possui saldo válido
                    para movimentação manual.
                </p>
            )}

            <p className="inventory__note">
                Cada operação registra o responsável,
                a quantidade e os saldos antes e depois.
                Produtos reservados não podem ser retirados
                por movimentações manuais.
            </p>

        </section>
    )
}

// =====================================
// POPUP DE MOVIMENTAÇÃO
// =====================================

// =====================================
// PESQUISA DE PRODUTOS NO POPUP
// =====================================

function MovementProductSearch({
    products,
    selectedId,
    onChange
}) {
    const [search, setSearch] =
        useState("")

    const query =
        normalizeText(search)

    const filtered =
        products.filter(item =>
            normalizeText(
                `${item.name} ${item.category}`
            ).includes(query)
        )

    const selected =
        products.find(item =>
            item.storeProductId === selectedId
        )

    return (
        <div className="inventory-product-picker">

            <label className="inventory-movement__field">

                <span>Pesquisar produto</span>

                <div className="inventory-product-picker__search">

                    <FiSearch aria-hidden="true" />

                    <input
                        type="search"
                        value={search}
                        autoComplete="off"
                        placeholder="Digite o nome ou categoria..."
                        onChange={event => {
                            setSearch(event.target.value)

                            // Exigir nova seleção para
                            // evitar movimentar outro produto.
                            onChange("")
                        }}
                    />

                </div>

            </label>

            {selected && (
                <div className="inventory-product-picker__selected">

                    <FiCheckCircle />

                    <div>
                        <small>Produto selecionado</small>
                        <strong>{selected.name}</strong>
                    </div>

                    <button
                        type="button"
                        onClick={() => onChange("")}
                    >
                        Alterar
                    </button>

                </div>
            )}

            <small className="inventory-product-picker__count">
                {filtered.length}
                {" de "}
                {products.length}
                {" produtos encontrados"}
            </small>

            <div
                className="inventory-product-picker__results"
                role="group"
                aria-label="Resultados da pesquisa"
            >

                {filtered.map(item => {
                    const active =
                        item.storeProductId === selectedId

                    return (
                        <button
                            key={item.storeProductId}
                            type="button"
                            aria-pressed={active}
                            className={
                                `inventory-product-picker__item ${
                                    active
                                        ? "inventory-product-picker__item_active"
                                        : ""
                                }`
                            }
                            onClick={() =>
                                onChange(
                                    item.storeProductId
                                )
                            }
                        >
                            <div className="inventory-product-picker__image">

                                {item.image ? (
                                    <img
                                        src={item.image}
                                        alt=""
                                        loading="lazy"
                                    />
                                ) : (
                                    <FiPackage />
                                )}

                            </div>

                            <div className="inventory-product-picker__info">

                                <strong>{item.name}</strong>

                                <small>
                                    {item.category}
                                    {" · "}
                                    {formatNumber(item.availableStock)}
                                    {" disponíveis"}
                                </small>

                            </div>

                            {active && (
                                <FiCheckCircle
                                    className="inventory-product-picker__check"
                                />
                            )}

                        </button>
                    )
                })}

                {filtered.length === 0 && (
                    <p className="inventory-product-picker__empty">
                        Nenhum produto encontrado.
                    </p>
                )}

            </div>

        </div>
    )
}

function MovementPopup({
    data,
    initialProductId,
    initialType,
    onClose,
    onSuccess,
    onUncertain
}) {
    const [productId, setProductId] =
        useState(initialProductId || "")

    const [type, setType] =
        useState(initialType || "purchase")

    const [adjustmentDirection, setAdjustmentDirection] =
        useState("in")

    const [quantity, setQuantity] =
        useState("")

    const [reason, setReason] =
        useState("")

    const [busy, setBusy] =
        useState(false)

    const [error, setError] =
        useState("")

    const [uncertain, setUncertain] =
        useState(false)

    const submissionLock = useRef(false)

    const products =
        data.items.filter(
            canMoveInventoryItem
        )

    const selected =
        products.find(item =>
            item.storeProductId === productId
        )

    const direction =
        type === "purchase"
            ? "in"
            : type === "loss"
                ? "out"
                : adjustmentDirection

    const amount = Number(quantity)

    const quantityValid =
        /^\d+$/.test(quantity.trim()) &&
        Number.isSafeInteger(amount) &&
        amount > 0

    const stockAfter =
        selected && quantityValid
            ? selected.stock +
                (direction === "in" ? amount : -amount)
            : null

    const availableAfter =
        stockAfter !== null
            ? stockAfter - selected.reservedStock
            : null

    const insufficient =
        selected &&
        quantityValid &&
        direction === "out" &&
        amount > selected.availableStock

    const reasonRequired =
        type !== "purchase"

    const valid =
        Boolean(selected) &&
        quantityValid &&
        !insufficient &&
        Number.isSafeInteger(stockAfter) &&
        stockAfter >= 0 &&
        availableAfter >= 0 &&
        reason.length <= 500 &&
        (!reasonRequired || Boolean(reason.trim()))

    function closePopup() {
        if (submissionLock.current || busy) {
            return
        }

        if (uncertain) {
            onUncertain()
            return
        }

        onClose()
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            !valid ||
            busy ||
            uncertain ||
            submissionLock.current
        ) {
            return
        }

        submissionLock.current = true
        setBusy(true)
        setError("")

        try {
            const result =
                await inventoryApi.createMovement({
                    storeId: String(data.store._id),
                    storeProductId: selected.storeProductId,
                    type,
                    direction,
                    quantity: amount,
                    reason
                })

            onSuccess({
                product: selected.name,
                stockBefore: result.stockBefore,
                stockAfter: result.stockAfter
            })

        } catch (error) {
            setError(
                error.message ||
                "Não foi possível concluir a movimentação."
            )

            if (error.outcomeUnknown) {
                setUncertain(true)
            }

        } finally {
            submissionLock.current = false
            setBusy(false)
        }
    }

    return (
        <Popup
            title="Movimentação de estoque"
            onClosePopup={closePopup}
            disabled={busy}
        >
            <form
                className="inventory-movement"
                onSubmit={handleSubmit}
            >

                <p className="inventory-movement__store">
                    Unidade: <strong>{data.store.name}</strong>
                </p>

                <fieldset
                    className="inventory-movement__fields"
                    disabled={busy || uncertain}
                >

                    <MovementProductSearch
                        products={products}
                        selectedId={productId}
                        onChange={id => {
                            setProductId(id)
                            setError("")
                        }}
                    />

                    <label className="inventory-movement__field">

                        <span>Tipo de movimentação</span>

                        <select
                            value={type}
                            onChange={event => {
                                setType(event.target.value)
                                setError("")
                            }}
                        >
                            {MOVEMENT_TYPES.map(item => (
                                <option
                                    key={item.id}
                                    value={item.id}
                                >
                                    {item.name}
                                </option>
                            ))}
                        </select>

                    </label>

                    {type === "adjustment" && (
                        <label className="inventory-movement__field">

                            <span>Direção do ajuste</span>

                            <select
                                value={adjustmentDirection}
                                onChange={event => {
                                    setAdjustmentDirection(
                                        event.target.value
                                    )
                                    setError("")
                                }}
                            >
                                <option value="in">
                                    Entrada — aumentar estoque
                                </option>

                                <option value="out">
                                    Saída — diminuir estoque
                                </option>
                            </select>

                        </label>
                    )}

                    <label className="inventory-movement__field">

                        <span>Quantidade de unidades</span>

                        <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={quantity}
                            placeholder="Ex.: 20"
                            onChange={event => {
                                setQuantity(event.target.value)
                                setError("")
                            }}
                        />

                    </label>

                    <label className="inventory-movement__field">

                        <span>
                            Motivo da movimentação
                            {reasonRequired
                                ? " (obrigatório)"
                                : " (opcional)"}
                        </span>

                        <textarea
                            rows="3"
                            maxLength={500}
                            required={reasonRequired}
                            value={reason}
                            placeholder="Descreva o motivo..."
                            onChange={event => {
                                setReason(event.target.value)
                                setError("")
                            }}
                        />

                        <small>{reason.length}/500</small>

                    </label>

                </fieldset>

                {selected && (
                    <div className="inventory-movement__preview">

                        <div>
                            <span>Estoque físico atual</span>
                            <strong>
                                {formatNumber(selected.stock)}
                            </strong>
                        </div>

                        <div>
                            <span>Estoque físico previsto</span>
                            <strong>
                                {formatNumber(stockAfter)}
                            </strong>
                        </div>

                        <div>
                            <span>Reservado</span>
                            <strong>
                                {formatNumber(selected.reservedStock)}
                            </strong>
                        </div>

                        <div>
                            <span>Disponível após movimentação</span>

                            <strong className={
                                insufficient
                                    ? "inventory-movement__negative"
                                    : ""
                            }>
                                {insufficient
                                    ? "Estoque insuficiente"
                                    : formatNumber(availableAfter)}
                            </strong>
                        </div>

                    </div>
                )}

                {insufficient && (
                    <p
                        className="inventory-movement__error"
                        role="alert"
                    >
                        A quantidade informada ultrapassa
                        o estoque disponível. As reservas
                        existentes precisam ser preservadas.
                    </p>
                )}

                {error && (
                    <p
                        className="inventory-movement__error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                <p className="inventory-movement__note">
                    Os saldos previstos utilizam a última
                    consulta. O servidor verificará o saldo
                    atualizado antes de concluir a operação.
                </p>

                <div className="inventory-movement__actions">

                    <button
                        type="button"
                        disabled={busy}
                        className="inventory__button"
                        onClick={closePopup}
                    >
                        {uncertain
                            ? "Fechar e atualizar"
                            : "Cancelar"}
                    </button>

                    <button
                        type="submit"
                        className="inventory__button inventory__button_primary"
                        disabled={!valid || busy || uncertain}
                    >
                        {busy
                            ? "Registrando..."
                            : "Confirmar movimentação"}
                    </button>

                </div>

            </form>
        </Popup>
    )
}

// =====================================
// HISTÓRICO DE ESTOQUE
// =====================================

const HISTORY_TYPES = {
    purchase: "Entrada de mercadoria",
    sale: "Venda",
    adjustment: "Ajuste",
    loss: "Perda ou avaria",
    return: "Devolução"
}

function formatMovementQuantity(value) {
    return Number.isFinite(value)
        ? value.toLocaleString("pt-BR", {
            maximumFractionDigits: 6
        })
        : "—"
}

// =====================================
// TABELA DE MOVIMENTAÇÕES
// =====================================



function InventoryFactoryPurchaseReference({ item }) {

    if (item.origin !== "factory_purchase") {
        return null
    }

    const purchase = item.factoryPurchase

    if (!purchase?.referenceAvailable) {

        return (

            <small className="inventory__factory-reference">

                Compra da fábrica — referência indisponível

            </small>
        )
    }

    return (

        <div className="inventory__factory-reference">

            <strong>

                Pedido #{purchase.orderNumber}

            </strong>

            <small>

                Fornecedor:{" "}

                {purchase.supplierName ||
                    "Não identificado"}

            </small>

            {purchase.factoryCode && (

                <small>

                    Código da fábrica:{" "}

                    {purchase.factoryCode}

                </small>
            )}

            {purchase.receivingRecordId && (

                <small

                    title={purchase.receivingRecordId}

                >

                    Recebimento: #

                    {String(purchase.receivingRecordId)
                        .slice(-8)
                        .toUpperCase()}

                </small>
            )}

        </div>
    )
}

function InventoryHistoryTable({
    items,
    products
}) {
    return (
        <div className="inventory__table-wrapper">

            <table className="inventory__table inventory__history-table">

                <thead>
                    <tr>
                        <th>Data e horário</th>
                        <th>Produto</th>
                        <th>Tipo</th>
                        <th>Quantidade</th>
                        <th>Antes</th>
                        <th>Depois</th>
                        <th>Responsável</th>
                        <th>Motivo / Referência</th>
                    </tr>
                </thead>

                <tbody>

                    {items.map(item => {
                        const currentProduct =
                            products.find(product =>
                                product.storeProductId ===
                                    String(item.storeProduct)
                            )

                        const name =
                            item.product?.name ||
                            currentProduct?.name ||
                            "Produto não identificado"

                        const category =
                            item.product?.category ||
                            currentProduct?.category ||
                            ""

                        const incoming =
                            item.direction === "in"

                        return (
                            <tr key={item._id}>

                                <td>
                                    {formatUpdatedAt(
                                        item.createdAt
                                    )}
                                </td>

                                <td>
                                    <div className="inventory__history-product">
                                        <strong>{name}</strong>
                                        <small>{category}</small>
                                    </div>
                                </td>

                                <td>
                                    {item.origin === "factory_purchase"

                                        ? (

                                            <span className="inventory__factory-origin">

                                                Compra da fábrica

                                            </span>
                                        )

                                        : item.origin === "manual_purchase"

                                            ? "Entrada manual"

                                            : HISTORY_TYPES[item.type]
                                    }
                                </td>

                                <td>
                                    <strong className={
                                        incoming
                                            ? "inventory__history-in"
                                            : "inventory__history-out"
                                    }>
                                        {incoming ? "+" : "−"}

                                        {formatMovementQuantity(
                                            item.quantity
                                        )}
                                    </strong>
                                </td>

                                <td>
                                    {formatMovementQuantity(
                                        item.stockBefore
                                    )}
                                </td>

                                <td>
                                    {formatMovementQuantity(
                                        item.stockAfter
                                    )}
                                </td>

                                <td>
                                    {item.employee?.name ||
                                        (
                                            item.order
                                                ? "Não identificado (pedido)"
                                                : "Não identificado"
                                        )}
                                </td>

                                <td>
                                    <div className="inventory__history-reason">

                                        <span>
                                            {item.reason || "—"}
                                        </span>



                                        <InventoryFactoryPurchaseReference

                                            item={item}

                                        />

                                        {item.order?._id && (
                                            <small>
                                                Pedido: {String(
                                                    item.order._id
                                                )}
                                            </small>
                                        )}

                                    </div>
                                </td>

                            </tr>
                        )
                    })}

                </tbody>

            </table>

            {items.length === 0 && (
                <div className="inventory__empty">

                    <FiRepeat />

                    <strong>
                        Nenhuma movimentação encontrada
                    </strong>

                    <p>
                        Verifique os filtros utilizados.
                    </p>

                </div>
            )}

        </div>
    )
}

// =====================================
// CONSULTA PAGINADA
// =====================================

function InventoryHistory({ data }) {
    const [filters, setFilters] = useState({
        page: 1,
        type: "",
        product: "",
        revision: 0
    })

    const [productSearch, setProductSearch] =
        useState("")

    const [result, setResult] =
        useState(null)

    const {
        page,
        type,
        product,
        revision
    } = filters

    const storeId =
        String(data.store._id)

    const currentResult =
        result?.revision === revision
            ? result
            : null

    const loading =
        currentResult === null

    const history =
        currentResult?.data

    const error =
        currentResult?.error

    const availableProducts =
        data.items.filter(item =>
            item.storeProductId === product ||
            normalizeText(
                `${item.name} ${item.category}`
            ).includes(
                normalizeText(productSearch)
            )
        )

    useEffect(() => {
        let active = true

        const controller =
            new AbortController()

        inventoryApi.getMovements({
            storeId,
            page,
            limit: 25,
            type,
            storeProductId: product,
            signal: controller.signal
        })
            .then(response => {
                if (!active) return

                setResult({
                    revision,
                    data: response,
                    error: ""
                })
            })
            .catch(error => {
                if (
                    !active ||
                    error.name === "AbortError"
                ) {
                    return
                }

                setResult({
                    revision,
                    data: null,
                    error:
                        error.name === "TimeoutError"
                            ? "A consulta excedeu o tempo limite."
                            : error.message ||
                                "Erro ao consultar o histórico."
                })
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [
        storeId,
        page,
        type,
        product,
        revision
    ])

    function updateFilters(values) {
        setFilters(current => ({
            ...current,

            ...values,

            revision:
                current.revision + 1
        }))
    }

    function clearFilters() {
        setProductSearch("")

        updateFilters({
            page: 1,
            type: "",
            product: ""
        })
    }

    return (
        <section className="inventory__panel">

            <div className="inventory__section-heading">

                <div>
                    <h2>Histórico de movimentações</h2>

                    <p>
                        Acompanhe as entradas e saídas
                        registradas nesta unidade.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={loading}
                    className="inventory__button"
                    onClick={() =>
                        updateFilters({})
                    }
                >
                    <FiRefreshCw />
                    Atualizar histórico
                </button>

            </div>

            <div className="inventory__history-filters">

                <label className="inventory__field">

                    <span>Pesquisar produto</span>

                    <div className="inventory__search">

                        <FiSearch />

                        <input
                            type="search"
                            value={productSearch}
                            placeholder="Nome ou categoria..."
                            onChange={event =>
                                setProductSearch(
                                    event.target.value
                                )
                            }
                        />

                    </div>

                </label>

                <label className="inventory__field">

                    <span>Produto</span>

                    <select
                        value={product}
                        onChange={event =>
                            updateFilters({
                                page: 1,
                                product: event.target.value
                            })
                        }
                    >
                        <option value="">
                            Todos os produtos
                        </option>

                        {availableProducts.map(item => (
                            <option
                                key={item.storeProductId}
                                value={item.storeProductId}
                            >
                                {item.name}
                            </option>
                        ))}
                    </select>

                </label>

                <label className="inventory__field">

                    <span>Tipo de movimentação</span>

                    <select
                        value={type}
                        onChange={event =>
                            updateFilters({
                                page: 1,
                                type: event.target.value
                            })
                        }
                    >
                        <option value="">
                            Todas as movimentações
                        </option>

                        {Object.entries(HISTORY_TYPES)
                            .map(([id, name]) => (
                                <option
                                    key={id}
                                    value={id}
                                >
                                    {name}
                                </option>
                            ))}

                    </select>

                </label>

                <button
                    type="button"
                    className="inventory__button"
                    onClick={clearFilters}
                >
                    Limpar filtros
                </button>

            </div>

            {loading && (
                <div
                    className="inventory__empty"
                    role="status"
                >
                    <div className="inventory__spinner" />
                    Consultando movimentações...
                </div>
            )}

            {error && (
                <div
                    className="inventory__error"
                    role="alert"
                >
                    <FiAlertTriangle />

                    <strong>{error}</strong>

                    <button
                        type="button"
                        className="inventory__button"
                        onClick={() =>
                            updateFilters({})
                        }
                    >
                        Tentar novamente
                    </button>
                </div>
            )}

            {history && (
                <>
                    <InventoryHistoryTable
                        items={history.items}
                        products={data.items}
                    />

                    <div className="inventory__history-pagination">

                        <span>
                            Página {page}
                            {" · "}
                            {history.items.length}
                            {" movimentações"}
                        </span>

                        <div>

                            <button
                                type="button"
                                className="inventory__button"
                                disabled={page <= 1}
                                onClick={() =>
                                    updateFilters({
                                        page: page - 1
                                    })
                                }
                            >
                                Anterior
                            </button>

                            <button
                                type="button"
                                className="inventory__button"
                                disabled={
                                    !history.hasMore ||
                                    page >= 10000
                                }
                                onClick={() =>
                                    updateFilters({
                                        page: page + 1
                                    })
                                }
                            >
                                Próxima
                            </button>

                        </div>

                    </div>

                </>
            )}

            <p className="inventory__note">
                Movimentações apresentadas da mais
                recente para a mais antiga, no horário
                de Brasília. Utilize os filtros para
                localizar registros específicos.
            </p>

        </section>
    )
}

// =====================================
// INVENTÁRIO FÍSICO
// =====================================

function parseInventoryCount(value) {
    const text = String(value ?? "").trim()

    if (!/^\d+$/.test(text)) {
        return null
    }

    const quantity = Number(text)

    return Number.isSafeInteger(quantity) &&
        quantity >= 0
        ? quantity
        : null
}

// =====================================
// PRODUTOS ELEGÍVEIS
// =====================================

function canCountInventoryItem(item) {
    return (
        canMoveInventoryItem(item) &&

        typeof item.updatedAt === "string" &&

        Number.isFinite(
            Date.parse(item.updatedAt)
        )
    )
}

// =====================================
// CRIAR RASCUNHO DO INVENTÁRIO
// =====================================

function createInventoryCountDraft(data) {
    const items = data.items
        .filter(canCountInventoryItem)
        .map(item => ({
            storeProductId:
                item.storeProductId,

            name:
                item.name,

            category:
                item.category,

            image:
                item.image,

            expectedStock:
                item.stock,

            expectedReservedStock:
                item.reservedStock,

            expectedUpdatedAt:
                new Date(
                    item.updatedAt
                ).toISOString()
        }))

    const collator =
        new Intl.Collator("pt-BR", {
            sensitivity: "base",
            numeric: true
        })

    items.sort((first, second) =>
        collator.compare(
            first.category,
            second.category
        ) ||
        collator.compare(
            first.name,
            second.name
        )
    )

    return {
        storeId:
            String(data.store._id),

        startedAt:
            new Date().toISOString(),

        referenceAt:
            data.calculatedAt,

        excludedProducts:
            data.items.length - items.length,

        items,

        counts: {}
    }
}

// =====================================
// CALCULAR DIVERGÊNCIAS
// =====================================

function getInventoryCountRows(draft, data) {
    const currentItems = new Map(
        data.items.map(item => [
            item.storeProductId,
            item
        ])
    )

    return draft.items.map(item => {

        const raw =
            draft.counts[item.storeProductId] ?? ""

        const countedStock =
            parseInventoryCount(raw)

        const current =
            currentItems.get(
                item.storeProductId
            )

        // Não substituir a referência
        // original depois de atualizar
        // o estoque.

        const stale =
            !current ||

            !canCountInventoryItem(current) ||

            current.stock !==
                item.expectedStock ||

            current.reservedStock !==
                item.expectedReservedStock ||

            current.updatedAt !==
                item.expectedUpdatedAt

        const invalid =
            String(raw).trim() !== "" &&
            countedStock === null

        const belowReserved =
            countedStock !== null &&
            countedStock <
                item.expectedReservedStock

        const difference =
            countedStock === null

                ? null

                : countedStock -
                    item.expectedStock

        return {
            ...item,

            raw,

            countedStock,

            difference,

            stale,

            invalid,

            belowReserved,

            blocked:
                stale ||
                invalid ||
                belowReserved
        }
    })
}

// =====================================
// RESUMO DA CONFERÊNCIA
// =====================================

function getInventoryCountSummary(rows) {
    const counted = rows.filter(item =>
        item.countedStock !== null
    )

    return {
        total:
            rows.length,

        counted:
            counted.length,

        pending:
            rows.filter(item =>
                String(item.raw).trim() === ""
            ).length,

        differences:
            counted.filter(item =>
                item.difference !== 0
            ).length,

        blocked:
            rows.filter(item =>
                item.blocked
            ).length,

        added:
            counted.reduce(
                (sum, item) =>
                    sum + Math.max(
                        item.difference,
                        0
                    ),

                0
            ),

        removed:
            counted.reduce(
                (sum, item) =>
                    sum + Math.max(
                        -item.difference,
                        0
                    ),

                0
            ),

        progress:
            rows.length > 0

                ? Math.round(
                    counted.length /
                    rows.length * 100
                )

                : 0
    }
}

// =====================================
// SITUAÇÃO DA CONTAGEM
// =====================================

function getInventoryCountStatus(item) {
    if (item.stale) {
        return {
            label: "Saldo alterado",
            tone: "review"
        }
    }

    if (item.invalid) {
        return {
            label: "Quantidade inválida",
            tone: "review"
        }
    }

    if (item.belowReserved) {
        return {
            label: "Abaixo da reserva",
            tone: "review"
        }
    }

    if (item.countedStock === null) {
        return {
            label: "Pendente",
            tone: "pending"
        }
    }

    if (item.difference === 0) {
        return {
            label: "Conferido",
            tone: "normal"
        }
    }

    return {
        label: "Divergência",
        tone: "low_stock"
    }
}

// =====================================
// INDICADORES COMPACTOS
// =====================================

function InventoryCountMetrics({ summary }) {
    const metrics = [
        {
            name: "Total de produtos",
            value: summary.total
        },
        {
            name: "Contados",
            value: summary.counted,
            tone: "positive"
        },
        {
            name: "Pendentes",
            value: summary.pending
        },
        {
            name: "Divergências",
            value: summary.differences,
            tone: "warning"
        },
        {
            name: "Revisão necessária",
            value: summary.blocked,
            tone: "negative"
        }
    ]

    return (
        <div className="inventory__count-metrics">

            {metrics.map(item => (
                <div
                    key={item.name}
                    className="inventory__count-metric"
                >
                    <span>{item.name}</span>

                    <strong className={
                        `inventory__metric-value_${item.tone || "default"}`
                    }>
                        {formatNumber(item.value)}
                    </strong>

                </div>
            ))}

        </div>
    )
}

// =====================================
// TABELA DE CONTAGEM
// =====================================

function InventoryCountTable({
    items,
    onCountChange
}) {
    return (
        <div className="inventory__table-wrapper inventory__count-table-wrapper">

            <table className="inventory__table inventory__count-table">

                <thead>
                    <tr>
                        <th>Produto</th>
                        <th>Físico no sistema</th>
                        <th>Reservado</th>
                        <th>Contagem física</th>
                        <th>Diferença</th>
                        <th>Situação</th>
                    </tr>
                </thead>

                <tbody>

                    {items.map(item => {
                        const status =
                            getInventoryCountStatus(item)

                        const difference =
                            item.difference

                        return (
                            <tr key={item.storeProductId}>

                                <td>

                                    <div className="inventory__product">

                                        <div className="inventory__product-image">

                                            {item.image ? (
                                                <img
                                                    src={item.image}
                                                    alt=""
                                                    loading="lazy"
                                                />
                                            ) : (
                                                <FiPackage />
                                            )}

                                        </div>

                                        <div className="inventory__product-name">
                                            <strong>{item.name}</strong>
                                            <small>{item.category}</small>
                                        </div>

                                    </div>

                                </td>

                                <td>
                                    {formatNumber(
                                        item.expectedStock
                                    )}
                                </td>

                                <td className="inventory__reserved">
                                    {formatNumber(
                                        item.expectedReservedStock
                                    )}
                                </td>

                                <td>

                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        maxLength={16}
                                        className={
                                            `inventory__count-input ${
                                                item.invalid ||
                                                item.belowReserved
                                                    ? "inventory__count-input_invalid"
                                                    : ""
                                            }`
                                        }
                                        aria-label={
                                            `Contagem física de ${item.name}`
                                        }
                                        aria-invalid={
                                            item.invalid ||
                                            item.belowReserved
                                        }
                                        value={item.raw}
                                        placeholder="Qtd."
                                        onChange={event =>
                                            onCountChange(
                                                item.storeProductId,
                                                event.target.value
                                            )
                                        }
                                    />

                                </td>

                                <td>
                                    <strong className={
                                        difference > 0
                                            ? "inventory__history-in"
                                            : difference < 0
                                                ? "inventory__history-out"
                                                : ""
                                    }>
                                        {difference !== null && difference > 0
                                            ? "+"
                                            : ""}

                                        {formatNumber(difference)}
                                    </strong>
                                </td>

                                <td>
                                    <span className={
                                        `inventory__status inventory__status_${status.tone}`
                                    }>
                                        {status.label}
                                    </span>
                                </td>

                            </tr>
                        )
                    })}

                </tbody>

            </table>

            {items.length === 0 && (
                <div className="inventory__empty">
                    <FiClipboard />

                    <strong>
                        Nenhum produto encontrado
                    </strong>

                    <p>
                        Altere os filtros da conferência.
                    </p>
                </div>
            )}

        </div>
    )
}

// =====================================
// PÁGINA DE CONFERÊNCIA
// =====================================

function InventoryCount({
    data,
    draft,
    onStart,
    onCountChange,
    onDiscard,
    onReview,
    onRecheck
}) {
    const [search, setSearch] =
        useState("")

    const [category, setCategory] =
        useState("")

    const [status, setStatus] =
        useState("all")

    const [discardOpen, setDiscardOpen] =
        useState(false)

    if (!draft) {
        const eligible =
            data.items.filter(
                canCountInventoryItem
            ).length

        return (
            <section className="inventory__panel inventory__count-panel">

                <div className="inventory__section-heading">
                    <div>
                        <h2>Inventário físico</h2>

                        <p>
                            Compare os produtos encontrados
                            nos freezers com o estoque
                            registrado no sistema.
                        </p>
                    </div>

                    <FiClipboard />
                </div>

                <div className="inventory__count-start">

                    <FiClipboard />

                    <strong>
                        Nenhuma conferência em andamento
                    </strong>

                    <p>
                        {formatNumber(eligible)}
                        {" produtos disponíveis para contagem."}
                    </p>

                    <button
                        type="button"
                        className="inventory__button inventory__button_primary"
                        disabled={eligible === 0}
                        onClick={onStart}
                    >
                        Iniciar conferência
                    </button>

                </div>

                <p className="inventory__note">
                    Atualize o estoque antes de iniciar.
                    Realize a contagem preferencialmente
                    fora dos horários de maior movimento.
                    Nenhum saldo será alterado nesta etapa.
                </p>

            </section>
        )
    }

    const rows =
        getInventoryCountRows(
            draft,
            data
        )

    const summary =
        getInventoryCountSummary(rows)

    const reviewable =
        getReviewableCountRows(
            draft,
            data
        )

    const staleCount =
        rows.filter(item =>
            item.stale
        ).length

    const categories =
        [...new Set(
            draft.items.map(item =>
                item.category
            )
        )].sort((first, second) =>
            first.localeCompare(
                second,
                "pt-BR"
            )
        )

    const query =
        normalizeText(search)

    const filtered = rows.filter(item => {

        const matchesSearch =
            !query ||
            normalizeText(
                `${item.name} ${item.category}`
            ).includes(query)

        const matchesCategory =
            !category ||
            item.category === category

        let matchesStatus = true

        if (status === "pending") {
            matchesStatus =
                String(item.raw).trim() === ""
        }

        if (status === "counted") {
            matchesStatus =
                item.countedStock !== null
        }

        if (status === "difference") {
            matchesStatus =
                item.difference !== null &&
                item.difference !== 0
        }

        if (status === "review") {
            matchesStatus = item.blocked
        }

        return (
            matchesSearch &&
            matchesCategory &&
            matchesStatus
        )
    })

    function clearFilters() {
        setSearch("")
        setCategory("")
        setStatus("all")
    }

    function discard() {
        setDiscardOpen(false)
        clearFilters()
        onDiscard()
    }

    return (
        <section className="inventory__panel inventory__count-panel">

            <div className="inventory__section-heading">
                <div>
                    <h2>Inventário físico</h2>

                    <p>
                        Conferência iniciada em
                        {" "}
                        {formatUpdatedAt(draft.startedAt)}
                    </p>
                </div>

                <FiClipboard />
            </div>

            {draft.confirmedProducts > 0 && (
                <div className="inventory__notice">
                    <FiCheckCircle />

                    <span>
                        {draft.confirmedProducts}
                        {" produtos já confirmados. "}
                        Os indicadores abaixo representam
                        os produtos restantes no rascunho.
                    </span>
                </div>
            )}

            {draft.uncertain && (
                <div className="inventory__warning">
                    <FiAlertTriangle />

                    <div>
                        <strong>
                            Confirmação bloqueada
                        </strong>

                        <p>
                            O resultado do lote anterior
                            não foi confirmado.
                            Verifique o histórico e os saldos.
                            Depois, descarte este rascunho
                            e realize uma nova contagem.
                        </p>
                    </div>
                </div>
            )}

            <InventoryCountMetrics
                summary={summary}
            />

            <div className="inventory__count-progress">

                <div>
                    <span>Progresso da conferência</span>

                    <strong>
                        {summary.progress}%
                    </strong>
                </div>

                <div
                    className="inventory__count-progress-track"
                    role="progressbar"
                    aria-label="Progresso do inventário"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={summary.progress}
                >
                    <div
                        style={{
                            width: `${summary.progress}%`
                        }}
                    />
                </div>

            </div>

            {draft.excludedProducts > 0 && (
                <div className="inventory__warning">
                    <FiAlertTriangle />

                    <div>
                        <strong>
                            Produtos excluídos da contagem
                        </strong>

                        <p>
                            {draft.excludedProducts}
                            {" produtos possuem cadastro ou saldo "}
                            sem os dados necessários para
                            uma conferência segura.
                        </p>
                    </div>
                </div>
            )}

            {summary.blocked > 0 && (
                <div className="inventory__warning">
                    <FiAlertTriangle />

                    <div>
                        <strong>
                            {summary.blocked}
                            {" produtos necessitam de revisão"}
                        </strong>

                        <p>
                            Verifique quantidades inválidas,
                            reservas e alterações no estoque.
                            Saldos alterados exigem nova
                            conferência com referência atualizada.
                        </p>
                    </div>
                </div>
            )}

            {staleCount > 0 && !draft.uncertain && (
                <div className="inventory__count-recheck">

                    <div>
                        <strong>
                            {staleCount} produtos alterados
                        </strong>

                        <p>
                            Atualize a referência dos saldos
                            alterados. As contagens anteriores
                            desses produtos serão apagadas.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="inventory__button"
                        onClick={onRecheck}
                    >
                        <FiRefreshCw />
                        Reconferir alterados
                    </button>

                </div>
            )}

            <div className="inventory__count-filters">

                <label className="inventory__field">

                    <span>Pesquisar produto</span>

                    <div className="inventory__search">
                        <FiSearch />

                        <input
                            type="search"
                            value={search}
                            placeholder="Nome ou categoria..."
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                        />
                    </div>

                </label>

                <label className="inventory__field">
                    <span>Categoria</span>

                    <select
                        value={category}
                        onChange={event =>
                            setCategory(event.target.value)
                        }
                    >
                        <option value="">
                            Todas as categorias
                        </option>

                        {categories.map(name => (
                            <option
                                key={name}
                                value={name}
                            >
                                {name}
                            </option>
                        ))}

                    </select>
                </label>

                <label className="inventory__field">
                    <span>Situação</span>

                    <select
                        value={status}
                        onChange={event =>
                            setStatus(event.target.value)
                        }
                    >
                        <option value="all">Todos</option>

                        <option value="pending">
                            Pendentes
                        </option>

                        <option value="counted">
                            Contados
                        </option>

                        <option value="difference">
                            Com divergência
                        </option>

                        <option value="review">
                            Revisão necessária
                        </option>

                    </select>
                </label>

                <button
                    type="button"
                    className="inventory__button"
                    onClick={clearFilters}
                >
                    Limpar filtros
                </button>

            </div>

            <div className="inventory__results">

                <span>
                    Exibindo {filtered.length}
                    {" de "}
                    {rows.length}
                    {" produtos"}
                </span>

                <span>
                    Referência:
                    {" "}
                    {formatUpdatedAt(
                        draft.referenceAt
                    )}
                </span>

            </div>

            <InventoryCountTable
                items={filtered}
                onCountChange={onCountChange}
            />

            <div className="inventory__count-balances">

                <div>
                    <span>
                        Entradas previstas
                    </span>

                    <strong className="inventory__history-in">
                        +{formatNumber(summary.added)}
                    </strong>
                </div>

                <div>
                    <span>
                        Saídas previstas
                    </span>

                    <strong className="inventory__history-out">
                        −{formatNumber(summary.removed)}
                    </strong>
                </div>

            </div>

            <p className="inventory__note">
                As diferenças são apenas previsões,
                incluindo contagens que ainda precisam
                de revisão. Campos vazios representam
                produtos não contados. Digite zero
                quando não encontrar nenhuma unidade.
            </p>

            <div className="inventory__count-actions">

                <div className="inventory__count-action-info">

                    <strong>
                        {reviewable.length}
                        {" produtos prontos para confirmação"}
                    </strong>

                    <p className="inventory__note">
                        Até 100 produtos por lote.
                        As contagens não confirmadas
                        permanecem no rascunho.
                        Não feche nem recarregue
                        a página durante a conferência.
                    </p>

                </div>

                <div className="inventory__count-buttons">

                    <button
                        type="button"
                        className="inventory__button inventory__count-discard"
                        onClick={() =>
                            setDiscardOpen(true)
                        }
                    >
                        Descartar rascunho
                    </button>

                    <button
                        type="button"
                        className="inventory__button inventory__button_primary"
                        disabled={
                            reviewable.length === 0 ||
                            draft.uncertain
                        }
                        onClick={onReview}
                    >
                        Revisar ajustes
                        {" ("}
                        {Math.min(
                            reviewable.length,
                            100
                        )}
                        {")"}
                    </button>

                </div>

            </div>

            {discardOpen && (
                <Popup
                    title="Descartar conferência?"
                    size="small"
                    onClosePopup={() =>
                        setDiscardOpen(false)
                    }
                >

                    <div className="inventory-movement">

                        <p className="inventory-movement__note">
                            As contagens ainda não confirmadas
                            serão descartadas.
                            Ajustes de lotes anteriores
                            não serão desfeitos.
                            {draft.uncertain &&
                                " Verifique o histórico antes de iniciar outro inventário."}
                        </p>

                        <div className="inventory-movement__actions">

                            <button
                                type="button"
                                className="inventory__button"
                                onClick={() =>
                                    setDiscardOpen(false)
                                }
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                className="inventory__button inventory__button_primary"
                                onClick={discard}
                            >
                                Descartar
                            </button>

                        </div>

                    </div>

                </Popup>
            )}

        </section>
    )
}

// =====================================
// REVISÃO DO INVENTÁRIO FÍSICO
// =====================================

const INVENTORY_COUNT_BATCH_LIMIT = 100

function getReviewableCountRows(
    draft,
    data
) {
    if (!draft || draft.uncertain) {
        return []
    }

    return getInventoryCountRows(
        draft,
        data
    ).filter(item =>
        item.countedStock !== null &&
        !item.blocked
    )
}

function InventoryCountReview({
    store,
    items,
    remaining,
    onClose,
    onSuccess,
    onConflict,
    onUnknown
}) {
    const [reason, setReason] =
        useState("")

    const [confirmed, setConfirmed] =
        useState(false)

    const [showUnchanged, setShowUnchanged] =
        useState(false)

    const [busy, setBusy] =
        useState(false)

    const [error, setError] =
        useState("")

    const [conflict, setConflict] =
        useState(false)

    const [uncertain, setUncertain] =
        useState(false)

    const submissionLock =
        useRef(false)

    const differences =
        items.filter(item =>
            item.difference !== 0
        )

    const visibleItems =
        showUnchanged
            ? items
            : differences

    const summary =
        getInventoryCountSummary(items)

    const validTotals =
        Number.isSafeInteger(summary.added) &&
        Number.isSafeInteger(summary.removed)

    function closeReview() {
        if (
            busy ||
            submissionLock.current
        ) {
            return
        }

        if (conflict) {
            onConflict()
            return
        }

        onClose(uncertain)
    }

    async function handleConfirm(event) {
        event.preventDefault()

        if (
            !confirmed ||
            !validTotals ||
            busy ||
            uncertain ||
            conflict ||
            submissionLock.current
        ) {
            return
        }

        submissionLock.current = true

        setBusy(true)
        setError("")

        try {
            const result =
                await inventoryApi.applyInventoryCount({
                    storeId: String(store._id),

                    reason,

                    items: items.map(item => ({
                        storeProductId:
                            item.storeProductId,

                        expectedStock:
                            item.expectedStock,

                        expectedReservedStock:
                            item.expectedReservedStock,

                        expectedUpdatedAt:
                            item.expectedUpdatedAt,

                        countedStock:
                            item.countedStock
                    }))
                })

            onSuccess(result)

        } catch (error) {
            setError(error.message)
            setConfirmed(false)

            if (error.outcomeUnknown) {
                setUncertain(true)
                onUnknown()
            }

            if (error.conflict) {
                setConflict(true)
            }

        } finally {
            submissionLock.current = false
            setBusy(false)
        }
    }

    return (
        <Popup
            title="Revisar inventário físico"
            onClosePopup={closeReview}
            disabled={busy}
        >
            <form
                className="inventory-movement inventory-count-review"
                onSubmit={handleConfirm}
            >

                <p className="inventory-movement__store">
                    Unidade: <strong>{store.name}</strong>
                </p>

                <div className="inventory-count-review__metrics">

                    <div>
                        <span>Produtos neste lote</span>
                        <strong>{items.length}</strong>
                    </div>

                    <div>
                        <span>Com divergência</span>
                        <strong>{differences.length}</strong>
                    </div>

                    <div>
                        <span>Entradas previstas</span>

                        <strong className="inventory__history-in">
                            +{formatNumber(summary.added)}
                        </strong>
                    </div>

                    <div>
                        <span>Saídas previstas</span>

                        <strong className="inventory__history-out">
                            −{formatNumber(summary.removed)}
                        </strong>
                    </div>

                </div>

                {remaining > 0 && (
                    <div className="inventory-count-review__warning">
                        Ainda existem {remaining} produtos
                        elegíveis fora deste lote.
                        Suas contagens serão preservadas
                        para a próxima confirmação.
                    </div>
                )}

                <label className="inventory-count-review__checkbox">

                    <input
                        type="checkbox"
                        checked={showUnchanged}
                        onChange={event =>
                            setShowUnchanged(
                                event.target.checked
                            )
                        }
                    />

                    Mostrar produtos sem divergência

                </label>

                <div className="inventory-count-review__table">

                    <table>

                        <thead>
                            <tr>
                                <th>Produto</th>
                                <th>Antes</th>
                                <th>Depois</th>
                                <th>Ajuste</th>
                            </tr>
                        </thead>

                        <tbody>

                            {visibleItems.map(item => (
                                <tr key={item.storeProductId}>

                                    <td>
                                        <strong>{item.name}</strong>

                                        <small>{item.category}</small>
                                    </td>

                                    <td>
                                        {formatNumber(item.expectedStock)}
                                    </td>

                                    <td>
                                        {formatNumber(item.countedStock)}
                                    </td>

                                    <td className={
                                        item.difference > 0
                                            ? "inventory__history-in"
                                            : item.difference < 0
                                                ? "inventory__history-out"
                                                : ""
                                    }>
                                        {item.difference > 0 ? "+" : ""}

                                        {formatNumber(item.difference)}
                                    </td>

                                </tr>
                            ))}

                        </tbody>

                    </table>

                    {visibleItems.length === 0 && (
                        <p className="inventory-count-review__empty">
                            Nenhuma divergência neste lote.
                        </p>
                    )}

                </div>

                <p className="inventory-movement__note">
                    {items.length - differences.length}
                    {" produtos sem divergência. "}
                    Esses produtos serão considerados
                    conferidos, mas não gerarão ajustes.
                </p>

                <label className="inventory-movement__field">

                    <span>
                        Observações da conferência (opcional)
                    </span>

                    <textarea
                        rows={2}
                        maxLength={300}
                        disabled={
                            busy ||
                            uncertain ||
                            conflict
                        }
                        value={reason}
                        placeholder="Ex.: Conferência semanal dos freezers"
                        onChange={event =>
                            setReason(event.target.value)
                        }
                    />

                    <small>{reason.length}/300</small>

                </label>

                {error && (
                    <p
                        className="inventory-movement__error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                {!validTotals && (
                    <p className="inventory-movement__error">
                        As quantidades excedem
                        o limite seguro de cálculo.
                    </p>
                )}

                <label className="inventory-count-review__checkbox inventory-count-review__authorization">

                    <input
                        type="checkbox"
                        checked={confirmed}
                        disabled={
                            busy ||
                            uncertain ||
                            conflict
                        }
                        onChange={event =>
                            setConfirmed(
                                event.target.checked
                            )
                        }
                    />

                    <span>
                        Conferi as quantidades e autorizo
                        os ajustes deste lote.
                    </span>

                </label>

                <div className="inventory-movement__actions">

                    <button
                        type="button"
                        disabled={busy}
                        className="inventory__button"
                        onClick={closeReview}
                    >
                        {conflict || uncertain
                            ? "Fechar e atualizar"
                            : "Voltar"}
                    </button>

                    <button
                        type="submit"
                        className="inventory__button inventory__button_primary"
                        disabled={
                            !confirmed ||
                            !validTotals ||
                            busy ||
                            uncertain ||
                            conflict
                        }
                    >
                        {busy
                            ? "Confirmando..."
                            : "Confirmar inventário"}
                    </button>

                </div>

            </form>
        </Popup>
    )
}

function InventoryWorkspace({
    store,
    role
}) {
    const [revision, setRevision] = useState(0)
    const [result, setResult] = useState(null)

    const [activeTab, setActiveTab] =
        useState("stock")

    const [countDraft, setCountDraft] =
        useState(null)

    const [countReview, setCountReview] =
        useState(null)

    const [movement, setMovement] =
        useState(null)

    const [notice, setNotice] =
        useState(null)

    const storeId = String(store._id)

    const currentResult =
        result?.revision === revision
            ? result
            : null

    const loading = currentResult === null
    const data = currentResult?.data
    const error = currentResult?.error

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        inventoryApi.getInventory({
            storeId,
            role,
            signal: controller.signal
        })
            .then(data => {
                if (!active) return

                setResult({
                    revision,
                    data,
                    error: ""
                })
            })
            .catch(error => {
                if (
                    !active ||
                    error.name === "AbortError"
                ) {
                    return
                }

                setResult({
                    revision,
                    data: null,
                    error:
                        error.name === "TimeoutError"
                            ? "A consulta excedeu o tempo limite."
                            : error.message ||
                                "Erro ao consultar o estoque."
                })
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [storeId, role, revision])

    function refresh() {
        setRevision(value => value + 1)
    }

    function startCount() {
        if (
            loading ||
            countDraft ||
            role !== "owner" ||
            !data?.permissions.manualMovements
        ) {
            return
        }

        const draft =
            createInventoryCountDraft(data)

        if (draft.items.length === 0) {
            return
        }

        setCountDraft(draft)
    }

    function changeCount(
        storeProductId,
        value
    ) {
        setCountDraft(current => {
            if (
                !current ||
                !current.items.some(item =>
                    item.storeProductId ===
                        storeProductId
                )
            ) {
                return current
            }

            return {
                ...current,

                counts: {
                    ...current.counts,

                    [storeProductId]:
                        value
                }
            }
        })
    }

    function discardCount() {
        setCountDraft(null)
    }

    function openCountReview() {
        if (
            loading ||
            role !== "owner" ||
            !data?.permissions.manualMovements ||
            !countDraft ||
            countDraft.uncertain
        ) {
            return
        }

        const eligible =
            getReviewableCountRows(
                countDraft,
                data
            )

        if (eligible.length === 0) {
            return
        }

        setCountReview({
            items: eligible.slice(
                0,
                INVENTORY_COUNT_BATCH_LIMIT
            ),

            remaining: Math.max(
                0,
                eligible.length -
                    INVENTORY_COUNT_BATCH_LIMIT
            )
        })
    }

    function closeCountReview(uncertain = false) {
        setCountReview(null)

        if (uncertain) {
            refresh()
        }
    }

    function handleCountConflict() {
        setCountReview(null)

        setNotice({
            type: "warning",

            message:
                "O lote foi rejeitado por conflito de estoque. " +
                "Nenhum ajuste desse lote foi confirmado. " +
                "Confira novamente os produtos alterados."
        })

        refresh()
    }

    function handleUnknownCount() {
        setCountDraft(current =>
            current
                ? {
                    ...current,
                    uncertain: true
                }
                : null
        )

        setNotice({
            type: "warning",

            message:
                "O resultado do inventário é incerto. " +
                "Confira os saldos e o histórico antes " +
                "de descartar o rascunho e iniciar outro."
        })
    }

    function handleCountSuccess(result) {
        const completedIds = new Set(
            result.items.map(item =>
                item.storeProductId
            )
        )

        setCountDraft(current => {
            if (!current) {
                return null
            }

            const remainingItems =
                current.items.filter(item =>
                    !completedIds.has(
                        item.storeProductId
                    )
                )

            if (remainingItems.length === 0) {
                return null
            }

            const remainingCounts =
                Object.fromEntries(
                    Object.entries(current.counts)
                        .filter(([id]) =>
                            !completedIds.has(id)
                        )
                )

            return {
                ...current,

                items: remainingItems,

                counts: remainingCounts,

                confirmedProducts:
                    (current.confirmedProducts || 0) +
                    result.summary.countedProducts
            }
        })

        setCountReview(null)

        setNotice({
            type: "success",

            message:
                `Inventário confirmado: ${result.summary.countedProducts} produtos, ` +
                `${result.summary.adjustedProducts} ajustes. ` +
                `Entradas: +${result.summary.totalAdded}. ` +
                `Saídas: -${result.summary.totalRemoved}. ` +
                `Lote: ${result.batchId}`
        })

        refresh()
    }

    // =====================================
    // RECONFERIR PRODUTOS ALTERADOS
    // =====================================

    function recheckChangedCountItems() {
        if (
            loading ||
            !data ||
            !countDraft ||
            countDraft.uncertain ||
            countReview
        ) {
            return
        }

        const latest = new Map(
            data.items.map(item => [
                item.storeProductId,
                item
            ])
        )

        setCountDraft(current => {
            if (!current || current.uncertain) {
                return current
            }

            const staleIds = new Set(
                getInventoryCountRows(current, data)
                    .filter(item => item.stale)
                    .map(item => item.storeProductId)
            )

            const counts = {
                ...current.counts
            }

            const items = current.items.map(item => {
                if (!staleIds.has(item.storeProductId)) {
                    return item
                }

                const updated =
                    latest.get(item.storeProductId)

                if (
                    !updated ||
                    !canCountInventoryItem(updated)
                ) {
                    return item
                }

                // A contagem antiga não pode ser
                // reutilizada com a nova referência.

                delete counts[item.storeProductId]

                return {
                    ...item,

                    name: updated.name,

                    category: updated.category,

                    image: updated.image,

                    expectedStock:
                        updated.stock,

                    expectedReservedStock:
                        updated.reservedStock,

                    expectedUpdatedAt:
                        new Date(
                            updated.updatedAt
                        ).toISOString()
                }
            })

            return {
                ...current,
                items,
                counts
            }
        })
    }

    function openMovement(
        productId = "",
        type = "adjustment"
    ) {
        if (
            loading ||
            !data?.permissions.manualMovements
        ) {
            return
        }

        setNotice(null)

        setMovement({
            productId,
            type
        })
    }

    function handleMovementSuccess(result) {
        setMovement(null)

        setNotice({
            type: "success",
            message:
                `${result.product}: movimentação registrada. ` +
                `Estoque físico: ${result.stockBefore} para ${result.stockAfter} unidades.`
        })

        refresh()
    }

    function handleUncertainMovement() {
        setMovement(null)

        setNotice({
            type: "warning",
            message:
                "O resultado da última movimentação não foi confirmado. " +
                "Confira os saldos e os registros antes de repetir a operação."
        })

        refresh()
    }

    return (
        <main className="inventory">

            <header className="inventory__header">

                <div>
                    <span className="inventory__eyebrow">
                        GESTÃO DE MERCADORIAS
                    </span>

                    <h1>Estoque</h1>

                    <p>
                        {store.name}
                        {" · Controle de estoque atual"}
                    </p>
                </div>

                <button
                    type="button"
                    className="inventory__button inventory__button_primary"
                    disabled={loading || Boolean(movement || countReview)}
                    onClick={refresh}
                >
                    <FiRefreshCw />

                    {loading
                        ? "Consultando..."
                        : "Atualizar estoque"}
                </button>

            </header>

            <InventoryNavigation
                activeTab={activeTab}
                onChange={setActiveTab}
                disabled={Boolean(movement || countReview)}
                canCount={role === "owner"}
            />

            {notice && (
                <div
                    className={
                        `inventory__notice inventory__notice_${notice.type}`
                    }
                    role="status"
                >
                    {notice.type === "success"
                        ? <FiCheckCircle />
                        : <FiAlertTriangle />}

                    <span>{notice.message}</span>

                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label="Fechar aviso"
                    >
                        Fechar
                    </button>
                </div>
            )}

            {loading && (
                <section
                    className="inventory__panel inventory__empty"
                    role="status"
                >
                    <div className="inventory__spinner" />
                    Consultando estoque...
                </section>
            )}

            {error && (
                <section
                    className="inventory__panel inventory__error"
                    role="alert"
                >
                    <FiAlertTriangle />

                    <strong>{error}</strong>

                    <button
                        type="button"
                        className="inventory__button"
                        onClick={refresh}
                    >
                        Tentar novamente
                    </button>
                </section>
            )}

            {data && (
                <>
                    <p className="inventory__note">
                        Consultado em: {formatUpdatedAt(data.calculatedAt)}
                        {" · Horário de Brasília"}
                    </p>

                    {activeTab === "overview" && (
                        <>
                            <InventoryMetrics data={data} />

                    {data.summary.statuses.review > 0 && (
                        <div className="inventory__warning">
                            <FiAlertTriangle />

                            <div>
                                <strong>
                                    Estoque necessita de revisão
                                </strong>

                                <p>
                                    {data.summary.statuses.review}
                                    {" produtos apresentam inconsistências. "}
                                    Totais indisponíveis não são
                                    tratados como zero.
                                </p>
                            </div>
                        </div>
                    )}

                    {data.permissions.viewCosts &&
                        !data.summary.costValueComplete && (
                        <div className="inventory__warning">
                            <FiAlertTriangle />

                            <div>
                                <strong>
                                    Valor de custo incompleto
                                </strong>

                                <p>
                                    Existem saldos inconsistentes ou
                                    custos indisponíveis.
                                    O valor conhecido é parcial.
                                </p>
                            </div>
                        </div>
                    )}

                        </>
                    )}

                    {activeTab === "stock" && (
                        <InventoryProducts
                            data={data}
                            onMovement={openMovement}
                        />
                    )}

                    {activeTab === "movements" && (
                        <>
                            <InventoryMovements
                                data={data}
                                onMovement={openMovement}
                            />

                            <InventoryHistory
                                data={data}
                            />
                        </>
                    )}

                    {activeTab === "count" &&
                        role === "owner" &&
                        data.permissions.manualMovements && (
                            <InventoryCount
                                data={data}
                                draft={countDraft}
                                onStart={startCount}
                                onCountChange={changeCount}
                                onDiscard={discardCount}
                                onReview={openCountReview}
                                onRecheck={recheckChangedCountItems}
                            />
                        )}

                    {countReview &&
                        data.permissions.manualMovements && (
                            <InventoryCountReview
                                store={store}
                                items={countReview.items}
                                remaining={countReview.remaining}
                                onClose={closeCountReview}
                                onSuccess={handleCountSuccess}
                                onConflict={handleCountConflict}
                                onUnknown={handleUnknownCount}
                            />
                        )}

                    {movement && data.permissions.manualMovements && (
                        <MovementPopup
                            data={data}
                            initialProductId={movement.productId}
                            initialType={movement.type}
                            onClose={() => setMovement(null)}
                            onSuccess={handleMovementSuccess}
                            onUncertain={handleUncertainMovement}
                        />
                    )}

                    <p className="inventory__note">
                        Os valores monetários utilizam os
                        preços atualmente cadastrados.
                        O valor potencial de venda não
                        considera promoções ou despesas.
                        Atualize o estoque para consultar
                        os saldos mais recentes.
                    </p>
                </>
            )}

        </main>
    )
}

// =====================================
// PÁGINA PRINCIPAL
// =====================================

export default function Inventory() {
    const {
        currentUser,
        selectedStore,
        storesLoading,
        storesError,
        reloadStores
    } = useContext(CurrentUserContext)

    if (
        !["owner", "employee"].includes(
            currentUser?.role
        )
    ) {
        return (
            <main className="inventory">
                <section className="inventory__panel">
                    <h2>Acesso não autorizado</h2>
                </section>
            </main>
        )
    }

    if (storesLoading) {
        return (
            <main className="inventory">
                <section
                    className="inventory__panel inventory__empty"
                    role="status"
                >
                    <div className="inventory__spinner" />
                    Carregando unidade...
                </section>
            </main>
        )
    }

    if (storesError || !selectedStore) {
        return (
            <main className="inventory">

                <section className="inventory__panel inventory__error">

                    <FiAlertTriangle />

                    <p>
                        {storesError ||
                            "Nenhuma unidade disponível."}
                    </p>

                    <button
                        type="button"
                        className="inventory__button"
                        onClick={reloadStores}
                    >
                        Recarregar unidades
                    </button>

                </section>

            </main>
        )
    }

    return (
        <InventoryWorkspace
            key={`${currentUser._id || currentUser.id}:${currentUser.role}:${selectedStore._id}`}
            store={selectedStore}
            role={currentUser.role}
        />
    )
}
