
import {
    useEffect,
    useRef,
    useState
} from "react"

import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { FiPrinter } from "react-icons/fi"

import cashClosingApi from
    "../../../../utils/cashClosingApi"

import receiptStyles from
    "../../../../blocks/cash.css?inline"

// =====================================
// CONFIGURAÇÕES
// =====================================

const METHOD_LABELS = {
    cash: "Dinheiro",
    pix: "Pix",
    credit: "Crédito",
    debit: "Débito",
    voucher: "Voucher"
}

const BANKNOTES = [
    20000, 10000, 5000, 2000,
    1000, 500, 200
]

const COINS = [
    100, 50, 25, 10, 5, 1
]

// =====================================
// FORMATAÇÃO
// =====================================

function money(cents) {
    return Number.isSafeInteger(cents)
        ? (cents / 100).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        })
        : "—"
}

function dateTime(value) {
    const date = new Date(value)

    return value && Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })
        : "Não disponível"
}

function shortId(value) {
    return String(value || "")
        .slice(-8)
        .toUpperCase()
}

function nonnegative(value) {
    return (
        Number.isSafeInteger(value) &&
        value >= 0
    )
}

// =====================================
// VALIDAR CONFERÊNCIA FINANCEIRA
// =====================================

function validateSnapshot(closing) {
    const snapshot = closing?.financialSnapshot

    const cash = snapshot?.cash
    const sales = snapshot?.sales
    const electronic = snapshot?.electronic

    if (!cash || !sales || !electronic) {
        return false
    }

    if (
        ![
            cash.openingCashInCents,
            cash.cashSalesInCents,
            cash.cashRefundsInCents,
            cash.suppliesInCents,
            cash.withdrawalsInCents,
            sales.totalSales,
            sales.cancelledSales,
            sales.validSales,
            sales.grossInCents,
            sales.refundedInCents,
            sales.netInCents,
            electronic.grossInCents,
            electronic.refundedInCents,
            electronic.netInCents
        ].every(nonnegative)
    ) {
        return false
    }

    const expectedCash =
        cash.openingCashInCents +
        cash.cashSalesInCents -
        cash.cashRefundsInCents +
        cash.suppliesInCents -
        cash.withdrawalsInCents

    return (
        Number.isSafeInteger(expectedCash) &&

        expectedCash ===
            cash.expectedCashInCents &&

        expectedCash ===
            closing.cash.expectedInCents &&

        electronic.netInCents ===
            closing.electronic.expectedInCents &&

        electronic.grossInCents -
            electronic.refundedInCents ===
            electronic.netInCents &&

        sales.grossInCents ===
            cash.cashSalesInCents +
            electronic.grossInCents &&

        sales.refundedInCents ===
            cash.cashRefundsInCents +
            electronic.refundedInCents &&

        sales.grossInCents -
            sales.refundedInCents ===
            sales.netInCents &&

        sales.validSales +
            sales.cancelledSales ===
            sales.totalSales
    )
}

// =====================================
// COMPONENTES DO COMPROVANTE
// =====================================

function ReceiptLine({
    label,
    value,
    strong = false
}) {
    return (
        <div className={
            "cash-receipt__line" +
            (strong ? " cash-receipt__line--strong" : "")
        }>
            <span>{label}</span>
            <span>{value}</span>
        </div>
    )
}

function MoneyLine({
    label,
    value,
    strong = false
}) {
    return (
        <ReceiptLine
            label={label}
            value={money(value)}
            strong={strong}
        />
    )
}

function ReceiptSection({ title, children }) {
    return (
        <section className="cash-receipt__section">
            <h2>{title}</h2>
            {children}
        </section>
    )
}

// =====================================
// DENOMINAÇÕES
// =====================================

function DenominationList({
    title,
    values,
    denominations
}) {
    const records = values.map(value => ({
        value,

        quantity: denominations.find(
            item => item.value === value
        )?.quantity ?? 0
    }))

    const total = records.reduce(
        (sum, item) =>
            sum + item.value * item.quantity,
        0
    )

    const counted =
        records.filter(item => item.quantity > 0)

    return (
        <ReceiptSection title={title}>

            <table className="cash-receipt__table">

                <thead>
                    <tr>
                        <th>Valor</th>
                        <th>Qtd.</th>
                        <th>Subtotal</th>
                    </tr>
                </thead>

                <tbody>

                    {counted.map(item => (
                        <tr key={item.value}>

                            <td>{money(item.value)}</td>

                            <td>{item.quantity}</td>

                            <td>
                                {money(
                                    item.value * item.quantity
                                )}
                            </td>

                        </tr>
                    ))}

                </tbody>

            </table>

            {!counted.length && (
                <p>Nenhuma unidade contada.</p>
            )}

            <MoneyLine
                label={`Total em ${title.toLowerCase()}`}
                value={total}
                strong
            />

        </ReceiptSection>
    )
}

