
import pdvApi, {
    PDV_TEST_ENABLED
} from "./pdvApi"

const BASE_URL = pdvApi.getEnvironmentKey()

// =====================================
// REQUISIÇÕES AUTENTICADAS
// =====================================

async function request(
    path,
    {
        method = "GET",
        body,
        signal
    } = {}
) {
    if (!PDV_TEST_ENABLED) {
        throw new Error(
            "Movimentações de teste desabilitadas."
        )
    }

    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado.")
    }

    const timeout = AbortSignal.timeout(30000)

    const response = await fetch(
        `${BASE_URL}${path}`,
        {
            method,
            cache: "no-store",

            signal: signal
                ? AbortSignal.any([signal, timeout])
                : timeout,

            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },

            ...(body !== undefined
                ? { body: JSON.stringify(body) }
                : {})
        }
    )

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível realizar a operação."
        )

        error.status = response.status

        throw error
    }

    if (!data) {
        throw new Error("Resposta inválida do servidor.")
    }

    return data
}

// =====================================
// IDENTIFICAR SESSÃO
// =====================================

function getPath({
    cashRegisterId,
    cashSessionId
}) {
    if (
        !/^[a-f0-9]{24}$/i.test(cashRegisterId) ||
        !/^[a-f0-9]{24}$/i.test(cashSessionId)
    ) {
        throw new Error("Sessão de caixa inválida.")
    }

    return (
        `/cash/registers/${encodeURIComponent(cashRegisterId)}` +
        `/sessions/${encodeURIComponent(cashSessionId)}/movements`
    )
}

// =====================================
// VALIDAR SALDO
// =====================================

function validSummary(summary) {
    const fields = [
        "openingCashInCents",
        "cashSalesInCents",
        "cashRefundsInCents",
        "suppliesInCents",
        "withdrawalsInCents",
        "movementCount",
        "legacyMovementCount"
    ]

    if (
        !summary ||
        fields.some(field =>
            !Number.isSafeInteger(summary[field]) ||
            summary[field] < 0
        ) ||
        !Number.isSafeInteger(
            summary.expectedCashInCents
        )
    ) {
        return false
    }

    const expected =
        summary.openingCashInCents +
        summary.cashSalesInCents -
        summary.cashRefundsInCents +
        summary.suppliesInCents -
        summary.withdrawalsInCents

    return (
        expected === summary.expectedCashInCents &&
        summary.legacyMovementCount <=
            summary.movementCount
    )
}

// =====================================
// CONSULTAR MOVIMENTAÇÕES
// =====================================

async function getMovements({
    storeId,
    cashRegisterId,
    cashSessionId,
    signal
}) {
    const data = await request(
        getPath({
            cashRegisterId,
            cashSessionId
        }),
        { signal }
    )

    if (
        data.environment !== "test" ||

        data.cashRegister?._id !==
            String(cashRegisterId) ||

        data.cashSession?._id !==
            String(cashSessionId) ||

        !["open", "closed"].includes(
            data.cashSession?.status
        ) ||

        !Array.isArray(data.movements) ||

        !validSummary(data.summary) ||

        data.movements.some(movement =>
            movement.storeId !== String(storeId) ||
            movement.cashRegisterId !==
                String(cashRegisterId) ||
            movement.cashSessionId !==
                String(cashSessionId) ||
            !["supply", "withdrawal"].includes(
                movement.type
            ) ||
            !Number.isSafeInteger(
                movement.amountInCents
            ) ||
            movement.amountInCents <= 0
        )
    ) {
        throw new Error(
            "Dados incompatíveis com o caixa selecionado."
        )
    }

    return data
}

// =====================================
// REGISTRAR MOVIMENTAÇÃO
// =====================================

async function createMovement({
    storeId,
    cashRegisterId,
    cashSessionId,
    userId,
    payload
}) {
    const data = await request(
        getPath({
            cashRegisterId,
            cashSessionId
        }),
        {
            method: "POST",
            body: payload
        }
    )

    const movement = data.movement

    if (
        !movement?._id ||

        movement.requestId !== payload.requestId ||

        movement.storeId !== String(storeId) ||

        movement.cashRegisterId !==
            String(cashRegisterId) ||

        movement.cashSessionId !==
            String(cashSessionId) ||

        movement.performedBy?._id !==
            String(userId) ||

        movement.environment !== "test" ||

        movement.type !== payload.type ||

        movement.amountInCents !== payload.amount ||

        movement.reason !== payload.reason ||

        !Number.isSafeInteger(
            movement.expectedCashBefore
        ) ||

        !Number.isSafeInteger(
            movement.expectedCashAfter
        ) ||

        movement.expectedCashAfter !==
            movement.expectedCashBefore +
                (
                    payload.type === "supply"
                        ? payload.amount
                        : -payload.amount
                )
    ) {
        throw new Error(
            "Não foi possível confirmar o registro da movimentação."
        )
    }

    return movement
}

const cashMovementsApi = {
    getMovements,
    createMovement
}

export default cashMovementsApi
