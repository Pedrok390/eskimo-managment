
import {
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState
} from "react"

import { Link, Navigate } from "react-router-dom"

import { FiRepeat, FiPrinter } from "react-icons/fi"

import CurrentUserContext from "../../contexts/CurrentUserContext"

import Popup from "../Popup/Popup"
import Confirmation from "../Popup/components/Confirmation/Confirmation"
import PaymentForm from "../Popup/components/PaymentForm/PaymentForm"
import PdvReceipt from "../Popup/components/PdvReceipt/PdvReceipt"

import CashMovements from
    "../Popup/components/CashMovements/CashMovements"

import PdvSaleConfirmation from
    "../Popup/components/PdvSaleConfirmation/PdvSaleConfirmation"

import { useOrderMonitor } from "../Orders/OrderMonitor"

import settingsApi from "../../utils/settingsApi"
import productsApi from "../../utils/productsApi"

import {
    useSettingsData,
    invalidateSettingsCache
} from "../../utils/useSettingsRequest"

import useCashSession, {
    checkRegister
} from "../../utils/useCashSession"

import useCartCalculation, {
    buildCartPreview,
    toCents
} from "../../utils/useCartCalculation"

import usePdvSale from "../../utils/usePdvSale"

import usePdvCart, {
    readPdvDraft
} from "../../utils/usePdvCart"

import { PDV_TEST_ENABLED } from "../../utils/pdvApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const SALE_TYPES = [
    { id: "order", label: "Pedido" },
    { id: "fiscal", label: "Venda com nota fiscal" }
]

const MAX_QUANTITY = 10000
const EMPTY_ITEMS = []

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

function parseManualAdjustment(value) {
    if (value === "") return 0

    if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) {
        return null
    }

    const cents = toCents(
        Number(value.replace(",", "."))
    )

    return cents !== null && cents <= 1000000000
        ? cents
        : null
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

// =====================================
// PRIORIDADE DAS CATEGORIAS
// =====================================

function normalizePriority(value) {
    const priority = Number(value ?? 0)

    return (
        Number.isSafeInteger(priority) &&
        priority >= 0 &&
        priority <= 9999
    )
        ? priority
        : 0
}

function compareCategories(categoryA, categoryB, priorities) {
    const nameA = String(categoryA || "")
    const nameB = String(categoryB || "")

    if (!nameA && nameB) return 1
    if (nameA && !nameB) return -1

    const priorityA = priorities.get(nameA) ?? 0
    const priorityB = priorities.get(nameB) ?? 0

    return (
        priorityB - priorityA ||
        nameA.localeCompare(nameB, "pt-BR")
    )
}

function compareProducts(recordA, recordB, priorities) {
    const productA = recordA.product
    const productB = recordB.product

    const categoryComparison = compareCategories(
        productA.category,
        productB.category,
        priorities
    )

    if (categoryComparison !== 0) {
        return categoryComparison
    }

    return (
        String(productA.name || "").localeCompare(
            String(productB.name || ""),
            "pt-BR"
        ) ||
        String(productA._id).localeCompare(
            String(productB._id)
        )
    )
}

// =====================================
// CONTROLE DE QUANTIDADES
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
// POPUP DE RESULTADO DA VENDA
// =====================================

