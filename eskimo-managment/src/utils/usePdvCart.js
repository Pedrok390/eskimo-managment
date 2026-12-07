
import {
    useCallback,
    useEffect,
    useState
} from "react"

import pdvApi from "./pdvApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const STORAGE_EVENT = "eskimo:pdv-storage"

const MAX_ITEMS = 200
const MAX_QUANTITY = 10000

// =====================================
// IDENTIFICADORES DE ARMAZENAMENTO
// =====================================

export function getJournalKey(userId) {
    return [
        "eskimo",
        "pdv-sale-v1",
        pdvApi.getEnvironmentKey(),
        userId
    ].join(":")
}

function getDraftKey(
    userId,
    storeId,
    cashRegisterId,
    cashSessionId
) {
    return [
        getJournalKey(userId),
        "cart",
        storeId,
        cashRegisterId,
        cashSessionId
    ].join(":")
}

// =====================================
// VALIDAR IDENTIFICADORES
// =====================================

function validRequestId(value) {
    return typeof value === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
            .test(value)
}

function validProductId(value) {
    return typeof value === "string" &&
        /^[a-f0-9]{24}$/i.test(value)
}

// =====================================
// NOTIFICAR ALTERAÇÃO LOCAL
// =====================================

export function notifyPdvStorage(key) {
    window.dispatchEvent(
        new CustomEvent(
            STORAGE_EVENT,
            {
                detail: { key }
            }
        )
    )
}

// =====================================
// CONSULTAR OPERAÇÃO DE VENDA
// =====================================

export function readSaleJournal(userId) {
    const raw = localStorage.getItem(
        getJournalKey(userId)
    )

    if (!raw) return null

    const record = JSON.parse(raw)

    if (
        !["pending", "confirmed", "rejected"]
            .includes(record?.phase) ||
        !validRequestId(record.payload?.requestId) ||
        !record.payload?.storeId ||
        !record.payload?.cashRegisterId ||
        !record.payload?.cashSessionId ||
        !Array.isArray(record.payload?.items) ||
        !Array.isArray(record.payload?.payments) ||
        (
            record.phase === "confirmed" &&
            !record.sale?.orderId
        )
    ) {
        throw new Error(
            "O registro local da venda está inconsistente."
        )
    }

    return record
}

// =====================================
// VERIFICAR VENDA NÃO RESOLVIDA
// =====================================

export function hasUnresolvedSale(record) {
    return (
        record?.phase === "pending" ||
        (
            record?.phase === "confirmed" &&
            !record.acknowledged
        )
    )
}

// =====================================
// VALIDAR ITENS DO CARRINHO
// =====================================

function validateItems(items) {
    if (
        !Array.isArray(items) ||
        items.length > MAX_ITEMS
    ) {
        throw new Error("Carrinho inválido.")
    }

    const products = new Set()

    for (const item of items) {
        if (
            !item ||
            !validProductId(item.productId) ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > MAX_QUANTITY ||
            products.has(item.productId)
        ) {
            throw new Error(
                "Existe um item inválido no carrinho."
            )
        }

        products.add(item.productId)
    }
}

// =====================================
// RECUPERAR CARRINHO
// =====================================

export function readPdvDraft(
    userId,
    storeId,
    cashRegisterId,
    cashSessionId
) {
    const key = getDraftKey(
        userId,
        storeId,
        cashRegisterId,
        cashSessionId
    )

    const raw = localStorage.getItem(key)

    if (!raw) return null

    const draft = JSON.parse(raw)

    if (
        !validRequestId(draft?.requestId) ||
        draft.userId !== String(userId) ||
        draft.storeId !== String(storeId) ||
        draft.cashRegisterId !== String(cashRegisterId) ||
        draft.cashSessionId !== String(cashSessionId) ||
        !["order", "fiscal"].includes(draft.saleType) ||
        !Number.isFinite(draft.updatedAt)
    ) {
        throw new Error(
            "O carrinho salvo está inconsistente."
        )
    }

    validateItems(draft.items)

    return draft
}

// =====================================
// CONFERIR CARRINHO ANTES DA VENDA
// =====================================

export function verifyPdvDraft(userId, payload) {
    const draft = readPdvDraft(
        userId,
        payload.storeId,
        payload.cashRegisterId,
        payload.cashSessionId
    )

    if (
        !draft ||
        draft.requestId !== payload.requestId ||
        draft.saleType !== payload.saleType ||
        JSON.stringify(draft.items) !==
            JSON.stringify(payload.items)
    ) {
        throw new Error(
            "O carrinho foi alterado. Confira novamente a venda."
        )
    }

    return draft
}

// =====================================
// REMOVER SOMENTE O CARRINHO VENDIDO
// =====================================

export function removeConfirmedDraft(
    userId,
    payload
) {
    const draft = readPdvDraft(
        userId,
        payload.storeId,
        payload.cashRegisterId,
        payload.cashSessionId
    )

    if (
        !draft ||
        draft.requestId !== payload.requestId
    ) {
        return
    }

    const key = getDraftKey(
        userId,
        payload.storeId,
        payload.cashRegisterId,
        payload.cashSessionId
    )

    localStorage.removeItem(key)

    notifyPdvStorage(key)
}

// =====================================
// HOOK DE PERSISTÊNCIA
// =====================================

