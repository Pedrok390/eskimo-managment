
import {
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState
} from "react"

import { Link, Navigate } from "react-router-dom"

import CurrentUserContext from "../../contexts/CurrentUserContext"

import Popup from "../Popup/Popup"
import Confirmation from "../Popup/components/Confirmation/Confirmation"
import PaymentForm from "../Popup/components/PaymentForm/PaymentForm"

import { useOrderMonitor } from "../Orders/OrderMonitor"

import settingsApi from "../../utils/settingsApi"
import productsApi from "../../utils/productsApi"

import { useSettingsData } from "../../utils/useSettingsRequest"

import useCashSession, {
    checkRegister
} from "../../utils/useCashSession"

import useCartCalculation, {
    buildCartPreview,
    toCents
} from "../../utils/useCartCalculation"

const SALE_TYPES = [
    { id: "order", label: "Pedido" },
    { id: "fiscal", label: "Venda com nota fiscal" }
]

const MAX_QUANTITY = 10000

// =====================================
// FUNÇÕES AUXILIARES
// =====================================

function money(value) {
    if (value == null) return "—"

    return Number(value).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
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
        Math.floor(
            Number(record?.stock ?? 0) -
            Number(record?.reservedStock ?? 0)
        )
    )
}

function openingPath(storeId, registerId) {
    const params = new URLSearchParams()

    if (storeId) {
        params.set("storeId", String(storeId))
    }

    if (registerId) {
        params.set("cashRegisterId", String(registerId))
    }

    return `/cash?${params.toString()}`
}

function PrinterIcon() {
    return (
        <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M6 9V3h12v6" />
            <rect x="3" y="9" width="18" height="9" rx="2" />
            <path d="M6 15h12v6H6zM17 12h1" />
        </svg>
    )
}

// =====================================
// CONTROLE DE QUANTIDADE
// =====================================

function QuantityControls({
    quantity,
    max,
    productName,
    disabled,
    onDecrease,
    onIncrease,
    onChangeQuantity
}) {
    const [draft, setDraft] = useState(null)

    function commitQuantity(value) {
        setDraft(null)

        if (
            disabled ||
            !/^\d+$/.test(value) ||
            max < 1
        ) {
            return
        }

        const nextQuantity = Number(value)

        if (!Number.isSafeInteger(nextQuantity)) {
            return
        }

        const normalized = Math.max(
            1,
            Math.min(nextQuantity, max)
        )

        if (normalized !== quantity) {
            onChangeQuantity(normalized)
        }
    }

    return (
        <div className="pdv__quantity-controls">

            <button
                type="button"
                aria-label={`Diminuir quantidade de ${productName}`}
                disabled={disabled}
                onClick={onDecrease}
            >
                −
            </button>

            <input
                className="pdv__quantity-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={5}
                autoComplete="off"
                aria-label={`Quantidade de ${productName}`}
                title={`Quantidade máxima disponível: ${max}`}
                value={draft ?? String(quantity)}
                disabled={disabled || max < 1}
                onFocus={event => {
                    setDraft(String(quantity))
                    event.currentTarget.select()
                }}
                onChange={event => {
                    const value = event.target.value

                    if (/^\d{0,5}$/.test(value)) {
                        setDraft(value)
                    }
                }}
                onBlur={event =>
                    commitQuantity(event.currentTarget.value)
                }
                onKeyDown={event => {
                    if (event.key === "Enter") {
                        event.preventDefault()
                        event.currentTarget.blur()
                    }
                }}
            />

            <button
                type="button"
                aria-label={`Aumentar quantidade de ${productName}`}
                disabled={disabled || quantity >= max}
                onClick={onIncrease}
            >
                +
            </button>

        </div>
    )
}

// =====================================
// ÁREA PRINCIPAL DE VENDA
// =====================================