function SaleResultPopup({ saleFlow }) {
    const {
        record,
        busy,
        pending,
        confirmed,
        error,
        storageError
    } = saleFlow

    if (confirmed) {
        const sale = record.sale

        return (
            <Popup
                title="Venda de teste registrada"
                size="small"
                disabled={busy}
                onClosePopup={saleFlow.acknowledge}
            >

                <p className="payment-form__reviewed-status">
                    Venda registrada com sucesso.
                </p>

                <p className="payment-form__notice">
                    Os pagamentos e a baixa de estoque
                    foram registrados no banco de testes.
                    Nenhuma cobrança real foi realizada.
                </p>

                <div className="confirmation__value">

                    <span>Total da venda</span>

                    <strong>
                        {money(sale.totalInCents / 100)}
                    </strong>

                </div>

                <div className="confirmation__value">

                    <span>Troco</span>

                    <strong>
                        {money(sale.cashChangeInCents / 100)}
                    </strong>

                </div>

                <div className="confirmation__value">

                    <span>Identificador do pedido</span>

                    <small>{sale.orderId}</small>

                </div>

                {sale.fiscalRequested && (
                    <>
                        {sale.fiscalPreview?.status === "signed_offline" ? (
                            <>
                                <p className="payment-form__reviewed-status">
                                    NFC-e de teste assinada e armazenada.
                                </p>

                                <p className="payment-form__notice">
                                    Documento experimental em homologação,
                                    ainda não transmitido à SEFAZ.
                                    Sem valor fiscal.
                                </p>
                            </>
                        ) : (
                            <p className="payment-form__notice">
                                Venda registrada. Documento fiscal pendente.
                                Não registre novamente esta venda.
                            </p>
                        )}

                        {sale.fiscalPreview?.status !== "signed_offline" && (

                            <div className="confirmation__actions">

                                <button
                                    type="button"
                                    className="confirmation__submit"
                                    disabled={busy}
                                    onClick={saleFlow.recoverFiscal}
                                >
                                    {busy
                                        ? "Recuperando NFC-e..."
                                        : "Recuperar NFC-e"}
                                </button>

                            </div>
                        )}

                        {sale.fiscalPreview?.reason && (
                            <small className="payment-form__notice">
                                Referência: {sale.fiscalPreview.reason}
                            </small>
                        )}
                    </>
                )}

                {(error || storageError) && (
                    <p className="pdv__error" role="alert">
                        {storageError || error}
                    </p>
                )}

                <div className="confirmation__actions">

                    <button
                        type="button"
                        className="confirmation__submit"
                        disabled={busy}
                        onClick={saleFlow.acknowledge}
                    >
                        Continuar atendimento
                    </button>

                </div>

            </Popup>
        )
    }

    if (!pending && !busy) {
        return null
    }

    const payload = record?.payload

    return (
        <Popup
            title={
                busy
                    ? "Processando venda"
                    : "Verificar resultado da venda"
            }
            size="small"
            disabled
        >

            <p className="payment-form__notice">
                {busy
                    ? "Aguardando confirmação da operação."
                    : "O resultado da venda ainda não foi confirmado."}
            </p>

            {payload && (
                <>

                    <div className="confirmation__value">

                        <span>Total da venda</span>

                        <strong>
                            {money(
                                payload.expectedTotalInCents / 100
                            )}
                        </strong>

                    </div>

                    <div className="confirmation__value">

                        <span>Identificador da operação</span>

                        <small>{payload.requestId}</small>

                    </div>

                </>
            )}

            {!busy && (
                <p className="payment-form__notice">
                    Não registre uma nova venda para esta compra.
                    Consulte o resultado ou repita a mesma operação.
                </p>
            )}

            {(error || storageError) && (
                <p className="pdv__error" role="alert">
                    {storageError || error}
                </p>
            )}

            <div className="confirmation__actions">

                <button
                    type="button"
                    className="confirmation__cancel"
                    disabled={busy || !pending}
                    onClick={saleFlow.lookup}
                >
                    Consultar venda
                </button>

                <button
                    type="button"
                    className="confirmation__submit"
                    disabled={
                        busy ||
                        !pending ||
                        !PDV_TEST_ENABLED
                    }
                    onClick={saleFlow.retry}
                >
                    {busy
                        ? "Processando..."
                        : "Tentar novamente"}
                </button>

            </div>

        </Popup>
    )
}

// =====================================
// ÁREA DE OPERAÇÃO DO PDV
// =====================================