export default function usePdvCart({
    userId,
    storeId,
    cashRegisterId,
    cashSessionId
}) {
    const journalKey = getJournalKey(userId)

    const draftKey = getDraftKey(
        userId,
        storeId,
        cashRegisterId,
        cashSessionId
    )

    const [state, setState] = useState({
        key: null,
        draft: null,
        error: ""
    })

    const [mutationError, setMutationError] =
        useState("")

    // =====================================
    // SINCRONIZAR CARRINHO
    // =====================================

    const sync = useCallback(() => {
        try {
            const journal = readSaleJournal(userId)

            let draft = readPdvDraft(
                userId,
                storeId,
                cashRegisterId,
                cashSessionId
            )

            // Nunca exibir um carrinho que já
            // corresponde a uma venda confirmada.

            if (
                draft &&
                journal?.phase === "confirmed" &&
                journal.payload.requestId === draft.requestId
            ) {
                draft = null
            }

            setState({
                key: draftKey,
                draft,
                error: ""
            })

        } catch (error) {
            setState({
                key: draftKey,
                draft: null,

                error:
                    error.message ||
                    "Não foi possível recuperar o carrinho."
            })
        }

    }, [
        userId,
        storeId,
        cashRegisterId,
        cashSessionId,
        draftKey
    ])

    useEffect(() => {
        sync()

        function handleStorage(event) {
            if (
                event.key === draftKey ||
                event.key === journalKey ||
                event.key === null
            ) {
                sync()
            }
        }

        function handleLocalStorage(event) {
            const key = event.detail?.key

            if (
                key === draftKey ||
                key === journalKey
            ) {
                sync()
            }
        }

        window.addEventListener(
            "storage",
            handleStorage
        )

        window.addEventListener(
            STORAGE_EVENT,
            handleLocalStorage
        )

        window.addEventListener(
            "focus",
            sync
        )

        return () => {
            window.removeEventListener(
                "storage",
                handleStorage
            )

            window.removeEventListener(
                STORAGE_EVENT,
                handleLocalStorage
            )

            window.removeEventListener(
                "focus",
                sync
            )
        }

    }, [
        sync,
        draftKey,
        journalKey
    ])

    // =====================================
    // ALTERAR CARRINHO COM EXCLUSÃO MÚTUA
    // =====================================

    async function mutate(update) {
        setMutationError("")

        try {
            if (
                !userId ||
                !storeId ||
                !cashRegisterId ||
                !cashSessionId
            ) {
                throw new Error(
                    "Sessão do carrinho não identificada."
                )
            }

            if (
                !navigator.locks ||
                !crypto.randomUUID
            ) {
                throw new Error(
                    "O navegador não oferece os recursos necessários."
                )
            }

            // Utilizar o mesmo bloqueio empregado
            // pelo registro definitivo da venda.

            await navigator.locks.request(
                journalKey,
                { mode: "exclusive" },

                async () => {
                    const journal =
                        readSaleJournal(userId)

                    if (hasUnresolvedSale(journal)) {
                        throw new Error(
                            "Resolva a venda anterior primeiro."
                        )
                    }

                    const existing = readPdvDraft(
                        userId,
                        storeId,
                        cashRegisterId,
                        cashSessionId
                    )

                    // Cada novo carrinho possui um ID.
                    // Esse mesmo ID será usado na venda.

                    const current = existing || {
                        userId: String(userId),

                        storeId: String(storeId),

                        cashRegisterId:
                            String(cashRegisterId),

                        cashSessionId:
                            String(cashSessionId),

                        requestId:
                            crypto.randomUUID(),

                        saleType: "fiscal",

                        items: [],

                        updatedAt: Date.now()
                    }

                    const next = update(current)

                    if (
                        next === null ||
                        (
                            next.items.length === 0 &&
                            next.saleType === "fiscal"
                        )
                    ) {
                        localStorage.removeItem(
                            draftKey
                        )

                    } else {
                        validateItems(next.items)

                        if (
                            !["order", "fiscal"]
                                .includes(next.saleType)
                        ) {
                            throw new Error(
                                "Tipo de venda inválido."
                            )
                        }

                        localStorage.setItem(
                            draftKey,

                            JSON.stringify({
                                ...next,

                                updatedAt: Date.now()
                            })
                        )
                    }

                    notifyPdvStorage(draftKey)
                }
            )

            sync()

            return true

        } catch (error) {
            setMutationError(
                error.message ||
                "Não foi possível salvar o carrinho."
            )

            sync()

            return false
        }
    }

    // =====================================
    // ALTERAR ITENS
    // =====================================

    function setCart(update) {
        return mutate(current => ({
            ...current,

            items: typeof update === "function"
                ? update(current.items)
                : update
        }))
    }

    // =====================================
    // ALTERAR TIPO DE VENDA
    // =====================================

    function setSaleType(saleType) {
        return mutate(current => ({
            ...current,

            saleType
        }))
    }

    // =====================================
    // LIMPAR CARRINHO
    // =====================================

    function clearCart() {
        return mutate(() => null)
    }

    const current = state.key === draftKey

    const draft = current
        ? state.draft
        : null

    return {
        cart: draft?.items || [],

        saleType:
            draft?.saleType || "fiscal",

        requestId:
            draft?.requestId || null,

        ready:
            current && !state.error,

        error:
            state.error || mutationError,

        setCart,
        setSaleType,
        clearCart,
        sync
    }
}