function PdvWorkspace({
    store,
    register,
    session,
    verified,
    sessionError,
    onCartChange
}) {
    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(
        productsApi.getStoreProducts,
        store._id
    )

    const [cart, setCart] = useState([])
    const [search, setSearch] = useState("")
    const [category, setCategory] = useState("")
    const [popup, setPopup] = useState(null)

    const [saleType, setSaleType] = useState("fiscal")

    const [paymentReview, setPaymentReview] = useState(null)
    const [paymentNotice, setPaymentNotice] = useState("")

    const [quoteRevision, setQuoteRevision] = useState(0)
    const [finalizing, setFinalizing] = useState(false)

    const searchRef = useRef(null)
    const finalizingRef = useRef(false)
    const mountedRef = useRef(false)

    // =====================================
    // ORGANIZAR PRODUTOS
    // =====================================

    const productMap = useMemo(() => {

        return new Map(
            (data || [])
                .filter(record => record.product?._id)
                .map(record => [
                    String(record.product._id),
                    record
                ])
        )

    }, [data])

    const sellableProducts = useMemo(() => {

        return (data || []).filter(record =>
            record.product &&
            record.available &&
            availableStock(record) > 0
        )

    }, [data])

    const categories = useMemo(() => {

        return [
            ...new Set(
                sellableProducts
                    .map(record => record.product.category)
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b, "pt-BR"))

    }, [sellableProducts])

    const filtered = useMemo(() => {

        const term = normalizeSearch(search)

        return sellableProducts.filter(record =>
            normalizeSearch(
                `${record.product.name} ${record.product.category}`
            ).includes(term) &&

            (!category || record.product.category === category)
        )

    }, [sellableProducts, search, category])

    const canOperate =
        verified &&
        Boolean(session?._id) &&
        !loading &&
        !error

    const locked =
        !canOperate ||
        Boolean(popup) ||
        finalizing

    // =====================================
    // NOVO CÁLCULO DO CARRINHO
    // =====================================

    const cartKey = useMemo(
        () => JSON.stringify(cart),
        [cart]
    )

    const preview = useMemo(
        () => buildCartPreview(cart, productMap),
        [cart, productMap]
    )

    const quote = useCartCalculation({
        storeId: store._id,
        cashRegisterId: register._id,
        cashSessionId: session._id,

        cartKey,

        catalog: data,

        enabled: canOperate,

        revision: quoteRevision
    })

    const calculation = quote.calculation

    const displayedCalculation =
        calculation || preview

    const estimated =
        cart.length > 0 &&
        !calculation &&
        Boolean(preview)

    const totalInCents =
        toCents(calculation?.total)

    const ready =
        canOperate &&
        cart.length > 0 &&
        Boolean(calculation) &&
        totalInCents !== null &&
        !quote.loading &&
        !quote.error

    const displayedItems = useMemo(() => {

        return new Map(
            (displayedCalculation?.items || []).map(item => [
                String(item.product),
                item
            ])
        )

    }, [displayedCalculation])

    const totalQuantity = useMemo(() => {

        return cart.reduce(
            (total, item) => total + item.quantity,
            0
        )

    }, [cart])

    const selectedSaleType = SALE_TYPES.find(
        item => item.id === saleType
    )

    const reviewKey = `${quote.key}|${saleType}`

    const validReview =
        ready &&
        paymentReview?.key === reviewKey &&
        paymentReview?.calculation === calculation

    const canFinalize =
        !locked &&
        cart.length > 0 &&
        Boolean(preview)

    // =====================================
    // CICLO DE VIDA
    // =====================================

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    useEffect(() => {
        onCartChange(cart.length > 0)
    }, [cart.length, onCartChange])

    useEffect(() => {
        return () => onCartChange(false)
    }, [onCartChange])

    // =====================================
    // INVALIDAR CONFERÊNCIAS ANTIGAS
    // =====================================

    useEffect(() => {
        if (!verified) {
            setPaymentReview(null)
            setPopup(null)
        }
    }, [verified])

    useEffect(() => {
        const paymentPopup =
            popup?.type === "payment" ||
            popup?.type === "payment-reviewed"

        if (!paymentPopup) return

        if (
            !ready ||
            popup.key !== reviewKey ||
            popup.calculation !== calculation
        ) {
            setPopup(null)
            setPaymentReview(null)

            setPaymentNotice(
                "Os dados da venda foram atualizados. " +
                "Confira novamente os valores."
            )
        }

    }, [
        popup,
        ready,
        reviewKey,
        calculation
    ])

    // =====================================
    // INVALIDAR CONFERÊNCIA DOS PAGAMENTOS
    // =====================================

    function invalidateReview() {
        setPaymentReview(null)
        setPaymentNotice("")
    }

    // =====================================
    // ADICIONAR PRODUTO
    // =====================================

    function addProduct(record) {
        if (
            locked ||
            finalizingRef.current ||
            !record?.available
        ) {
            return
        }

        const productId = String(record.product._id)

        const max = Math.min(
            availableStock(record),
            MAX_QUANTITY
        )

        if (max < 1) return

        invalidateReview()

        setCart(current => {
            const existing = current.find(
                item => item.productId === productId
            )

            if (existing) {
                if (existing.quantity >= max) {
                    return current
                }

                return current.map(item =>
                    item.productId === productId
                        ? {
                            ...item,
                            quantity: item.quantity + 1
                        }
                        : item
                )
            }

            if (current.length >= 200) return current

            return [
                ...current,
                { productId, quantity: 1 }
            ]
        })
    }

    // =====================================
    // ALTERAR QUANTIDADE DIRETAMENTE
    // =====================================

    function changeProductQuantity(productId, quantity) {
        if (
            locked ||
            finalizingRef.current ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1
        ) {
            return
        }

        const record = productMap.get(productId)

        if (!record?.available) return

        const max = Math.min(
            availableStock(record),
            MAX_QUANTITY
        )

        if (max < 1) return

        const normalized = Math.min(quantity, max)

        invalidateReview()

        setCart(current =>
            current.map(item =>
                item.productId === productId
                    ? {
                        ...item,
                        quantity: normalized
                    }
                    : item
            )
        )
    }

    // =====================================
    // DIMINUIR QUANTIDADE
    // =====================================

    function decreaseProduct(productId) {
        if (locked || finalizingRef.current) return

        invalidateReview()

        setCart(current =>
            current
                .map(item =>
                    item.productId === productId
                        ? {
                            ...item,
                            quantity: item.quantity - 1
                        }
                        : item
                )
                .filter(item => item.quantity > 0)
        )
    }

    // =====================================
    // REMOVER PRODUTO
    // =====================================

    function removeProduct(productId) {
        if (locked || finalizingRef.current) return

        invalidateReview()

        setCart(current =>
            current.filter(
                item => item.productId !== productId
            )
        )
    }

    // =====================================
    // LIMPAR CARRINHO
    // =====================================

    function clearCart() {
        if (finalizingRef.current) return

        setCart([])
        setPaymentReview(null)
        setPaymentNotice("")
        setPopup(null)
        setSaleType("fiscal")

        searchRef.current?.focus()
    }

    // =====================================
    // ATUALIZIZAR CATÁLOGO
    // =====================================

    function refreshProducts() {
        if (popup || finalizingRef.current) return

        invalidateReview()

        reload()

        setQuoteRevision(value => value + 1)
    }

    // =====================================
    // ALTERAR TIPO DE VENDA
    // =====================================

    function changeSaleType(type) {
        if (
            locked ||
            finalizingRef.current ||
            type === saleType
        ) {
            return
        }

        if (SALE_TYPES.some(item => item.id === type)) {
            setSaleType(type)
            invalidateReview()
        }
    }

    // =====================================
    // FINALIZAR VENDA
    // =====================================

    async function handleFinalizeSale() {
        if (
            !canFinalize ||
            finalizingRef.current
        ) {
            return
        }

        finalizingRef.current = true

        setFinalizing(true)
        setPaymentNotice("")

        try {

            // Não utilizar valores estimados
            // para iniciar os pagamentos.

            const confirmedCalculation =
                await quote.confirm()

            if (!mountedRef.current) return

            const confirmedTotal =
                toCents(confirmedCalculation.total)

            if (confirmedTotal === null) {
                throw new Error(
                    "O total da venda é inválido."
                )
            }

            const initialPayments =
                validReview &&
                paymentReview.calculation ===
                    confirmedCalculation

                    ? paymentReview.payments
                    : []

            if (!initialPayments.length) {
                setPaymentReview(null)
            }

            setPopup({
                type: "payment",

                key: reviewKey,

                calculation: confirmedCalculation,

                totalInCents: confirmedTotal,

                saleType,

                initialPayments
            })

        } catch (error) {
            if (!mountedRef.current) return

            setPaymentNotice(
                error.name === "AbortError"
                    ? "O carrinho foi atualizado. Tente novamente."
                    : error.message ||
                        "Não foi possível conferir a venda."
            )

        } finally {

            finalizingRef.current = false

            if (mountedRef.current) {
                setFinalizing(false)
            }
        }
    }

    // =====================================
    // CONFERÊNCIA DOS PAGAMENTOS
    // =====================================

    function handlePaymentReview(result) {
        if (
            !ready ||
            popup?.type !== "payment" ||
            popup.key !== reviewKey ||
            popup.calculation !== calculation ||
            result.totalInCents !== totalInCents ||
            result.saleType !== saleType
        ) {
            return
        }

        setPaymentReview({
            ...result,
            key: reviewKey,
            calculation
        })

        setPopup({
            type: "payment-reviewed",
            key: reviewKey,
            calculation
        })
    }

    // =====================================
    // ATALHO DA BUSCA
    // =====================================

    function handleSearchKeyDown(event) {
        if (
            event.key === "Enter" &&
            filtered.length === 1 &&
            !locked
        ) {
            event.preventDefault()

            addProduct(filtered[0])

            setSearch("")
        }
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <div className="pdv__workspace">

            <header className="pdv__toolbar">

                <div className="pdv__identity">

                    <div>
                        <h2>
                            {register.name} — {register.code}
                        </h2>

                        <p>{store.name}</p>
                    </div>

                </div>

                <div className="pdv__toolbar-actions">

                    <span
                        className="pdv__session-status"
                        role="status"
                    >
                        {verified
                            ? "Caixa aberto"
                            : sessionError
                                ? "Conexão não verificada"
                                : "Verificando caixa..."}
                    </span>

                    <div
                        className="pdv__sale-types"
                        role="group"
                        aria-label="Tipo de venda"
                    >
                        {SALE_TYPES.map(item => (
                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={saleType === item.id}
                                disabled={locked}
                                className={
                                    "pdv__sale-type" +
                                    (
                                        saleType === item.id
                                            ? " pdv__sale-type--active"
                                            : ""
                                    )
                                }
                                onClick={() => changeSaleType(item.id)}
                            >

                                <span
                                    className="pdv__sale-type-indicator"
                                    aria-hidden="true"
                                />

                                {item.label}

                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        className="pdv__print-button"
                        title="Disponível após a integração do registro de vendas"
                        aria-label="Imprimir última compra"
                        disabled
                    >
                        <PrinterIcon />

                        <span>Imprimir última compra</span>
                    </button>

                </div>

            </header>

            {sessionError && (
                <p className="pdv__error" role="alert">
                    {sessionError}. Operações bloqueadas
                    até confirmar o estado do caixa.
                </p>
            )}

            <div className="pdv__columns">

                {/* CATÁLOGO */}

                <section className="pdv__catalog">

                    <div className="pdv__catalog-tools">

                        <input
                            ref={searchRef}
                            type="search"
                            value={search}
                            placeholder="Buscar produto..."
                            aria-label="Buscar produto"
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                            onKeyDown={handleSearchKeyDown}
                        />

                        <button
                            type="button"
                            className="pdv__secondary-button"
                            disabled={
                                loading ||
                                Boolean(popup) ||
                                finalizing
                            }
                            onClick={refreshProducts}
                        >
                            Atualizar
                        </button>

                    </div>

                    <nav
                        className="pdv__categories"
                        aria-label="Categorias dos produtos"
                    >
                        {["", ...categories].map(name => (
                            <button
                                type="button"
                                key={name || "__all__"}
                                className={
                                    "pdv__category" +
                                    (
                                        category === name
                                            ? " pdv__category--active"
                                            : ""
                                    )
                                }
                                aria-pressed={category === name}
                                onClick={() => setCategory(name)}
                            >
                                {name || "Todos"}
                            </button>
                        ))}
                    </nav>

                    {loading && (
                        <p className="pdv__notice">
                            Carregando produtos...
                        </p>
                    )}

                    {error && (
                        <p className="pdv__error" role="alert">
                            {error}
                        </p>
                    )}

                    {!loading && !error && (

                        <div className="pdv__product-grid">

                            {filtered.map(record => {
                                const product = record.product

                                const id = String(product._id)

                                const quantity = cart.find(
                                    item => item.productId === id
                                )?.quantity ?? 0

                                const stock = availableStock(record)

                                return (
                                    <button
                                        key={record._id}
                                        type="button"
                                        className="pdv__product-card"
                                        disabled={
                                            locked ||
                                            quantity >= Math.min(
                                                stock,
                                                MAX_QUANTITY
                                            )
                                        }
                                        onClick={() => addProduct(record)}
                                    >

                                        <div className="pdv__product-image">

                                            {product.image?.url ? (
                                                <img
                                                    src={product.image.url}
                                                    alt=""
                                                    loading="lazy"
                                                />
                                            ) : (
                                                <span>Sem imagem</span>
                                            )}

                                            {quantity > 0 && (
                                                <span className="pdv__quantity-tag">
                                                    {quantity}
                                                </span>
                                            )}

                                        </div>

                                        <div className="pdv__product-info">

                                            <strong>{product.name}</strong>

                                            <small>{product.category}</small>

                                            <div className="pdv__product-price">

                                                <strong>
                                                    {money(record.price)}
                                                </strong>

                                                <span
                                                    className="pdv__add-icon"
                                                    aria-hidden="true"
                                                >
                                                    +
                                                </span>

                                            </div>

                                            <small>
                                                Estoque: {stock} un.
                                            </small>

                                        </div>

                                    </button>
                                )
                            })}

                            {filtered.length === 0 && (
                                <p className="pdv__notice">
                                    Nenhum produto disponível.
                                </p>
                            )}

                        </div>

                    )}

                </section>

                {/* CARRINHO */}

                <aside className="pdv__cart">

                    <header className="pdv__cart-header">

                        <div>

                            <h2>Venda atual</h2>

                            <p>{totalQuantity} unidade(s)</p>

                            <p className="pdv__current-sale-type">
                                {selectedSaleType?.label}
                            </p>

                        </div>

                        <button
                            type="button"
                            className="pdv__secondary-button"
                            disabled={
                                !cart.length ||
                                Boolean(popup) ||
                                finalizing
                            }
                            onClick={() =>
                                setPopup({ type: "clear" })
                            }
                        >
                            Limpar
                        </button>

                    </header>

                    <div className="pdv__cart-items">

                        {cart.length === 0 && (
                            <div className="pdv__empty-cart">

                                <span aria-hidden="true">🛒</span>

                                <strong>Carrinho vazio</strong>

                                <p>
                                    Selecione um produto para começar.
                                </p>

                            </div>
                        )}

                        {cart.map(item => {
                            const record =
                                productMap.get(item.productId)

                            const displayed =
                                displayedItems.get(item.productId)

                            const productName =
                                displayed?.name ||
                                record?.product?.name ||
                                "Produto indisponível"

                            const max = record?.available
                                ? Math.min(
                                    availableStock(record),
                                    MAX_QUANTITY
                                )
                                : 0

                            return (
                                <article
                                    key={item.productId}
                                    className="pdv__cart-item"
                                >

                                    <div className="pdv__cart-item-name">

                                        <strong>
                                            {productName}
                                        </strong>

                                        <small>
                                            {displayed
                                                ? `${money(displayed.unitPrice)} / un.`
                                                : "Aguardando cálculo"}
                                        </small>

                                        {!estimated &&
                                            displayed?.promotion?.name && (
                                                <small className="pdv__promotion">
                                                    {displayed.promotion.name}
                                                </small>
                                            )}

                                        {item.quantity > max &&
                                            !loading &&
                                            !error && (
                                                <small>
                                                    Estoque disponível: {max} un.
                                                </small>
                                            )}

                                    </div>

                                    <strong>
                                        {money(displayed?.subtotal)}
                                    </strong>

                                    <QuantityControls
                                        quantity={item.quantity}
                                        max={max}
                                        productName={productName}
                                        disabled={locked}
                                        onDecrease={() =>
                                            decreaseProduct(item.productId)
                                        }
                                        onIncrease={() =>
                                            addProduct(record)
                                        }
                                        onChangeQuantity={quantity =>
                                            changeProductQuantity(
                                                item.productId,
                                                quantity
                                            )
                                        }
                                    />

                                    <button
                                        type="button"
                                        className="pdv__remove"
                                        disabled={locked}
                                        onClick={() =>
                                            removeProduct(item.productId)
                                        }
                                    >
                                        Remover
                                    </button>

                                </article>
                            )
                        })}

                    </div>

                    {/* TOTALIZADORES */}

                    <footer className="pdv__cart-footer">

                        {quote.loading && !finalizing && (
                            <p className="pdv__notice" role="status">
                                Calculando descontos e promoções...
                            </p>
                        )}

                        {finalizing && (
                            <p className="pdv__notice" role="status">
                                Conferindo valores e estoque...
                            </p>
                        )}

                        {quote.error && (
                            <div className="pdv__error" role="alert">

                                <p>{quote.error}</p>

                                <button
                                    type="button"
                                    className="pdv__secondary-button"
                                    disabled={finalizing}
                                    onClick={refreshProducts}
                                >
                                    Tentar novamente
                                </button>

                            </div>
                        )}

                        {paymentNotice && (
                            <p className="pdv__notice" role="status">
                                {paymentNotice}
                            </p>
                        )}

                        <div className="pdv__summary-line">

                            <span>Subtotal normal</span>

                            <span>
                                {cart.length
                                    ? money(
                                        displayedCalculation?.originalSubtotal
                                    )
                                    : money(0)}
                            </span>

                        </div>

                        <div className="pdv__summary-line">

                            <span>Desconto promocional</span>

                            <span className="pdv__promotion">

                                {!cart.length

                                    ? money(0)

                                    : calculation

                                        ? money(
                                            calculation.promotionDiscount
                                        )

                                        : quote.loading

                                            ? "Calculando..."

                                            : "Não conferido"}

                            </span>

                        </div>

                        <div className="pdv__total">

                            <span>
                                {estimated
                                    ? "TOTAL ESTIMADO"
                                    : "TOTAL"}
                            </span>

                            <strong>
                                {cart.length
                                    ? money(displayedCalculation?.total)
                                    : money(0)}
                            </strong>

                        </div>

                        {validReview && (
                            <p className="payment-form__reviewed-status">
                                Pagamentos conferidos em simulação.
                            </p>
                        )}

                        <button
                            type="button"
                            className="pdv__primary-button pdv__finalize-button"
                            disabled={!canFinalize}
                            onClick={handleFinalizeSale}
                        >
                            {finalizing
                                ? "Conferindo venda..."
                                : "Finalizar venda"}
                        </button>

                        <p className="pdv__development-notice">
                            Ambiente de desenvolvimento.
                            Nenhuma venda real será registrada.
                        </p>

                    </footer>

                </aside>

            </div>

            {/* LIMPAR CARRINHO */}

            {popup?.type === "clear" && (
                <Popup
                    title="Limpar carrinho"
                    size="small"
                    onClosePopup={() => setPopup(null)}
                >
                    <Confirmation
                        message="Deseja remover todos os produtos da venda atual?"
                        confirmText="Limpar carrinho"
                        onConfirm={clearCart}
                        onCancel={() => setPopup(null)}
                    />
                </Popup>
            )}

            {/* PAGAMENTOS */}

            {popup?.type === "payment" && (
                <Popup
                    title="Finalizar venda"
                    onClosePopup={() => setPopup(null)}
                >
                    <PaymentForm
                        key={popup.key}
                        storeId={store._id}
                        totalInCents={popup.totalInCents}
                        saleType={popup.saleType}
                        verified={
                            ready &&
                            popup.key === reviewKey &&
                            popup.calculation === calculation
                        }
                        initialPayments={popup.initialPayments}
                        onReview={handlePaymentReview}
                        onCancel={() => setPopup(null)}
                    />
                </Popup>
            )}

            {/* CONFERÊNCIA CONCLUÍDA */}

            {popup?.type === "payment-reviewed" && (
                <Popup
                    title="Pagamentos conferidos"
                    size="small"
                    onClosePopup={() => setPopup(null)}
                >

                    <p className="payment-form__notice">
                        A composição dos pagamentos foi conferida.
                        Nenhuma cobrança, venda ou baixa de estoque
                        foi realizada.
                    </p>

                    <div className="confirmation__value">

                        <span>Total da compra</span>

                        <strong>
                            {money(paymentReview?.totalInCents / 100)}
                        </strong>

                    </div>

                    <div className="confirmation__value">

                        <span>Troco</span>

                        <strong>
                            {money(paymentReview?.changeInCents / 100)}
                        </strong>

                    </div>

                    <div className="confirmation__actions">

                        <button
                            type="button"
                            className="confirmation__cancel"
                            onClick={() => setPopup(null)}
                        >
                            Voltar à venda
                        </button>

                        <button
                            type="button"
                            className="confirmation__submit"
                            onClick={clearCart}
                        >
                            Encerrar simulação
                        </button>

                    </div>

                </Popup>
            )}

        </div>
    )
}

// =====================================
// MONITORAR CAIXA SELECIONADO
// =====================================

function RegisterWorkspace({
    store,
    register,
    onCartChange
}) {
    const state = useCashSession(
        register._id,
        store._id
    )

    if (state.status === "closed") {
        return (
            <Navigate
                replace
                to={openingPath(store._id, register._id)}
            />
        )
    }

    if (
        state.status === "checking" &&
        !state.session
    ) {
        return (
            <p className="pdv__notice">
                Verificando sessão de caixa...
            </p>
        )
    }

    if (!state.session) {
        return (
            <section className="pdv__blocked">

                <h2>Verificação de caixa indisponível</h2>

                <p className="pdv__error" role="alert">
                    {state.error ||
                        "Não foi possível verificar a sessão."}
                </p>

                <p>
                    O sistema tentará reconectar automaticamente.
                </p>

                <button
                    type="button"
                    className="pdv__secondary-button"
                    onClick={state.reload}
                >
                    Tentar novamente
                </button>

                <Link
                    to={openingPath(store._id, register._id)}
                    className="pdv__secondary-button"
                >
                    Ir para controle de caixa
                </Link>

            </section>
        )
    }

    return (
        <PdvWorkspace
            key={state.session._id}
            store={store}
            register={register}
            session={state.session}
            verified={state.status === "open"}
            sessionError={state.error}
            onCartChange={onCartChange}
        />
    )
}

// =====================================
// IDENTIFICAR CAIXAS ABERTOS
// =====================================

function RegisterSelection({
    store,
    registers,
    hasCart,
    onCartChange
}) {
    const [selection, setSelection] = useState({
        status: "checking",
        registerId: "",
        error: ""
    })

    const [revision, setRevision] = useState(0)

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setSelection({
            status: "checking",
            registerId: "",
            error: ""
        })

        async function findOpenRegisters() {
            const results = await Promise.allSettled(
                registers.map(register =>
                    checkRegister(
                        register._id,
                        controller.signal
                    )
                )
            )

            if (!active) return

            const firstOpenIndex = results.findIndex(
                result =>
                    result.status === "fulfilled" &&
                    result.value.status === "open" &&
                    String(result.value.session.store) ===
                        String(store._id)
            )

            if (firstOpenIndex !== -1) {
                setSelection({
                    status: "ready",

                    registerId:
                        registers[firstOpenIndex]._id,

                    error: ""
                })

                return
            }

            if (
                results.some(result =>
                    result.status === "rejected" ||
                    result.value.status !== "closed"
                )
            ) {
                setSelection({
                    status: "error",
                    registerId: "",
                    error: "Não foi possível verificar todos os caixas."
                })

                return
            }

            setSelection({
                status: "closed",
                registerId: registers[0]?._id || "",
                error: ""
            })
        }

        findOpenRegisters()

        return () => {
            active = false
            controller.abort()
        }

    }, [registers, revision, store._id])

    if (selection.status === "checking") {
        return (
            <p className="pdv__notice">
                Verificando caixas disponíveis...
            </p>
        )
    }

    if (selection.status === "error") {
        return (
            <section className="pdv__blocked">

                <h2>Não foi possível consultar os caixas</h2>

                <p className="pdv__error" role="alert">
                    {selection.error}
                </p>

                <button
                    type="button"
                    className="pdv__secondary-button"
                    onClick={() => setRevision(value => value + 1)}
                >
                    Tentar novamente
                </button>

            </section>
        )
    }

    if (selection.status === "closed") {
        return (
            <Navigate
                replace
                to={openingPath(
                    store._id,
                    selection.registerId
                )}
            />
        )
    }

    const register = registers.find(
        item => item._id === selection.registerId
    )

    if (!register) {
        return (
            <Navigate
                replace
                to={openingPath(store._id)}
            />
        )
    }

    function changeRegister(registerId) {
        if (hasCart) return

        if (registers.some(item => item._id === registerId)) {
            setSelection(current => ({
                ...current,
                registerId
            }))
        }
    }

    return (
        <>

            {registers.length > 1 && (
                <div className="pdv__selector">

                    <label htmlFor="pdv-register">
                        Caixa
                    </label>

                    <select
                        id="pdv-register"
                        value={register._id}
                        disabled={hasCart}
                        onChange={event =>
                            changeRegister(event.target.value)
                        }
                    >
                        {registers.map(item => (
                            <option
                                key={item._id}
                                value={item._id}
                            >
                                {item.name} — {item.code}
                            </option>
                        ))}
                    </select>

                    {hasCart && (
                        <small className="pdv__selector-hint">
                            Venda em andamento
                        </small>
                    )}

                </div>
            )}

            <RegisterWorkspace
                key={register._id}
                store={store}
                register={register}
                onCartChange={onCartChange}
            />

        </>
    )
}

// =====================================
// CARREGAR CAIXAS DA UNIDADE
// =====================================

function StoreWorkspace({
    store,
    hasCart,
    onCartChange
}) {
    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(
        settingsApi.getCashRegisters,
        store._id
    )

    const registers = useMemo(
        () => (data || []).filter(
            register => register.active !== false
        ),
        [data]
    )

    if (loading) {
        return (
            <p className="pdv__notice">
                Carregando caixas...
            </p>
        )
    }

    if (error) {
        return (
            <section className="pdv__blocked">

                <p className="pdv__error" role="alert">
                    {error}
                </p>

                <button
                    type="button"
                    className="pdv__secondary-button"
                    onClick={reload}
                >
                    Tentar novamente
                </button>

            </section>
        )
    }

    if (!registers.length) {
        return (
            <Navigate
                replace
                to={openingPath(store._id)}
            />
        )
    }

    return (
        <RegisterSelection
            store={store}
            registers={registers}
            hasCart={hasCart}
            onCartChange={onCartChange}
        />
    )
}

// =====================================
// PÁGINA PRINCIPAL
// =====================================

export default function PDV() {
    const {
        currentUser,
        selectedStore,
        storesLoading,
        storesError,
        reloadStores,
        hasCart,
        setHasCart
    } = useContext(CurrentUserContext)

    const monitor = useOrderMonitor()
    const monitoredStore = monitor.data?.store

    const monitorMismatch =
        selectedStore &&
        monitoredStore?._id &&
        String(selectedStore._id) !==
            String(monitoredStore._id)

    if (!["owner", "employee"].includes(currentUser?.role)) {
        return (
            <p className="pdv__error">
                Você não possui acesso ao Caixa da loja.
            </p>
        )
    }

    return (
        <section className="pdv">

            <header className="pdv__page-header">

                <h1>Caixa da loja</h1>

                <Link to={openingPath(selectedStore?._id)}>
                    Controle de caixa
                </Link>

            </header>

            {monitorMismatch && (
                <p className="pdv__notice">
                    Atenção: o monitor online está consultando
                    outra unidade ({monitoredStore.name ||
                        "unidade de teste configurada"}).
                </p>
            )}

            {storesLoading && (
                <p className="pdv__notice">
                    Carregando unidade...
                </p>
            )}

            {!storesLoading && storesError && (
                <section className="pdv__blocked">

                    <p className="pdv__error" role="alert">
                        {storesError}
                    </p>

                    <button
                        type="button"
                        className="pdv__secondary-button"
                        onClick={reloadStores}
                    >
                        Tentar novamente
                    </button>

                </section>
            )}

            {!storesLoading &&
                !storesError &&
                !selectedStore && (
                    <section className="pdv__blocked">

                        <h2>Nenhuma unidade autorizada</h2>

                        <p>
                            Verifique o vínculo do usuário com a loja.
                        </p>

                    </section>
                )}

            {!storesLoading &&
                !storesError &&
                selectedStore && (
                    <StoreWorkspace
                        key={selectedStore._id}
                        store={selectedStore}
                        hasCart={hasCart}
                        onCartChange={setHasCart}
                    />
                )}

        </section>
    )
}