// =====================================
// MAQUININHAS
// =====================================

function TerminalReceipt({ terminal }) {
    return (
        <ReceiptSection
            title={
                terminal.terminalName ||
                "Pagamentos sem maquininha"
            }
        >

            <table className="
                cash-receipt__table
                cash-receipt__terminal-table
            ">

                <thead>
                    <tr>
                        <th>Forma</th>
                        <th>Esperado</th>
                        <th>Conferido</th>
                        <th>Dif.</th>
                    </tr>
                </thead>

                <tbody>

                    {terminal.methods.map(method => (
                        <tr key={method.method}>

                            <td>
                                {METHOD_LABELS[method.method] ||
                                    method.method}
                            </td>

                            <td>
                                {money(method.expectedInCents)}
                            </td>

                            <td>
                                {money(method.countedInCents)}
                            </td>

                            <td>
                                {money(method.differenceInCents)}
                            </td>

                        </tr>
                    ))}

                </tbody>

            </table>

            <MoneyLine
                label="Total esperado"
                value={terminal.expectedInCents}
            />

            <MoneyLine
                label="Total conferido"
                value={terminal.countedInCents}
            />

            <MoneyLine
                label="Diferença da maquininha"
                value={terminal.differenceInCents}
                strong
            />

        </ReceiptSection>
    )
}

// =====================================
// DOCUMENTO PARA IMPRESSÃO
// =====================================

