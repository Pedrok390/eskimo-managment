
import {
    useRef,
    useState
} from "react"

import settingsApi from "../../utils/settingsApi"

import {
    useSettingsData,
    useSettingsMutation
} from "../../utils/useSettingsRequest"

// =====================================
// MODALIDADES
// =====================================

const METHODS = [
    { value: "pix", label: "Pix" },
    { value: "debit", label: "Débito" },
    { value: "credit", label: "Crédito" },
    { value: "voucher", label: "Voucher" }
]

function methodLabel(value) {

    return METHODS.find(
        method => method.value === value
    )?.label || value
}

// =====================================
// FORMULÁRIO DE MAQUININHA
// =====================================

function TerminalForm({
    terminal,
    busy,
    onSave,
    onCancel
}) {

    const [name, setName] = useState(
        terminal?.name || ""
    )

    const [operator, setOperator] = useState(
        terminal?.operator || ""
    )

    const [serialNumber, setSerialNumber] = useState(
        terminal?.serialNumber || ""
    )

    const [supportedMethods, setSupportedMethods] =
        useState(
            terminal?.supportedMethods ||
            ["debit", "credit"]
        )

    const [active, setActive] = useState(
        terminal?.active ?? true
    )

    const [feesEnabled, setFeesEnabled] = useState(
        terminal?.feeSettings?.enabled ?? false
    )

    const [rules, setRules] = useState(() =>
        (terminal?.feeSettings?.rules || []).map(
            (rule, index) => ({
                id: index,
                method: rule.method,
                installments: String(
                    rule.installments ?? 1
                ),
                percentage: String(rule.percentage)
            })
        )
    )

    const nextRuleId = useRef(rules.length)

    const [error, setError] = useState("")

    // =====================================
    // ALTERAR MODALIDADES
    // =====================================

    function toggleMethod(method) {

        if (busy) return

        if (supportedMethods.includes(method)) {

            const hasRules = rules.some(
                rule => rule.method === method
            )

            if (
                hasRules &&
                !window.confirm(
                    "Remover também as taxas desta modalidade?"
                )
            ) {
                return
            }

            setSupportedMethods(current =>
                current.filter(value => value !== method)
            )

            setRules(current =>
                current.filter(rule => rule.method !== method)
            )

        } else {

            setSupportedMethods(current =>
                [...current, method]
            )
        }

        setError("")
    }

    // =====================================
    // GERENCIAR TAXAS
    // =====================================

    function addRule() {

        if (
            busy ||
            supportedMethods.length === 0 ||
            rules.length >= 27
        ) {
            return
        }

        setRules(current => [

            ...current,

            {
                id: nextRuleId.current++,
                method: supportedMethods[0],
                installments: "1",
                percentage: ""
            }

        ])

        setError("")
    }

    function updateRule(id, field, value) {

        setRules(current =>
            current.map(rule => {

                if (rule.id !== id) {
                    return rule
                }

                if (field === "method") {
                    return {
                        ...rule,
                        method: value,
                        installments: "1"
                    }
                }

                return {
                    ...rule,
                    [field]: value
                }
            })
        )

        setError("")
    }

    function removeRule(id) {

        setRules(current =>
            current.filter(rule => rule.id !== id)
        )

        setError("")
    }

    // =====================================
    // VALIDAR TAXAS
    // =====================================

    function normalizeRules() {

        const registered = new Set()

        return rules.map(rule => {

            if (!supportedMethods.includes(rule.method)) {
                throw new Error(
                    "Existe uma taxa de modalidade não habilitada."
                )
            }

            const raw = rule.percentage.trim()

            if (
                !/^\d+(?:[.,]\d{1,2})?$/.test(raw)
            ) {
                throw new Error(
                    "Informe taxas com até duas casas decimais."
                )
            }

            const percentage = Number(
                raw.replace(",", ".")
            )

            if (
                !Number.isFinite(percentage) ||
                percentage < 0 ||
                percentage > 100
            ) {
                throw new Error(
                    "As taxas devem estar entre 0% e 100%."
                )
            }

            const installments =
                rule.method === "credit"
                    ? Number(rule.installments)
                    : null

            if (
                rule.method === "credit" &&
                (
                    !Number.isSafeInteger(installments) ||
                    installments < 1 ||
                    installments > 24
                )
            ) {
                throw new Error(
                    "Informe entre 1 e 24 parcelas."
                )
            }

            const key =
                `${rule.method}:${installments ?? 0}`

            if (registered.has(key)) {

                throw new Error(
                    "Existem taxas duplicadas para a mesma modalidade e parcelamento."
                )
            }

            registered.add(key)

            return {
                method: rule.method,
                installments,
                percentage
            }
        })
    }

    // =====================================
    // SALVAR
    // =====================================

    async function handleSubmit(event) {

        event.preventDefault()

        if (busy) return

        setError("")

        if (!name.trim() || !operator.trim()) {

            setError(
                "Informe o nome e a operadora da maquininha."
            )

            return
        }

        if (supportedMethods.length === 0) {

            setError(
                "Selecione pelo menos uma modalidade."
            )

            return
        }

        let normalizedRules

        try {

            normalizedRules = normalizeRules()

        } catch (error) {

            setError(error.message)
            return
        }

        if (
            terminal?.active &&
            !active &&
            !window.confirm(
                "Deseja desativar esta maquininha? O histórico será preservado."
            )
        ) {
            return
        }

        await onSave({

            name: name.trim(),

            operator: operator.trim(),

            serialNumber:
                serialNumber.trim() || null,

            supportedMethods,

            active,

            feeSettings: {
                enabled: feesEnabled,
                rules: normalizedRules
            }
        })
    }

    return (

        <form
            className="settings__card equipment__form"
            onSubmit={handleSubmit}
        >

            <h2>
                {terminal
                    ? "Editar maquininha"
                    : "Nova maquininha"}
            </h2>

            <div className="equipment__fields">

                <label>

                    Nome de identificação

                    <input
                        required
                        type="text"
                        maxLength={80}
                        value={name}
                        disabled={busy}
                        placeholder="Ex.: Maquininha 01"
                        onChange={event =>
                            setName(event.target.value)
                        }
                    />

                </label>

                <label>

                    Operadora

                    <input
                        required
                        type="text"
                        maxLength={80}
                        value={operator}
                        disabled={busy}
                        placeholder="Ex.: Mercado Pago"
                        onChange={event =>
                            setOperator(event.target.value)
                        }
                    />

                </label>

                <label>

                    Número de série

                    <input
                        type="text"
                        maxLength={100}
                        value={serialNumber}
                        disabled={busy}
                        placeholder="Opcional"
                        onChange={event =>
                            setSerialNumber(event.target.value)
                        }
                    />

                </label>

                <label>

                    Processamento

                    <input
                        readOnly
                        value={
                            terminal?.processingMode === "integrated"
                                ? "Integrado"
                                : "Manual"
                        }
                    />

                </label>

            </div>

            <div className="settings__divider" />

            {/* MODALIDADES */}

            <h3>Modalidades aceitas</h3>

            <div className="equipment__checkbox-grid">

                {METHODS.map(method => (

                    <label
                        key={method.value}
                        className="equipment__checkbox"
                    >

                        <input
                            type="checkbox"
                            disabled={busy}
                            checked={
                                supportedMethods.includes(
                                    method.value
                                )
                            }
                            onChange={() =>
                                toggleMethod(method.value)
                            }
                        />

                        {method.label}

                    </label>

                ))}

            </div>

            <div className="settings__divider" />

            {/* TAXAS */}

            <h3>Taxas de transação</h3>

            <label className="equipment__checkbox">

                <input
                    type="checkbox"
                    checked={feesEnabled}
                    disabled={busy}
                    onChange={event =>
                        setFeesEnabled(event.target.checked)
                    }
                />

                Utilizar taxas nos relatórios financeiros

            </label>

            <p className="equipment__hint">

                As taxas serão utilizadas no cálculo
                financeiro, sem reduzir os valores brutos
                da conferência de caixa.

            </p>

            {(feesEnabled || rules.length > 0) && (

                <>

                    {!feesEnabled && (

                        <p className="equipment__hint">
                            As taxas cadastradas estão
                            desabilitadas, mas serão preservadas.
                        </p>

                    )}

                    {rules.length > 0 && (

                        <div className="equipment__table-wrapper">

                            <table className="equipment__table">

                                <thead>

                                    <tr>
                                        <th>Modalidade</th>
                                        <th>Parcelas</th>
                                        <th>Taxa (%)</th>
                                        <th>Ação</th>
                                    </tr>

                                </thead>

                                <tbody>

                                    {rules.map(rule => (

                                        <tr key={rule.id}>

                                            <td>

                                                <select
                                                    aria-label="Modalidade da taxa"
                                                    value={rule.method}
                                                    disabled={busy}
                                                    onChange={event =>
                                                        updateRule(
                                                            rule.id,
                                                            "method",
                                                            event.target.value
                                                        )
                                                    }
                                                >

                                                    {supportedMethods.map(
                                                        method => (

                                                            <option
                                                                key={method}
                                                                value={method}
                                                            >
                                                                {methodLabel(method)}
                                                            </option>

                                                        )
                                                    )}

                                                </select>

                                            </td>

                                            <td>

                                                {rule.method === "credit" ? (

                                                    <select
                                                        aria-label="Quantidade de parcelas"
                                                        value={rule.installments}
                                                        disabled={busy}
                                                        onChange={event =>
                                                            updateRule(
                                                                rule.id,
                                                                "installments",
                                                                event.target.value
                                                            )
                                                        }
                                                    >

                                                        {Array.from(
                                                            { length: 24 },
                                                            (_, index) => (

                                                                <option
                                                                    key={index + 1}
                                                                    value={index + 1}
                                                                >
                                                                    {index + 1}x
                                                                </option>

                                                            )
                                                        )}

                                                    </select>

                                                ) : "—"}

                                            </td>

                                            <td>

                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    aria-label="Taxa percentual"
                                                    placeholder="0,00"
                                                    value={rule.percentage}
                                                    disabled={busy}
                                                    onChange={event =>
                                                        updateRule(
                                                            rule.id,
                                                            "percentage",
                                                            event.target.value
                                                        )
                                                    }
                                                />

                                            </td>

                                            <td>

                                                <button
                                                    type="button"
                                                    className="equipment__remove"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        removeRule(rule.id)
                                                    }
                                                >
                                                    Remover
                                                </button>

                                            </td>

                                        </tr>

                                    ))}

                                </tbody>

                            </table>

                        </div>

                    )}

                    <button
                        type="button"
                        className="settings__button-secondary equipment__add-rule"
                        disabled={
                            busy ||
                            !supportedMethods.length ||
                            rules.length >= 27
                        }
                        onClick={addRule}
                    >
                        + Adicionar taxa
                    </button>

                </>

            )}

            <div className="settings__divider" />

            {/* STATUS */}

            <label className="equipment__checkbox">

                <input
                    type="checkbox"
                    checked={active}
                    disabled={busy}
                    onChange={event =>
                        setActive(event.target.checked)
                    }
                />

                Maquininha ativa

            </label>

            {error && (

                <p className="settings__error" role="alert">
                    {error}
                </p>

            )}

            <footer className="settings__actions">

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={busy}
                    onClick={onCancel}
                >
                    Cancelar
                </button>

                <button
                    type="submit"
                    className="settings__button"
                    disabled={busy}
                >
                    {busy
                        ? "Salvando..."
                        : "Salvar maquininha"}
                </button>

            </footer>

        </form>

    )
}