function PdvWorkspace({
    store,
    register,
    session,
    verified,
    sessionError,
    onCartChange,
    saleFlow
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

    // =====================================
    // PRIORIDADE DAS CATEGORIAS
    // =====================================

    const categoryRequest = useSettingsData(
        productsApi.getStoreCategories,
        store._id
    )

    const categoryPriorities = useMemo(() => {
        const priorities = new Map()

        for (const category of (
            categoryRequest.data || EMPTY_ITEMS
        )) {
            if (typeof category.name !== "string") {
                continue
            }

            priorities.set(
                category.name,
                normalizePriority(category.sortOrder)
            )
        }

        return priorities
    }, [categoryRequest.data])

    // =====================================
    // CARRINHO PERSISTENTE
    // =====================================

    const draft = usePdvCart({
        userId: saleFlow.userId,
        storeId: store._id,
        cashRegisterId: register._id,
        cashSessionId: session._id
    })

    const {
        cart,
        saleType,
        setCart,
        setSaleType
    } = draft

    const [search, setSearch] = useState("")

    const [category, setCategory] = useState("")

    const [popup, setPopup] = useState(null)

    const [paymentReview, setPaymentReview] =
        useState(null)

    const [paymentNotice, setPaymentNotice] =
        useState("")

    const [quoteRevision, setQuoteRevision] =
        useState(0)

    const [finalizing, setFinalizing] =
        useState(false)

    const searchRef = useRef(null)

    const finalizingRef = useRef(false)

    const submittingRef = useRef(false)

    const mountedRef = useRef(false)

    // =====================================
    // CATÁLOGO
    // =====================================

    const productMap = useMemo(() => {
        return new Map(
            (data || EMPTY_ITEMS)
                .filter(record => record.product?._id)
                .map(record => [
                    String(record.product._id),
                    record
                ])
        )
    }, [data])

    const sellableProducts = useMemo(() => {
        return (data || EMPTY_ITEMS)
            .filter(record =>
                record.product &&
                record.available &&
                availableStock(record) > 0
            )
            .sort((a, b) =>
                compareProducts(
                    a,
                    b,
                    categoryPriorities
                )
            )
    }, [data, categoryPriorities])

    const categories = useMemo(() => {
        return [
            ...new Set(
                sellableProducts
                    .map(record => record.product.category)
                    .filter(Boolean)
            )
        ].sort((a, b) =>
            compareCategories(
                a,
                b,
                categoryPriorities
            )
        )
    }, [sellableProducts, categoryPriorities])

    const filtered = useMemo(() => {
        const term = normalizeSearch(search)

        return sellableProducts.filter(record =>
            normalizeSearch(
                `${record.product.name} ${record.product.category}`
            ).includes(term) &&
            (
                !category ||
                record.product.category === category
            )
        )
    }, [sellableProducts, search, category])

    // =====================================
    // AUTORIZAR OPERAÇÕES
    // =====================================

    const canOperate =
        verified &&
        Boolean(session?._id) &&
        draft.ready &&
        !loading &&
        !error &&
        !saleFlow.blocked

    const locked =
        !canOperate ||
        Boolean(popup) ||
        finalizing

    const canPrint =
        verified &&
        Boolean(session?._id) &&
        !saleFlow.blocked &&
        !popup &&
        !finalizing &&
        PDV_TEST_ENABLED

    // =====================================
    // AUTORIZAR MOVIMENTAÇÕES DE CAIXA
    // =====================================

    const canOpenCashMovements =
        verified &&
        Boolean(session?._id) &&
        Boolean(saleFlow.userId) &&
        !saleFlow.blocked &&
        !popup &&
        !finalizing &&
        PDV_TEST_ENABLED

    // =====================================
    // CALCULAR CARRINHO
    // =====================================

    const cartKey = useMemo(
        () => JSON.stringify(cart),
        [cart]
    )

    const preview = useMemo(
        () => buildCartPreview(cart, productMap),
        [cart, productMap]
    )

    // Vincular os ajustes ao carrinho atual.
    // Nao carregar desconto de outra venda.

    const adjustmentScope =
        JSON.stringify([draft.requestId, cartKey])

    const [adjustmentDraft, setAdjustmentDraft] =
        useState({
            scope: adjustmentScope,
            discount: "",
            surcharge: ""
        })

    const adjustments =
        adjustmentDraft.scope === adjustmentScope

            ? adjustmentDraft

            : {
                scope: adjustmentScope,
                discount: "",
                surcharge: ""
            }

    if (adjustmentDraft.scope !== adjustmentScope) {
        setAdjustmentDraft(adjustments)
    }

    const manualDiscountCents =
        parseManualAdjustment(adjustments.discount)

    const manualSurchargeCents =
        parseManualAdjustment(adjustments.surcharge)

    const adjustmentsValid =
        manualDiscountCents !== null &&
        manualSurchargeCents !== null

    function changeAdjustment(field, value) {
        if (
            locked ||
            finalizingRef.current ||
            submittingRef.current
        ) return

        if (!/^\d*(?:[.,]\d{0,2})?$/.test(value)) {
            return
        }

        setAdjustmentDraft({
            ...adjustments,
            [field]: value
        })

        setPaymentReview(null)
        setPaymentNotice("")
    }

    const quote = useCartCalculation({
        storeId: store._id,
        cashRegisterId: register._id,
        cashSessionId: session._id,
        cartKey,
        catalog: data,
        enabled: canOperate && adjustmentsValid,
        revision: quoteRevision,
        manualDiscountCents: manualDiscountCents ?? 0,
        manualSurchargeCents: manualSurchargeCents ?? 0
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
        Boolean(draft.requestId) &&
        Boolean(calculation) &&
        totalInCents !== null &&
        totalInCents > 0 &&
        !quote.loading &&
        !quote.error

    const displayedItems = useMemo(() => {
        return new Map(
            (displayedCalculation?.items || [])
                .map(item => [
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

    const reviewKey =
        `${quote.key}|${saleType}|${draft.requestId}`

    const validReview =
        ready &&
        paymentReview?.key === reviewKey &&
        paymentReview?.calculation === calculation

    const canFinalize =
        !locked &&
        adjustmentsValid &&
        cart.length > 0 &&
        Boolean(preview) &&
        Boolean(draft.requestId) &&
        PDV_TEST_ENABLED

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
    // INVALIDAR POPUPS DESATUALIZADOS
    // =====================================

    useEffect(() => {
        if (
            !verified ||
            saleFlow.blocked ||
            !draft.ready
        ) {
            setPaymentReview(null)

            setPopup(current => {
                // O popup de movimentações possui
                // sua própria recuperação de operações.
                // Preservá-lo durante falhas temporárias
                // na verificação do caixa.

                if (
                    current?.type === "cash-movements" &&
                    !saleFlow.blocked
                ) {
                    return current
                }

                return null
            })
        }
    }, [
        verified,
        saleFlow.blocked,
        draft.ready
    ])

    useEffect(() => {
        const paymentPopup =
            popup?.type === "payment" ||
            popup?.type === "payment-reviewed"

        if (!paymentPopup || saleFlow.blocked) {
            return
        }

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
        calculation,
        saleFlow.blocked
    ])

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
            submittingRef.current ||
            !record?.available
        ) {
            return
        }

        const productId =
            String(record.product._id)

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

            if (current.length >= 200) {
                return current
            }

            return [
                ...current,
                { productId, quantity: 1 }
            ]
        })
    }

    // =====================================
    // ALTERAR QUANTIDADES
    // =====================================

    function changeProductQuantity(productId, quantity) {
        if (
            locked ||
            finalizingRef.current ||
            submittingRef.current ||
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

    function decreaseProduct(productId) {
        if (
            locked ||
            finalizingRef.current ||
            submittingRef.current
        ) {
            return
        }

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

    function removeProduct(productId) {
        if (
            locked ||
            finalizingRef.current ||
            submittingRef.current
        ) {
            return
        }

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

    async function clearCart() {
        if (
            finalizingRef.current ||
            submittingRef.current ||
            saleFlow.blocked
        ) {
            return
        }

        const cleared = await draft.clearCart()

        if (!cleared || !mountedRef.current) {
            return
        }

        setPaymentReview(null)
        setPaymentNotice("")
        setPopup(null)

        searchRef.current?.focus()
    }

    // =====================================
    // ATUALIZAR CATÁLOGO
    // =====================================

    function refreshProducts() {
        if (
            popup ||
            finalizingRef.current ||
            submittingRef.current ||
            saleFlow.blocked
        ) {
            return
        }

        invalidateReview()

        reload()
        categoryRequest.reload()

        setQuoteRevision(value => value + 1)
    }

    // =====================================
    // ALTERAR TIPO DE VENDA
    // =====================================

    function changeSaleType(type) {
        if (
            locked ||
            finalizingRef.current ||
            submittingRef.current ||
            type === saleType
        ) {
            return
        }

        if (SALE_TYPES.some(item => item.id === type)) {
            invalidateReview()

            setSaleType(type)
        }
    }

    // =====================================
    // ABRIR COMPROVANTE
    // =====================================

    function handlePrintLastSale() {
        if (
            !canPrint ||
            finalizingRef.current ||
            submittingRef.current
        ) {
            return
        }

        setPopup({
            type: "receipt"
        })
    }

    // =====================================
    // ABRIR MOVIMENTAÇÕES DE CAIXA
    // =====================================

    function handleOpenCashMovements() {
        if (
            !canOpenCashMovements ||
            finalizingRef.current ||
            submittingRef.current
        ) {
            return
        }

        setPopup(current =>
            current || {
                type: "cash-movements"
            }
        )
    }

    // =====================================
    // FECHAR MOVIMENTAÇÕES DE CAIXA
    // =====================================

    function handleCloseCashMovements() {
        setPopup(current =>
            current?.type === "cash-movements"
                ? null
                : current
        )
    }

    // =====================================
    // FINALIZAR VENDA
    // =====================================

    async function handleFinalizeSale() {
        if (
            !canFinalize ||
            finalizingRef.current ||
            submittingRef.current
        ) {
            return
        }

        finalizingRef.current = true

        setFinalizing(true)
        setPaymentNotice("")

        try {
            const confirmedCalculation =
                await quote.confirm()

            if (!mountedRef.current) return

            const confirmedTotal =
                toCents(confirmedCalculation.total)

            if (
                confirmedTotal === null ||
                confirmedTotal <= 0
            ) {
                throw new Error(
                    "O total da venda deve ser maior que zero."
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
    // CONFERIR PAGAMENTOS
    // =====================================

    function handlePaymentReview(result) {
        if (
            !ready ||
            popup?.type !== "payment" ||
            popup.key !== reviewKey ||
            popup.calculation !== calculation ||
            result.totalInCents !== totalInCents ||
            result.saleType !== saleType ||
            saleFlow.blocked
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
    // CONFIRMAR VENDA COM CPF OPCIONAL
    // =====================================

    async function handleConfirmSale(fiscalCpf = null) {
        if (
            !ready ||
            !validReview ||
            !draft.requestId ||
            popup?.type !== "payment-reviewed" ||
            submittingRef.current ||
            saleFlow.blocked ||
            !PDV_TEST_ENABLED
        ) {
            return
        }

        if (
            fiscalCpf !== null &&
            (
                saleType !== "fiscal" ||
                typeof fiscalCpf !== "string" ||
                !/^\d{11}$/.test(fiscalCpf)
            )
        ) {
            setPaymentNotice(
                "Identificação fiscal inválida."
            )

            return
        }

        submittingRef.current = true

        try {
            const payload = {
                requestId: draft.requestId,

                storeId: String(store._id),

                cashRegisterId: String(register._id),

                cashSessionId: String(session._id),

                saleType,

                expectedTotalInCents:
                    paymentReview.totalInCents,

                ...(manualDiscountCents > 0

                    ? { manualDiscountCents }

                    : {}),

                ...(manualSurchargeCents > 0

                    ? { manualSurchargeCents }

                    : {}),

                items: cart.map(item => ({
                    productId: item.productId,
                    quantity: item.quantity
                })),

                payments: paymentReview.payments.map(
                    payment => ({
                        method: payment.method,

                        amountInCents:
                            payment.amountInCents,

                        receivedInCents:
                            payment.receivedInCents,

                        changeInCents:
                            payment.changeInCents,

                        terminalId:
                            payment.terminalId ?? null,

                        installments:
                            payment.installments ?? null,

                        pixSource:
                            payment.pixSource ?? null,

                        ...(payment.fiscalPaymentType
                            ? {
                                fiscalPaymentType:
                                    payment.fiscalPaymentType
                            }
                            : {}),

                        processingMode: "manual"
                    })
                )
            }

            // Acrescentar o CPF somente quando
            // solicitado pelo consumidor.

            if (
                saleType === "fiscal" &&
                fiscalCpf
            ) {
                payload.fiscalCpf = fiscalCpf
            }

            setPopup(null)
            setPaymentReview(null)
            setPaymentNotice("")

            await saleFlow.start(payload)

        } catch (error) {

            if (mountedRef.current) {
                setPaymentNotice(
                    error.message ||
                    "Não foi possível iniciar a venda."
                )
            }

        } finally {
            submittingRef.current = false
        }
    }

    // =====================================
    // PESQUISA RÁPIDA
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

            {/* BARRA DE OPERAÇÕES */}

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

                    {/* TIPO DE VENDA */}

                    <div
                        className="pdv__sale-types"
                        role="group"
                        aria-label="Tipo de venda"
                    >

                        {SALE_TYPES.map(item => (

                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={
                                    saleType === item.id
                                }
                                disabled={locked}
                                className={
                                    "pdv__sale-type" +
                                    (
                                        saleType === item.id
                                            ? " pdv__sale-type--active"
                                            : ""
                                    )
                                }
                                onClick={() =>
                                    changeSaleType(item.id)
                                }
                            >

                                <span
                                    className="pdv__sale-type-indicator"
                                    aria-hidden="true"
                                />

                                {item.label}

                            </button>

                        ))}

                    </div>

                    {/* MOVIMENTAÇÕES DE CAIXA */}

                    <button
                        type="button"
                        className="pdv__print-button"
                        title="Consultar sangrias, suprimentos e histórico"
                        aria-label="Movimentações de caixa"
                        disabled={!canOpenCashMovements}
                        onClick={handleOpenCashMovements}
                    >

                        <FiRepeat
                            size={22}
                            aria-hidden="true"
                        />

                        <span>Movimentações de caixa</span>

                    </button>

                    {/* IMPRESSÃO DE COMPROVANTE */}

                    <button
                        type="button"
                        className="pdv__print-button"
                        title="Consultar e imprimir a última venda deste caixa"
                        aria-label="Imprimir última compra"
                        disabled={!canPrint}
                        onClick={handlePrintLastSale}
                    >

                        <FiPrinter
                            size={22}
                            aria-hidden="true"
                        />

                        <span>Imprimir última compra</span>

                    </button>

                </div>

            </header>

            {/* AVISOS DA SESSÃO */}

            {sessionError && (
                <p className="pdv__error" role="alert">
                    {sessionError}. Operações de venda bloqueadas
                    até confirmar o estado do caixa.
                </p>
            )}

            {!draft.ready && !draft.error && (
                <p className="pdv__notice">
                    Recuperando carrinho...
                </p>
            )}

            {draft.error && (

                <div className="pdv__error" role="alert">

                    <p>{draft.error}</p>

                    {!saleFlow.blocked && (

                        <button
                            type="button"
                            className="pdv__secondary-button"
                            onClick={draft.sync}
                        >
                            Verificar carrinho
                        </button>

                    )}

                </div>

            )}

            <div className="pdv__columns">

                {/* =====================================
                    CATÁLOGO
                ===================================== */}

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
                                categoryRequest.loading ||
                                Boolean(popup) ||
                                finalizing ||
                                saleFlow.blocked
                            }
                            onClick={refreshProducts}
                        >
                            Atualizar
                        </button>

                    </div>

                    {/* CATEGORIAS */}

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
                                onClick={() =>
                                    setCategory(name)
                                }
                            >
                                {name || "Todos"}
                            </button>

                        ))}

                    </nav>

                    {/* ESTADOS DO CATÁLOGO */}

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

                    {!loading && categoryRequest.loading && (
                        <p className="pdv__notice">
                            Atualizando prioridade das categorias...
                        </p>
                    )}

                    {categoryRequest.error && (
                        <p className="pdv__notice" role="status">
                            Não foi possível carregar as prioridades.
                            Exibindo categorias em ordem alfabética.
                            Utilize Atualizar para tentar novamente.
                        </p>
                    )}

                    {/* PRODUTOS */}

                    {!loading && !error && (

                        <div className="pdv__product-grid">

                            {filtered.map(record => {

                                const product = record.product

                                const id = String(product._id)

                                const quantity = cart.find(
                                    item => item.productId === id
                                )?.quantity ?? 0

                                const stock =
                                    availableStock(record)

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
                                        onClick={() =>
                                            addProduct(record)
                                        }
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

                                            <strong>
                                                {product.name}
                                            </strong>

                                            <small>
                                                {product.category}
                                            </small>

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

                {/* =====================================
                    CARRINHO
                ===================================== */}

                <aside className="pdv__cart">

                    <header className="pdv__cart-header">

                        <div>

                            <h2>Venda atual</h2>

                            <p>
                                {totalQuantity} unidade(s)
                            </p>

                            <p className="pdv__current-sale-type">
                                {selectedSaleType?.label}
                            </p>

                        </div>

                        <button
                            type="button"
                            className="pdv__secondary-button"
                            disabled={
                                !draft.ready ||
                                !cart.length ||
                                Boolean(popup) ||
                                finalizing ||
                                saleFlow.blocked
                            }
                            onClick={() =>
                                setPopup({ type: "clear" })
                            }
                        >
                            Limpar
                        </button>

                    </header>

                    {/* PRODUTOS DO CARRINHO */}

                    <div className="pdv__cart-items">

                        {draft.ready && cart.length === 0 && (

                            <div className="pdv__empty-cart">

                                <span aria-hidden="true">
                                    🛒
                                </span>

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
                                    disabled={
                                        finalizing ||
                                        saleFlow.blocked
                                    }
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

                        {/* SUBTOTAL */}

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

                        {/* DESCONTO */}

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

                        {/* AJUSTES MANUAIS */}

                        <div className="pdv__manual-adjustments">

                            <label>
                                <span>Desconto manual</span>

                                <div className="pdv__adjustment-input">
                                    <span>R$</span>

                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0,00"
                                        value={adjustments.discount}
                                        disabled={
                                            locked || !cart.length
                                        }
                                        onChange={event =>
                                            changeAdjustment(
                                                "discount",
                                                event.target.value
                                            )
                                        }
                                    />
                                </div>
                            </label>

                            <label>
                                <span>Acréscimo manual</span>

                                <div className="pdv__adjustment-input">
                                    <span>R$</span>

                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0,00"
                                        value={adjustments.surcharge}
                                        disabled={
                                            locked || !cart.length
                                        }
                                        onChange={event =>
                                            changeAdjustment(
                                                "surcharge",
                                                event.target.value
                                            )
                                        }
                                    />
                                </div>
                            </label>

                            {!adjustmentsValid && (
                                <small className="pdv__adjustment-error">
                                    Informe valores monetários válidos.
                                </small>
                            )}

                            {quote.loading &&
                                (
                                    manualDiscountCents > 0 ||
                                    manualSurchargeCents > 0
                                ) && (
                                    <small>
                                        Conferindo ajustes...
                                    </small>
                                )}

                        </div>

                        {/* TOTAL DA VENDA */}

                        <div className="pdv__total">

                            <span>
                                {estimated
                                    ? "TOTAL ESTIMADO"
                                    : "TOTAL"}
                            </span>

                            <strong>
                                {cart.length
                                    ? money(
                                        displayedCalculation?.total
                                    )
                                    : money(0)}
                            </strong>

                        </div>

                        {validReview && (

                            <p className="payment-form__reviewed-status">
                                Pagamentos conferidos.
                            </p>

                        )}

                        {/* FINALIZAR VENDA */}

                        <button
                            type="button"
                            className="pdv__primary-button pdv__finalize-button"
                            disabled={!canFinalize}
                            onClick={handleFinalizeSale}
                        >
                            {finalizing
                                ? "Conferindo venda..."
                                : saleFlow.blocked
                                    ? "Operação em andamento"
                                    : "Finalizar venda"}
                        </button>

                        <p className="pdv__development-notice">
                            {PDV_TEST_ENABLED
                                ? "Ambiente de testes. Não receba pagamentos reais."
                                : "Registro de vendas de teste desabilitado."}
                        </p>

                    </footer>

                </aside>

            </div>

            {/* =====================================
                POPUP DE LIMPEZA
            ===================================== */}

            {!saleFlow.blocked &&
                popup?.type === "clear" && (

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

                        {draft.error && (

                            <p className="pdv__error" role="alert">
                                {draft.error}
                            </p>

                        )}

                    </Popup>

                )}

            {/* =====================================
                FORMULÁRIO DE PAGAMENTOS
            ===================================== */}

            {!saleFlow.blocked &&
                popup?.type === "payment" && (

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

            {/* =====================================
                CONFIRMAÇÃO DEFINITIVA COM CPF
            ===================================== */}

            {!saleFlow.blocked &&
                popup?.type === "payment-reviewed" &&
                paymentReview && (

                    <PdvSaleConfirmation
                        key={popup.key}
                        paymentReview={paymentReview}
                        saleType={saleType}
                        verified={validReview}
                        onConfirm={handleConfirmSale}
                        onClosePopup={() => setPopup(null)}
                    />

                )}

            {/* =====================================
                MOVIMENTAÇÕES DE CAIXA
            ===================================== */}

            {!saleFlow.blocked &&
                PDV_TEST_ENABLED &&
                popup?.type === "cash-movements" && (

                    <CashMovements
                        key={`${store._id}:${register._id}:${session._id}`}
                        userId={saleFlow.userId}
                        storeId={store._id}
                        cashRegisterId={register._id}
                        cashSessionId={session._id}
                        registerName={register.name}
                        onClosePopup={handleCloseCashMovements}
                    />

                )}

            {/* =====================================
                POPUP DE IMPRESSÃO
            ===================================== */}

            {!saleFlow.blocked &&
                verified &&
                popup?.type === "receipt" && (

                    <PdvReceipt
                        storeId={store._id}
                        cashRegisterId={register._id}
                        cashSessionId={session._id}
                        onClosePopup={() => setPopup(null)}
                    />

                )}

        </div>
    )
}

// =====================================
// VERIFICAR SESSÃO DE CAIXA
// =====================================

function RegisterWorkspace({
    store,
    register,
    onCartChange,
    saleFlow
}) {
    const state = useCashSession(
        register._id,
        store._id
    )

    const previousSessionRef = useRef(null)

    useEffect(() => {
        if (state.session) {
            previousSessionRef.current = state.session
        }
    }, [state.session])

    if (
        state.status === "closed" &&
        !saleFlow.blocked
    ) {
        return (

            <Navigate
                replace
                to={openingPath(
                    store._id,
                    register._id
                )}
            />

        )
    }

    const session =
        state.session ||
        (
            saleFlow.blocked
                ? previousSessionRef.current
                : null
        )

    if (state.status === "checking" && !session) {
        return (

            <p className="pdv__notice">
                Verificando sessão de caixa...
            </p>

        )
    }

    if (!session) {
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

                {!saleFlow.blocked && (

                    <Link
                        to={openingPath(
                            store._id,
                            register._id
                        )}
                        className="pdv__secondary-button"
                    >
                        Ir para controle de caixa
                    </Link>

                )}

            </section>

        )
    }

    return (

        <PdvWorkspace
            key={session._id}
            store={store}
            register={register}
            session={session}
            verified={state.status === "open"}
            sessionError={state.error}
            onCartChange={onCartChange}
            saleFlow={saleFlow}
        />

    )
}

// =====================================
// SELECIONAR CAIXA DA UNIDADE
// =====================================

function RegisterSelection({
    store,
    registers,
    hasCart,
    onCartChange,
    saleFlow
}) {
    const userId = saleFlow.userId

    const [selection, setSelection] = useState({
        status: "checking",
        registerId: "",
        error: ""
    })

    const [revision, setRevision] = useState(0)

    // =====================================
    // CONSULTAR CAIXAS
    // =====================================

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

            const openRegisters = []

            results.forEach((result, index) => {
                if (
                    result.status === "fulfilled" &&
                    result.value.status === "open" &&
                    String(result.value.session.store) ===
                        String(store._id)
                ) {
                    openRegisters.push({
                        register: registers[index],
                        session: result.value.session
                    })
                }
            })

            // =====================================
            // PRIORIZAR CAIXA COM CARRINHO SALVO
            // =====================================

            if (openRegisters.length) {
                const savedCarts = []

                for (const item of openRegisters) {
                    try {
                        const draft = readPdvDraft(
                            userId,
                            store._id,
                            item.register._id,
                            item.session._id
                        )

                        if (draft?.items.length) {
                            savedCarts.push({
                                registerId: item.register._id,
                                updatedAt: draft.updatedAt
                            })
                        }

                    } catch {

                        // O hook exibirá o erro
                        // quando o caixa for selecionado.

                    }
                }

                savedCarts.sort(
                    (a, b) => b.updatedAt - a.updatedAt
                )

                setSelection({
                    status: "ready",

                    registerId:
                        savedCarts[0]?.registerId ||
                        openRegisters[0].register._id,

                    error: ""
                })

                return
            }

            // =====================================
            // VERIFICAR ERROS DE CONSULTA
            // =====================================

            if (
                results.some(result =>
                    result.status === "rejected" ||
                    result.value.status !== "closed"
                )
            ) {
                setSelection({
                    status: "error",
                    registerId: "",
                    error:
                        "Não foi possível verificar todos os caixas."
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

    }, [
        registers,
        revision,
        store._id,
        userId
    ])

    // =====================================
    // CARREGAMENTO
    // =====================================

    if (selection.status === "checking") {
        return (

            <p className="pdv__notice">
                Verificando caixas disponíveis...
            </p>

        )
    }

    // =====================================
    // ERRO DE CONSULTA
    // =====================================

    if (selection.status === "error") {
        return (

            <section className="pdv__blocked">

                <h2>
                    Não foi possível consultar os caixas
                </h2>

                <p className="pdv__error" role="alert">
                    {selection.error}
                </p>

                <button
                    type="button"
                    className="pdv__secondary-button"
                    onClick={() =>
                        setRevision(value => value + 1)
                    }
                >
                    Tentar novamente
                </button>

            </section>

        )
    }

    // =====================================
    // CAIXA FECHADO
    // =====================================

    if (selection.status === "closed") {
        if (saleFlow.blocked) {
            return (

                <p className="pdv__notice">
                    Resolva a operação pendente antes de abrir outro caixa.
                </p>

            )
        }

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
        if (saleFlow.blocked) {
            return (

                <p className="pdv__notice">
                    Aguardando confirmação da venda anterior.
                </p>

            )
        }

        return (

            <Navigate
                replace
                to={openingPath(store._id)}
            />

        )
    }

    // =====================================
    // ALTERAR CAIXA SELECIONADO
    // =====================================

    function changeRegister(registerId) {
        if (hasCart || saleFlow.blocked) {
            return
        }

        if (
            registers.some(item =>
                item._id === registerId
            )
        ) {
            setSelection(current => ({
                ...current,
                registerId
            }))
        }
    }

    // =====================================
    // INTERFACE
    // =====================================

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
                        disabled={
                            hasCart || saleFlow.blocked
                        }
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

                    {(hasCart || saleFlow.blocked) && (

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
                saleFlow={saleFlow}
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
    onCartChange,
    saleFlow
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
        if (saleFlow.blocked) {
            return (

                <p className="pdv__notice">
                    Aguardando confirmação da operação anterior.
                </p>

            )
        }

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
            saleFlow={saleFlow}
        />

    )
}

// =====================================
// GERENCIAR OPERAÇÕES DO USUÁRIO
// =====================================

function PdvPage({
    userId,
    selectedStore,
    storesLoading,
    storesError,
    reloadStores,
    setHasCart
}) {
    const saleFlow = usePdvSale(userId)

    const [
        workspaceHasCart,
        setWorkspaceHasCart
    ] = useState(false)

    const monitor = useOrderMonitor()

    const monitoredStore =
        monitor.data?.store

    const monitorMismatch =
        selectedStore &&
        monitoredStore?._id &&
        String(selectedStore._id) !==
            String(monitoredStore._id)

    const hasCart =
        workspaceHasCart ||
        saleFlow.blocked

    useEffect(() => {
        setHasCart(hasCart)
    }, [hasCart, setHasCart])

    useEffect(() => {
        return () => setHasCart(false)
    }, [setHasCart])

    // =====================================
    // ATUALIZAR ESTOQUE APÓS VENDA
    // =====================================

    const confirmedRequestId =
        saleFlow.lastConfirmed?.requestId

    const confirmedStoreId =
        saleFlow.lastConfirmed?.storeId

    useEffect(() => {
        if (!confirmedRequestId || !confirmedStoreId) {
            return
        }

        invalidateSettingsCache(
            productsApi.getStoreProducts,
            confirmedStoreId
        )

    }, [
        confirmedRequestId,
        confirmedStoreId
    ])

    // =====================================
    // INTERFACE PRINCIPAL
    // =====================================

    return (

        <section className="pdv">

            <header className="pdv__page-header">

                <h1>Caixa da loja</h1>

                {!saleFlow.blocked && (

                    <Link
                        to={openingPath(selectedStore?._id)}
                    >
                        Controle de caixa
                    </Link>

                )}

            </header>

            {/* MONITOR DE PEDIDOS */}

            {monitorMismatch && (

                <p className="pdv__notice">

                    Atenção: o monitor online está consultando
                    outra unidade ({
                        monitoredStore.name ||
                        "unidade de teste configurada"
                    }).

                </p>

            )}

            {/* ERRO DO REGISTRO LOCAL */}

            {saleFlow.storageError && (

                <section className="pdv__blocked">

                    <p className="pdv__error" role="alert">
                        {saleFlow.storageError}
                    </p>

                    <button
                        type="button"
                        className="pdv__secondary-button"
                        onClick={saleFlow.sync}
                    >
                        Verificar registro local
                    </button>

                </section>

            )}

            {/* VENDA REJEITADA */}

            {!saleFlow.pending &&
                !saleFlow.confirmed &&
                !saleFlow.busy &&
                (
                    saleFlow.error ||
                    saleFlow.record?.phase === "rejected"
                ) && (

                    <p className="pdv__error" role="alert">

                        {saleFlow.error ||
                            saleFlow.record.message}

                    </p>

                )}

            {/* CARREGAMENTO DE UNIDADES */}

            {storesLoading && (

                <p className="pdv__notice">
                    Carregando unidade...
                </p>

            )}

            {/* ERRO AO CARREGAR UNIDADES */}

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

            {/* NENHUMA UNIDADE AUTORIZADA */}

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

            {/* ÁREA DE OPERAÇÃO */}

            {!storesLoading &&
                !storesError &&
                selectedStore && (

                    <StoreWorkspace
                        key={selectedStore._id}
                        store={selectedStore}
                        hasCart={hasCart}
                        onCartChange={setWorkspaceHasCart}
                        saleFlow={saleFlow}
                    />

                )}

            {/* RESULTADO DA VENDA */}

            <SaleResultPopup saleFlow={saleFlow} />

        </section>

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
        setHasCart
    } = useContext(CurrentUserContext)

    if (
        !["owner", "employee"]
            .includes(currentUser?.role)
    ) {
        return (

            <p className="pdv__error">
                Você não possui acesso ao Caixa da loja.
            </p>

        )
    }

    const userId = String(
        currentUser._id ||
        currentUser.id ||
        ""
    )

    if (!userId) {
        return (

            <p className="pdv__error">
                Não foi possível identificar o operador.
            </p>

        )
    }

    return (

        <PdvPage
            key={userId}
            userId={userId}
            selectedStore={selectedStore}
            storesLoading={storesLoading}
            storesError={storesError}
            reloadStores={reloadStores}
            setHasCart={setHasCart}
        />

    )
}