function ReceiptDocument({
    closing,
    storeName,
    registerName,
    openedAt,
    reprint
}) {
    const snapshot = closing.financialSnapshot

    const cash = snapshot.cash
    const sales = snapshot.sales
    const electronic = snapshot.electronic

    const hasDifferences =
        closing.cash.differenceInCents !== 0 ||

        closing.electronic.terminals.some(
            terminal => terminal.methods.some(
                method =>
                    method.differenceInCents !== 0
            )
        )

    return (
        <article className="cash-receipt">

            <header className="cash-receipt__header">

                <h1>ESKIMÓ</h1>

                <p>
                    {storeName ||
                        `Unidade #${shortId(closing.storeId)}`}
                </p>

                <h2>FECHAMENTO DE CAIXA</h2>

                <strong>AMBIENTE DE TESTES</strong>

                {reprint && (
                    <strong>VIA REIMPRESSA</strong>
                )}

            </header>

            <ReceiptSection title="Identificação">

                <ReceiptLine
                    label="Terminal"
                    value={
                        registerName ||
                        `#${shortId(closing.cashRegisterId)}`
                    }
                />

                <ReceiptLine
                    label="Responsável"
                    value={
                        closing.closedBy?.name ||
                        "Operador registrado"
                    }
                />

                {openedAt && (
                    <ReceiptLine
                        label="Abertura"
                        value={dateTime(openedAt)}
                    />
                )}

                <ReceiptLine
                    label="Encerramento"
                    value={dateTime(closing.closedAt)}
                />

                <ReceiptLine
                    label="Modalidade"
                    value="Individual"
                />

                {reprint && (
                    <ReceiptLine
                        label="Reimpressão"
                        value={dateTime(new Date())}
                    />
                )}

                <div className="cash-receipt__identifier">
                    Sessão: {closing.cashSessionId}
                </div>

                <div className="cash-receipt__identifier">
                    Registro: {closing.closingId}
                </div>

            </ReceiptSection>

            {/* DINHEIRO */}

            <ReceiptSection title="Movimentações em dinheiro">

                <MoneyLine
                    label="Troco inicial"
                    value={cash.openingCashInCents}
                />

                <MoneyLine
                    label="Vendas em dinheiro"
                    value={cash.cashSalesInCents}
                />

                <MoneyLine
                    label="Estornos em dinheiro"
                    value={-cash.cashRefundsInCents}
                />

                <MoneyLine
                    label="Suprimentos"
                    value={cash.suppliesInCents}
                />

                <MoneyLine
                    label="Sangrias"
                    value={-cash.withdrawalsInCents}
                />

                <div className="cash-receipt__subtotal">

                    <MoneyLine
                        label="Saldo esperado"
                        value={closing.cash.expectedInCents}
                        strong
                    />

                    <MoneyLine
                        label="Dinheiro contado"
                        value={closing.cash.countedInCents}
                        strong
                    />

                    <MoneyLine
                        label="Diferença"
                        value={closing.cash.differenceInCents}
                        strong
                    />

                </div>

            </ReceiptSection>

            <DenominationList
                title="Cédulas"
                values={BANKNOTES}
                denominations={closing.cash.denominations}
            />

            <DenominationList
                title="Moedas"
                values={COINS}
                denominations={closing.cash.denominations}
            />

            {/* ELETRÔNICO */}

            <ReceiptSection title="Pagamentos eletrônicos">

                <MoneyLine
                    label="Total bruto"
                    value={electronic.grossInCents}
                />

                <MoneyLine
                    label="Estornos"
                    value={-electronic.refundedInCents}
                />

                <MoneyLine
                    label="Total esperado"
                    value={closing.electronic.expectedInCents}
                    strong
                />

                <MoneyLine
                    label="Total conferido"
                    value={closing.electronic.countedInCents}
                    strong
                />

                <MoneyLine
                    label="Diferença eletrônica"
                    value={closing.electronic.differenceInCents}
                    strong
                />

                <p>Valores sem desconto de taxas.</p>

                {!closing.electronic.terminals.length && (
                    <p>
                        Nenhum pagamento eletrônico registrado.
                    </p>
                )}

            </ReceiptSection>

            {closing.electronic.terminals.map(
                terminal => (

                    <TerminalReceipt
                        key={
                            terminal.terminalId ||
                            "without-terminal"
                        }
                        terminal={terminal}
                    />

                )
            )}

            {/* VENDAS */}

            <ReceiptSection title="Resumo de vendas">

                <ReceiptLine
                    label="Vendas realizadas"
                    value={sales.totalSales}
                />

                <ReceiptLine
                    label="Vendas canceladas"
                    value={sales.cancelledSales}
                />

                <ReceiptLine
                    label="Vendas válidas"
                    value={sales.validSales}
                />

                <MoneyLine
                    label="Total bruto"
                    value={sales.grossInCents}
                />

                <MoneyLine
                    label="Estornos"
                    value={-sales.refundedInCents}
                />

                <div className="cash-receipt__subtotal">

                    <MoneyLine
                        label="Total após estornos"
                        value={sales.netInCents}
                        strong
                    />

                </div>

            </ReceiptSection>

            {/* OBSERVAÇÕES */}

            <ReceiptSection title="Resultado da conferência">

                <p className="cash-receipt__result">

                    {hasDifferences
                        ? "FECHADO COM DIFERENÇAS"
                        : "FECHADO SEM DIFERENÇAS NOS VALORES CONFERIDOS"}

                </p>

                {closing.differenceReason && (
                    <>
                        <strong>Justificativa:</strong>

                        <p className="cash-receipt__notes">
                            {closing.differenceReason}
                        </p>
                    </>
                )}

                {closing.closingNotes && (
                    <>
                        <strong>Observações:</strong>

                        <p className="cash-receipt__notes">
                            {closing.closingNotes}
                        </p>
                    </>
                )}

                {Array.isArray(snapshot.warnings) &&
                    snapshot.warnings.map((warning, index) => (
                        <p key={index}>Aviso: {warning}</p>
                    ))}

            </ReceiptSection>

            <footer className="cash-receipt__footer">

                <div className="cash-receipt__signature">
                    Assinatura do responsável
                </div>

                <p>DOCUMENTO NÃO FISCAL</p>

                <p>Comprovante interno de fechamento</p>

            </footer>

        </article>
    )
}

// =====================================
// IMPRESSÃO E REIMPRESSÃO
// =====================================