// =====================================
// PÁGINA DE MAQUININHAS
// =====================================

export default function PaymentTerminals({
    store,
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
        settingsApi.getPaymentTerminals,
        store._id
    )

    // null: nenhum formulário aberto.
    // new: novo cadastro.
    // edit: edição de um equipamento.

    const [editor, setEditor] = useState(null)

    const mutation = useSettingsMutation(onBusyChange)

    const terminals = data || []

    const disabled = busy || mutation.saving

    function openEditor(terminal = null) {

        if (disabled) return

        mutation.clearMessages()

        setEditor(
            terminal
                ? {
                    mode: "edit",
                    terminal
                }
                : {
                    mode: "new",
                    terminal: null
                }
        )
    }

    // =====================================
    // CADASTRAR OU ATUALIZAR
    // =====================================

    async function handleSave(payload) {

        if (disabled || !editor) return

        await mutation.run(async () => {

            const saved =
                editor.mode === "edit"

                    ? await settingsApi.updatePaymentTerminal(
                        store._id,
                        editor.terminal._id,
                        payload
                    )

                    : await settingsApi.createPaymentTerminal(
                        store._id,
                        payload
                    )

            if (
                !saved?._id ||
                String(saved.store) !== store._id ||
                (
                    editor.mode === "edit" &&
                    saved._id !== editor.terminal._id
                )
            ) {
                throw new Error(
                    "Não foi possível confirmar os dados salvos. Atualize a lista."
                )
            }

            setData(current => {

                const items = current || []

                const exists = items.some(
                    item => item._id === saved._id
                )

                const updated = exists

                    ? items.map(item =>
                        item._id === saved._id
                            ? saved
                            : item
                    )

                    : [...items, saved]

                return updated.sort((a, b) =>
                    Number(b.active) -
                    Number(a.active) ||
                    a.name.localeCompare(b.name, "pt-BR")
                )
            })

            setEditor(null)

        }, "Maquininha salva com sucesso.")
    }

    if (loading) {

        return (

            <p className="settings__notice">
                Carregando maquininhas...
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

    return (

        <div className="equipment">

            <header className="equipment__header">

                <div>

                    <h2>Maquininhas</h2>

                    <p>
                        Gerencie os equipamentos
                        de recebimento da unidade.
                    </p>

                </div>

                <button
                    type="button"
                    className="settings__button"
                    disabled={disabled || Boolean(editor)}
                    onClick={() => openEditor()}
                >
                    + Nova maquininha
                </button>

            </header>

            {mutation.error && (

                <p className="settings__error" role="alert">
                    {mutation.error}
                </p>

            )}

            {mutation.success && (

                <p className="settings__success" role="status">
                    {mutation.success}
                </p>

            )}

            {editor && (

                <TerminalForm
                    key={editor.terminal?._id || "new"}
                    terminal={editor.terminal}
                    busy={disabled}
                    onSave={handleSave}
                    onCancel={() => setEditor(null)}
                />

            )}

            {terminals.length === 0 && !editor && (

                <p className="settings__notice">
                    Nenhuma maquininha cadastrada.
                </p>

            )}

            <div className="equipment__machines">

                {terminals.map(terminal => (

                    <article
                        className="settings__card equipment__machine"
                        key={terminal._id}
                    >

                        <div className="equipment__machine-header">

                            <div>

                                <h3>
                                    {terminal.name}
                                </h3>

                                <p>
                                    {terminal.operator}
                                </p>

                            </div>

                            <span className={
                                terminal.active
                                    ? "equipment__active"
                                    : "equipment__inactive"
                            }>
                                {terminal.active
                                    ? "Ativa"
                                    : "Inativa"}
                            </span>

                        </div>

                        {terminal.serialNumber && (

                            <p className="equipment__hint">
                                Série: {terminal.serialNumber}
                            </p>

                        )}

                        <div className="equipment__method-list">

                            {(terminal.supportedMethods || []).map(
                                method => (

                                    <span
                                        key={method}
                                        className="equipment__method"
                                    >
                                        {methodLabel(method)}
                                    </span>

                                )
                            )}

                        </div>

                        <div className="equipment__machine-footer">

                            <span className="equipment__hint">

                                {terminal.processingMode === "integrated"
                                    ? "Integrada"
                                    : "Manual"}

                                {" · "}

                                {terminal.feeSettings?.enabled
                                    ? "Taxas habilitadas"
                                    : "Taxas desabilitadas"}

                            </span>

                            <button
                                type="button"
                                className="settings__button-secondary"
                                disabled={disabled || Boolean(editor)}
                                onClick={() =>
                                    openEditor(terminal)
                                }
                            >
                                Editar
                            </button>

                        </div>

                    </article>

                ))}

            </div>

        </div>

    )
}
