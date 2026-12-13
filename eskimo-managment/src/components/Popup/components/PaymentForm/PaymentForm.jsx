
import { useState } from "react"

import settingsApi from "../../../../utils/settingsApi"
import { useSettingsData } from "../../../../utils/useSettingsRequest"

const METHODS = [
    { id: "cash", label: "Dinheiro", icon: "cash" },
    { id: "pix", label: "Pix", icon: "pix" },
    { id: "credit", label: "Crédito", icon: "card" },
    { id: "debit", label: "Débito", icon: "card" },
    { id: "voucher", label: "Voucher", icon: "voucher" }
]

// =====================================
// VALORES MONETÁRIOS
// =====================================

function money(cents) {
    return (cents / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

function inputMoney(cents) {
    return (cents / 100).toFixed(2).replace(".", ",")
}

function parseMoney(value) {
    const text = String(value).trim()

    if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) {
        return null
    }

    const [whole, fraction = ""] =
        text.replace(",", ".").split(".")

    const cents =
        Number(whole) * 100 +
        Number(fraction.padEnd(2, "0"))

    return Number.isSafeInteger(cents)
        ? cents
        : null
}

// =====================================
// ÍCONES
// =====================================

function PaymentIcon({ type }) {
    return (
        <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {type === "cash" && (
                <>
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <circle cx="12" cy="12" r="3" />
                    <path d="M6 12h.01M18 12h.01" />
                </>
            )}

            {type === "pix" && (
                <>
                    <path d="M12 2 22 12 12 22 2 12Z" />
                    <path d="m7 7 5 5 5-5M7 17l5-5 5 5" />
                </>
            )}

            {type === "card" && (
                <>
                    <rect x="2" y="4" width="20" height="16" rx="3" />
                    <path d="M2 9h20M6 15h4M14 15h4" />
                </>
            )}

            {type === "voucher" && (
                <>
                    <path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4Z" />
                    <path d="m9 15 6-6M9 9h.01M15 15h.01" />
                </>
            )}
        </svg>
    )
}

// =====================================
// FORMULÁRIO DE PAGAMENTOS
// =====================================

const FISCAL_PAYMENT_OPTIONS = {
    pix: [
        {
            value: "pix_static",
            label: "Pix por chave ou QR Code fixo"
        },
        {
            value: "pix_dynamic",
            label: "Pix com QR Code dinâmico"
        }
    ],

    voucher: [
        {
            value: "food_voucher",
            label: "Vale-alimentação"
        },
        {
            value: "meal_voucher",
            label: "Vale-refeição"
        },
        {
            value: "gift_voucher",
            label: "Vale-presente"
        }
    ]
}

export default function PaymentForm({
    storeId,
    totalInCents,
    saleType,
    verified,
    initialPayments = [],
    onReview,
    onCancel
}) {
    const terminalRequest = useSettingsData(
        settingsApi.getPaymentTerminals,
        storeId
    )

    const terminals = (terminalRequest.data || []).filter(
        terminal =>
            terminal.active === true &&
            terminal.processingMode === "manual" &&
            Array.isArray(terminal.supportedMethods)
    )

    const [payments, setPayments] = useState(
        () => initialPayments.map(item => ({ ...item }))
    )

    const [method, setMethod] = useState("cash")

    const [fiscalPaymentType, setFiscalPaymentType] =
        useState("")

    const fiscalOptions = saleType === "fiscal"
        ? FISCAL_PAYMENT_OPTIONS[method] || []
        : []
    const [pixSource, setPixSource] = useState("direct")
    const [terminalId, setTerminalId] = useState("")
    const [installments, setInstallments] = useState("1")

    const initialPaid = initialPayments.reduce(
        (sum, item) => sum + item.amountInCents,
        0
    )

    const [amount, setAmount] = useState(
        inputMoney(Math.max(0, totalInCents - initialPaid))
    )

    // null significa pagamento com valor exato.
    // Um valor informado manualmente representa
    // o dinheiro entregue pelo cliente.

    const [cashReceived, setCashReceived] =
        useState(null)

    const [error, setError] = useState("")
    const [reviewing, setReviewing] = useState(false)

    const validTotal =
        Number.isSafeInteger(totalInCents) &&
        totalInCents >= 0

    const paid = payments.reduce(
        (sum, payment) => sum + payment.amountInCents,
        0
    )

    const totalChange = payments.reduce(
        (sum, payment) => sum + payment.changeInCents,
        0
    )

    const remaining = totalInCents - paid

    const needsTerminal =
        method !== "cash" &&
        !(method === "pix" && pixSource === "direct")

    const compatibleTerminals = terminals.filter(
        terminal => terminal.supportedMethods.includes(method)
    )

    const selectedTerminal = compatibleTerminals.find(
        terminal => String(terminal._id) === terminalId
    )

    const terminalReady =
        !terminalRequest.loading &&
        !terminalRequest.error

    const amountInCents = parseMoney(amount)

    const receivedInCents =
        method === "cash"

            ? parseMoney(cashReceived ?? amount)

            : amountInCents

    const currentChange =
        method === "cash" &&
        amountInCents !== null &&
        receivedInCents !== null

            ? Math.max(
                0,
                receivedInCents - amountInCents
            )

            : 0

    const invalidPaymentAmount =
        amountInCents === null ||
        amountInCents <= 0 ||
        amountInCents > remaining

    const invalidCashReceived =
        method === "cash" &&
        (
            receivedInCents === null ||
            receivedInCents < amountInCents
        )

    // =====================================
    // ALTERAR FORMA DE PAGAMENTO
    // =====================================

    function changeMethod(nextMethod) {
        setMethod(nextMethod)
        setCashReceived(null)
        setFiscalPaymentType("")
        setAmount(inputMoney(Math.max(0, remaining)))
        setTerminalId("")
        setInstallments("1")
        setError("")
    }

    function changeAmount(value) {
        if (/^\d*(?:[.,]\d{0,2})?$/.test(value)) {
            setAmount(value)
            setError("")
        }
    }

    // =====================================
    // ADICIONAR PAGAMENTO
    // =====================================

    function addPayment(event) {
        event.preventDefault()

        if (!verified || !validTotal || remaining <= 0) {
            return
        }

        setError("")

        if (payments.length >= 20) {
            setError("Limite de 20 pagamentos por venda.")
            return
        }

        if (amountInCents === null || amountInCents <= 0) {
            setError("Informe um valor de pagamento válido.")
            return
        }

        if (amountInCents > remaining) {
            setError(
                "O valor do pagamento não pode ultrapassar " +
                "o saldo restante da compra."
            )
            return
        }

        if (invalidCashReceived) {
            setError(
                "O dinheiro entregue deve ser igual ou " +
                "superior ao valor a pagar."
            )
            return
        }

        if (
            needsTerminal &&
            (!terminalReady || !selectedTerminal)
        ) {
            setError("Selecione uma maquininha compatível.")
            return
        }

        const creditInstallments =
            method === "credit" ? Number(installments) : null

        if (
            method === "credit" &&
            (
                !Number.isSafeInteger(creditInstallments) ||
                creditInstallments < 1 ||
                creditInstallments > 24 ||
                creditInstallments > amountInCents
            )
        ) {
            setError("Quantidade de parcelas inválida.")
            return
        }

        if (
            fiscalOptions.length > 0 &&

            !fiscalOptions.some(
                option => option.value === fiscalPaymentType
            )
        ) {
            setError("Selecione o tipo fiscal do pagamento.")
            return
        }

        const applied = amountInCents

        const nextPayment = {
            method,

            amountInCents: applied,

            receivedInCents,

            changeInCents:
                method === "cash" ? currentChange : 0,

            terminalId:
                needsTerminal ? String(selectedTerminal._id) : null,

            terminalName:
                needsTerminal ? selectedTerminal.name : null,

            installments: creditInstallments,

            pixSource: method === "pix" ? pixSource : null,

            ...(fiscalOptions.length > 0
                ? { fiscalPaymentType }
                : {}),

            processingMode: "manual"
        }

        setPayments(current => [...current, nextPayment])
        setAmount(inputMoney(remaining - applied))
        setCashReceived(null)
    }

    // =====================================
    // REMOVER PAGAMENTO
    // =====================================

    function removePayment(index) {
        const next = payments.filter(
            (_, position) => position !== index
        )

        const nextPaid = next.reduce(
            (sum, payment) => sum + payment.amountInCents,
            0
        )

        setPayments(next)
        setAmount(inputMoney(totalInCents - nextPaid))
        setCashReceived(null)
        setError("")
    }

    // =====================================
    // VALIDAR COMPOSIÇÃO DOS PAGAMENTOS
    // =====================================

    function validatePayments() {
        if (!verified) {
            throw new Error("A sessão de caixa não foi confirmada.")
        }

        if (
            !validTotal ||
            paid !== totalInCents ||
            (totalInCents > 0 && !payments.length)
        ) {
            throw new Error("O total dos pagamentos deve ser igual ao total da venda.")
        }

        for (const payment of payments) {
            const options = saleType === "fiscal"
                ? FISCAL_PAYMENT_OPTIONS[payment.method]
                : null

            if (
                options &&

                !options.some(
                    option =>
                        option.value === payment.fiscalPaymentType
                )
            ) {
                throw new Error(
                    "Remova e adicione novamente o pagamento " +
                    "para informar sua classificação fiscal."
                )
            }

            const {
                amountInCents: value,
                receivedInCents,
                changeInCents
            } = payment

            if (
                !Number.isSafeInteger(value) ||
                value <= 0 ||
                !Number.isSafeInteger(receivedInCents) ||
                !Number.isSafeInteger(changeInCents) ||
                changeInCents < 0 ||
                receivedInCents - changeInCents !== value ||
                (payment.method !== "cash" && changeInCents !== 0)
            ) {
                throw new Error("Existe um pagamento inválido.")
            }

            if (payment.terminalId) {
                const terminal = terminals.find(
                    item => String(item._id) === payment.terminalId
                )

                if (
                    !terminalReady ||
                    !terminal ||
                    !terminal.supportedMethods.includes(payment.method)
                ) {
                    throw new Error(
                        "Uma das maquininhas selecionadas não está mais disponível."
                    )
                }
            }
        }
    }

    function prepareReview() {
        setError("")

        try {
            validatePayments()
            setReviewing(true)
        } catch (error) {
            setError(error.message)
        }
    }

    function confirmReview() {
        setError("")

        try {
            validatePayments()

            onReview({
                totalInCents,
                payments: payments.map(item => ({ ...item })),
                changeInCents: totalChange,
                saleType
            })

        } catch (error) {
            setError(error.message)
        }
    }

    // =====================================
    // LISTA DE PAGAMENTOS
    // =====================================

    function renderPayments() {
        return (
            <div className="payment-form__payments">

                <h3>Pagamentos adicionados</h3>

                {payments.length === 0 && (
                    <p className="payment-form__hint">
                        Nenhum pagamento adicionado.
                    </p>
                )}

                {payments.map((payment, index) => (
                    <article
                        key={index}
                        className="payment-form__payment-row"
                    >
                        <div>
                            <strong>
                                {METHODS.find(
                                    item => item.id === payment.method
                                )?.label}
                            </strong>

                            {payment.fiscalPaymentType && (
                                <small>
                                    {FISCAL_PAYMENT_OPTIONS[
                                        payment.method
                                    ]?.find(
                                        option =>
                                            option.value ===
                                            payment.fiscalPaymentType
                                    )?.label}
                                </small>
                            )}

                            {payment.terminalName && (
                                <small>{payment.terminalName}</small>
                            )}

                            {payment.method === "credit" && (
                                <small>
                                    {payment.installments}x
                                </small>
                            )}

                            {payment.method === "pix" &&
                                payment.pixSource === "direct" && (
                                    <small>Pix direto na conta</small>
                                )}

                            {payment.method === "cash" && (
                                <small>
                                    Entregue: {money(payment.receivedInCents)}
                                    {" · "}
                                    Troco: {money(payment.changeInCents)}
                                </small>
                            )}
                        </div>

                        <strong>
                            {money(payment.amountInCents)}
                        </strong>

                        {!reviewing && (
                            <button
                                type="button"
                                className="payment-form__remove"
                                onClick={() => removePayment(index)}
                            >
                                Remover
                            </button>
                        )}
                    </article>
                ))}
            </div>
        )
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <div className="payment-form">

            <div className="payment-form__body">

                <div className="payment-form__total-banner">

                    <div>
                        <span>Total da compra</span>

                        <strong>
                            {validTotal ? money(totalInCents) : "—"}
                        </strong>
                    </div>

                    <small>
                        {saleType === "fiscal"
                            ? "Venda com nota fiscal"
                            : "Pedido"}
                    </small>

                </div>

                <p className="payment-form__notice">
                    Ambiente de desenvolvimento. Não receba dinheiro
                    nem efetue cobranças reais neste teste.
                </p>

                {!verified && (
                    <p className="payment-form__error" role="alert">
                        Não foi possível confirmar a sessão de caixa.
                    </p>
                )}

                {!reviewing && (

                    <form
                        className="payment-form__entry"
                        onSubmit={addPayment}
                    >
                        <h3>Forma de pagamento</h3>

                        <div className="payment-form__methods">

                            {METHODS.map(item => (
                                <button
                                    key={item.id}
                                    type="button"
                                    aria-pressed={method === item.id}
                                    className={
                                        "payment-form__method" +
                                        (method === item.id
                                            ? " payment-form__method--active"
                                            : "")
                                    }
                                    disabled={!verified || remaining <= 0}
                                    onClick={() => changeMethod(item.id)}
                                >
                                    <PaymentIcon type={item.icon} />
                                    {item.label}
                                </button>
                            ))}

                        </div>

                        <fieldset
                            className="payment-form__fields"
                            disabled={!verified || remaining <= 0}
                        >

                            {method === "pix" && (
                                <label>
                                    Recebimento do Pix

                                    <select
                                        value={pixSource}
                                        onChange={event => {
                                            setPixSource(event.target.value)
                                            setTerminalId("")
                                            setError("")
                                        }}
                                    >
                                        <option value="direct">
                                            Pix direto na conta
                                        </option>

                                        <option value="terminal">
                                            Pix pela maquininha
                                        </option>
                                    </select>
                                </label>
                            )}

                            {fiscalOptions.length > 0 && (
                                <label>
                                    Tipo fiscal do pagamento

                                    <select
                                        value={fiscalPaymentType}
                                        onChange={event => {
                                            setFiscalPaymentType(
                                                event.target.value
                                            )
                                            setError("")
                                        }}
                                    >
                                        <option value="">
                                            Selecione o tipo
                                        </option>

                                        {fiscalOptions.map(option => (
                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}

                            {needsTerminal && (
                                <>

                                    <label>
                                        Maquininha utilizada

                                        <select
                                            value={terminalId}
                                            disabled={!terminalReady}
                                            onChange={event => {
                                                setTerminalId(event.target.value)
                                                setError("")
                                            }}
                                        >
                                            <option value="">
                                                Selecione a maquininha
                                            </option>

                                            {compatibleTerminals.map(terminal => (
                                                <option
                                                    key={terminal._id}
                                                    value={String(terminal._id)}
                                                >
                                                    {terminal.name}
                                                    {" — "}
                                                    {terminal.operator}
                                                </option>
                                            ))}
                                        </select>

                                    </label>

                                    {terminalRequest.loading && (
                                        <p className="payment-form__hint">
                                            Carregando maquininhas...
                                        </p>
                                    )}

                                    {terminalRequest.error && (
                                        <div className="payment-form__error">

                                            <p>{terminalRequest.error}</p>

                                            <button
                                                type="button"
                                                className="pdv__secondary-button"
                                                onClick={terminalRequest.reload}
                                            >
                                                Tentar novamente
                                            </button>

                                        </div>
                                    )}

                                    {terminalReady &&
                                        compatibleTerminals.length === 0 && (
                                            <p className="payment-form__hint">
                                                Nenhuma maquininha ativa e compatível
                                                com este método.
                                            </p>
                                        )}

                                </>
                            )}

                            {method === "credit" && (
                                <label>
                                    Parcelamento

                                    <select
                                        value={installments}
                                        onChange={event =>
                                            setInstallments(event.target.value)
                                        }
                                    >
                                        {Array.from(
                                            { length: 24 },
                                            (_, index) => index + 1
                                        ).map(value => (
                                            <option key={value} value={value}>
                                                {value === 1
                                                    ? "1x — À vista"
                                                    : `${value}x`}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}

                            <label>
                                {method === "cash"
                                    ? "Valor a pagar em dinheiro (R$)"
                                    : "Valor do pagamento (R$)"}

                                <input
                                    type="text"
                                    inputMode="decimal"
                                    value={amount}
                                    placeholder="0,00"
                                    onChange={event =>
                                        changeAmount(event.target.value)
                                    }
                                />
                            </label>

                            {method === "cash" && (

                                <label>
                                    Valor entregue pelo cliente (R$)

                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        value={cashReceived ?? amount}
                                        placeholder="0,00"
                                        onChange={event => {
                                            const value = event.target.value

                                            if (
                                                /^\d*(?:[.,]\d{0,2})?$/
                                                    .test(value)
                                            ) {
                                                setCashReceived(value)
                                                setError("")
                                            }
                                        }}
                                    />
                                </label>

                            )}

                            <div className="payment-form__quick-values">

                                {method === "cash" &&
                                    [1000, 2000, 5000, 10000, 20000].map(value => (
                                        <button
                                            type="button"
                                            className="pdv__secondary-button"
                                            key={value}
                                            onClick={() =>
                                                setCashReceived(inputMoney(value))
                                            }
                                        >
                                            R$ {value / 100}
                                        </button>
                                    ))}

                                <button
                                    type="button"
                                    className="pdv__secondary-button"
                                    onClick={() => {
                                        if (method === "cash") {
                                            setCashReceived(null)
                                            setError("")
                                        } else {
                                            changeAmount(
                                                inputMoney(Math.max(0, remaining))
                                            )
                                        }
                                    }}
                                >
                                    Valor exato
                                </button>

                            </div>

                            {method === "cash" &&
                                !invalidPaymentAmount &&
                                !invalidCashReceived && (

                                <div className="payment-form__summary">
                                    <span>
                                        Saldo após este pagamento
                                    </span>

                                    <strong>
                                        {money(remaining - amountInCents)}
                                    </strong>
                                </div>

                            )}

                            {currentChange > 0 &&
                                !invalidPaymentAmount &&
                                !invalidCashReceived && (
                                <div className="payment-form__change">
                                    <span>Troco deste pagamento</span>
                                    <strong>{money(currentChange)}</strong>
                                </div>
                            )}

                            <button
                                type="submit"
                                className="pdv__primary-button payment-form__add"
                                disabled={
                                    !validTotal ||
                                    remaining <= 0 ||
                                    invalidPaymentAmount ||
                                    invalidCashReceived ||
                                    (needsTerminal && (
                                        !terminalReady ||
                                        !selectedTerminal
                                    ))
                                }
                            >
                                + Adicionar pagamento
                            </button>

                        </fieldset>

                    </form>

                )}

                {reviewing && (
                    <h3>Conferência dos pagamentos</h3>
                )}

                {renderPayments()}

            </div>

            {/* TOTAIS FIXOS NO RODAPÉ */}

            <footer className="payment-form__footer">

                {error && (
                    <p className="payment-form__error" role="alert">
                        {error}
                    </p>
                )}

                <div className="payment-form__summary">
                    <span>Total dos pagamentos</span>
                    <strong>{money(paid)}</strong>
                </div>

                <div className="payment-form__summary payment-form__summary--change">
                    <span>Troco total</span>
                    <strong>{money(totalChange)}</strong>
                </div>

                <div className="payment-form__remaining">
                    <span>Falta pagar</span>
                    <strong>{money(remaining)}</strong>
                </div>

                <div className="confirmation__actions">

                    <button
                        type="button"
                        className="confirmation__cancel"
                        onClick={() => {
                            if (reviewing) {
                                setReviewing(false)
                                setError("")
                            } else {
                                onCancel()
                            }
                        }}
                    >
                        {reviewing ? "Voltar" : "Cancelar"}
                    </button>

                    <button
                        type="button"
                        className="confirmation__submit"
                        disabled={
                            !verified ||
                            !validTotal ||
                            remaining !== 0
                        }
                        onClick={
                            reviewing ? confirmReview : prepareReview
                        }
                    >
                        {reviewing
                            ? "Concluir conferência"
                            : "Conferir pagamentos"}
                    </button>

                </div>

            </footer>

        </div>
    )
}