export default function CashClosingReceipt({
    closing,
    storeName,
    registerName,
    history = false,
    disabled = false
}) {
    const [printing, setPrinting] =
        useState(false)

    const [error, setError] =
        useState("")

    const busyRef = useRef(false)
    const mountedRef = useRef(false)
    const frameRef = useRef(null)
    const rootRef = useRef(null)
    const controllerRef = useRef(null)

    function disposeFrame() {
        const root = rootRef.current
        const frame = frameRef.current

        rootRef.current = null
        frameRef.current = null

        root?.unmount()
        frame?.remove()
    }

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false

            controllerRef.current?.abort()

            const root = rootRef.current
            const frame = frameRef.current

            rootRef.current = null
            frameRef.current = null

            queueMicrotask(() => {
                root?.unmount()
                frame?.remove()
            })
        }
    }, [])

    async function handlePrint() {
        if (
            busyRef.current ||
            disabled ||
            !closing?.closingId
        ) {
            return
        }

        busyRef.current = true

        setPrinting(true)
        setError("")

        try {
            disposeFrame()

            const controller =
                new AbortController()

            controllerRef.current = controller

            let verifiedClosing
            let verifiedStoreName = storeName
            let verifiedRegisterName = registerName
            let openedAt = null

            // =====================================
            // REIMPRESSÃO PELO HISTÓRICO
            // =====================================

            if (history) {

                // Utilizar a API unificada
                // de fechamento de caixa.

                const details =
                    await cashClosingApi.history.getDetails(
                        closing.storeId,
                        closing.closingId,
                        controller.signal
                    )

                verifiedClosing = details.closing

                verifiedStoreName =
                    details.store.name

                verifiedRegisterName =
                    details.cashRegister.name

                openedAt =
                    details.cashSession.openedAt

            } else {

                // Impressão imediatamente após
                // o encerramento da sessão.

                verifiedClosing =
                    await cashClosingApi.getClosing(
                        {
                            storeId: closing.storeId,

                            cashRegisterId:
                                closing.cashRegisterId,

                            cashSessionId:
                                closing.cashSessionId
                        },
                        controller.signal
                    )
            }

            if (!mountedRef.current) return

            if (
                verifiedClosing.closingId !==
                    closing.closingId ||

                verifiedClosing.storeId !==
                    closing.storeId ||

                verifiedClosing.cashRegisterId !==
                    closing.cashRegisterId ||

                verifiedClosing.cashSessionId !==
                    closing.cashSessionId ||

                verifiedClosing.requestId !==
                    closing.requestId ||

                verifiedClosing.environment !== "test" ||

                verifiedClosing.status !== "closed" ||

                verifiedClosing.closingMode !== "individual" ||

                !validateSnapshot(verifiedClosing)
            ) {
                throw new Error(
                    "O registro financeiro do fechamento está inconsistente."
                )
            }

            // =====================================
            // DOCUMENTO ISOLADO DE IMPRESSÃO
            // =====================================

            const frame =
                document.createElement("iframe")

            frame.className =
                "cash-closing-print-frame"

            frame.title =
                "Impressão do fechamento de caixa"

            frame.tabIndex = -1

            frame.setAttribute(
                "aria-hidden",
                "true"
            )

            document.body.appendChild(frame)

            frameRef.current = frame

            const printDocument =
                frame.contentDocument

            const printWindow =
                frame.contentWindow

            if (
                !printDocument?.body ||
                !printDocument.head ||
                !printWindow
            ) {
                throw new Error(
                    "Não foi possível preparar a impressão."
                )
            }

            printDocument.title =
                "Fechamento de caixa - Eskimó"

            printDocument.documentElement.lang =
                "pt-BR"

            const style =
                printDocument.createElement("style")

            style.textContent = receiptStyles

            printDocument.head.appendChild(style)

            const container =
                printDocument.createElement("main")

            printDocument.body.appendChild(container)

            const root = createRoot(container)

            rootRef.current = root

            flushSync(() => {
                root.render(
                    <ReceiptDocument
                        closing={verifiedClosing}
                        storeName={verifiedStoreName}
                        registerName={verifiedRegisterName}
                        openedAt={openedAt}
                        reprint={history}
                    />
                )
            })

            printWindow.addEventListener(
                "afterprint",

                () => {
                    if (frameRef.current === frame) {
                        disposeFrame()
                    }
                },

                { once: true }
            )

            printWindow.focus()

            printWindow.print()

        } catch (error) {
            disposeFrame()

            if (mountedRef.current) {
                setError(
                    error.message ||
                    "Não foi possível imprimir o fechamento."
                )
            }

        } finally {
            busyRef.current = false

            if (mountedRef.current) {
                setPrinting(false)
            }
        }
    }

    return (
        <div className="cash-receipt-action">

            {error && (
                <p
                    className="cash-closing__error"
                    role="alert"
                >
                    {error}
                </p>
            )}

            <button
                type="button"
                className="cash-closing__secondary"
                disabled={printing || disabled}
                onClick={handlePrint}
            >

                <FiPrinter aria-hidden="true" />

                {printing
                    ? "Preparando comprovante..."
                    : history
                        ? "Reimprimir comprovante"
                        : "Imprimir comprovante"}

            </button>

        </div>
    )
}
