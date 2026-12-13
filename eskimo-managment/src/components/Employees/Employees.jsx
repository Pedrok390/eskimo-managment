
import {
    useContext,
    useState
} from "react"

import { Navigate } from "react-router-dom"

import {
    FiUserPlus,
    FiUsers,
    FiUserCheck,
    FiUserX,
    FiClock,
    FiSearch,
    FiRefreshCw,
    FiMail,

    FiEdit2

} from "react-icons/fi"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import Popup from "../Popup/Popup"

import Confirmation from
    "../Popup/components/Confirmation/Confirmation"

import api from "../../utils/api"

import {
    useSettingsData,
    useSettingsMutation
} from "../../utils/useSettingsRequest"

import {
    getEmployeeStatus,
    filterEmployees,
    summarizeEmployees,
    validateEmployeeList
} from "../../utils/employeeView"

async function loadEmployees(storeId, signal) {
    const data = await api.getEmployees(storeId, signal)

    return validateEmployeeList(data, storeId)
}

const FILTERS = [
    ["all", "Todas as situacoes"],
    ["active", "Ativos"],
    ["pending", "Aguardando troca de senha"],
    ["sending", "Enviando convite"],
    ["failed", "Falha no envio"],

    ["expired", "Convite expirado"],

    ["blocked", "Credencial bloqueada"],
    ["inactive", "Inativos"]
]

function Metric({ icon: Icon, label, value, tone }) {
    return (
        <div className="employees__metric">
            <div className={"employees__metric-icon employees__metric-icon--" + tone}>
                <Icon aria-hidden="true" />
            </div>

            <div>
                <span>{label}</span>
                <strong>{value}</strong>
            </div>
        </div>
    )
}

function EmployeeWorkspace({ store }) {
    const [search, setSearch] = useState("")
    const [status, setStatus] = useState("all")
    const [dialog, setDialog] = useState(null)
    const [name, setName] = useState("")
    const [email, setEmail] = useState("")
    const [warning, setWarning] = useState("")

    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(loadEmployees, store._id)

    const mutation = useSettingsMutation()

    const employees = data || []
    const metrics = summarizeEmployees(employees)

    const filtered = filterEmployees(
        employees,
        search,
        status
    )

    function openDialog(nextDialog) {
        if (mutation.saving) return

        mutation.clearMessages()
        setWarning("")
        setName(

            nextDialog.type === "edit"
                ? nextDialog.employee.name
                : ""
        )

        setEmail(

            nextDialog.type === "edit"
                ? nextDialog.employee.email
                : ""
        )

        setDialog(nextDialog)
    }

    function closeDialog() {
        if (mutation.saving) return

        mutation.clearMessages()
        setDialog(null)
    }

    async function execute(action, invitation = false) {
        let response

        const completed = await mutation.run(async () => {
            response = await action()

            if (invitation) {
                if (
                    !response?.employee ||
                    (
                        typeof response.emailSent !== "boolean" &&

                        !(
                            response.emailChanged === false &&
                            response.emailSent === null
                        )
                    )
                ) {
                    throw new Error(
                        "Nao foi possivel confirmar o resultado. Atualize a lista."
                    )
                }

                validateEmployeeList(
                    [response.employee],
                    store._id
                )
            }

            return response
        })

        if (!completed) return

        if (invitation && response.emailSent === false) {
            setWarning(
                response.message ||
                "Conta registrada, mas o e-mail nao foi enviado."
            )
            mutation.clearMessages()
        }

        setDialog(null)
        setName("")
        setEmail("")
        reload()
    }

    function handleCreate(event) {
        event.preventDefault()

        if (mutation.saving) return

        const data = {

            name: name.trim(),

            email: email.trim().toLowerCase(),

            storeId: store._id
        }

        if (dialog?.type === "edit") {

            execute(

                () => api.updateEmployee(
                    dialog.employee._id,
                    data
                ),

                true
            )

            return
        }

        execute(
            () => api.createEmployee(data),
            true
        )
    }

    function handleConfirmation() {
        if (mutation.saving || !dialog?.employee) return

        const employee = dialog.employee

        if (dialog.type === "reset") {
            execute(() => api.resetEmployeePassword(
                employee._id,
                store._id
            ), true)

            return
        }

        execute(() => api.updateEmployeeAccess(
            employee._id,
            store._id,
            dialog.type === "enable"
        ))
    }

    const actionLabel = dialog?.type === "reset"
        ? "Enviar nova senha"
        : dialog?.type === "disable"
            ? "Desativar acesso"
            : "Ativar acesso"

    const confirmationMessage =
        dialog?.type === "reset"
            ? "Uma nova senha temporaria sera enviada por e-mail. As credenciais e sessoes anteriores serao invalidadas."
            : dialog?.type === "disable"
                ? "O funcionario perdera o acesso ao sistema. Seu historico de vendas sera preservado."
                : "O acesso deste funcionario sera reativado. Caso precise de uma nova senha, envie outro convite."

    return (
        <>
            <header className="settings__header employees__header">
                <div>
                    <h1>Funcion&aacute;rios</h1>

                    <p>
                        Gerencie os acessos da equipe
                        da unidade {store.name}.
                    </p>
                </div>

                <button
                    type="button"
                    className="settings__button employees__primary"
                    onClick={() => openDialog({ type: "create" })}
                    disabled={mutation.saving}
                >
                    <FiUserPlus aria-hidden="true" />
                    Cadastrar funcion&aacute;rio
                </button>
            </header>

            <div className="employees__metrics">
                <Metric
                    icon={FiUsers}
                    label="Cadastrados"
                    value={loading || error ? "—" : metrics.total}
                    tone="neutral"
                />

                <Metric
                    icon={FiUserCheck}
                    label="Ativos"
                    value={loading || error ? "—" : metrics.active}
                    tone="success"
                />

                <Metric
                    icon={FiClock}
                    label="Aguardando acesso"
                    value={loading || error ? "—" : metrics.pending}
                    tone="warning"
                />

                <Metric
                    icon={FiUserX}
                    label="Inativos"
                    value={loading || error ? "—" : metrics.inactive}
                    tone="danger"
                />
            </div>

            {warning && (
                <p className="employees__warning" role="alert">
                    {warning}
                </p>
            )}

            {!dialog && mutation.success && (
                <p className="settings__success" role="status">
                    {mutation.success}
                </p>
            )}

            {!dialog && mutation.error && (
                <p className="settings__error" role="alert">
                    {mutation.error}
                </p>
            )}

            <section className="settings__card employees__card">
                <div className="employees__section-header">
                    <div>
                        <h2>Equipe cadastrada</h2>

                        <p className="settings__description">
                            Consulte os funcion&aacute;rios
                            e controle suas permiss&otilde;es de acesso.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="settings__button-secondary employees__refresh"
                        onClick={reload}
                        disabled={loading || mutation.saving}
                    >
                        <FiRefreshCw aria-hidden="true" />
                        Atualizar
                    </button>
                </div>

                <div className="employees__toolbar">
                    <label className="employees__search">
                        <FiSearch aria-hidden="true" />

                        <input
                            type="search"
                            aria-label="Buscar funcionario"
                            placeholder="Buscar por nome ou e-mail"
                            value={search}
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                        />
                    </label>

                    <select
                        aria-label="Filtrar por situacao"
                        value={status}
                        onChange={event =>
                            setStatus(event.target.value)
                        }
                    >
                        {FILTERS.map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>

                {loading && (
                    <p className="settings__notice" role="status">
                        Carregando funcion&aacute;rios...
                    </p>
                )}

                {!loading && error && (
                    <p className="settings__error" role="alert">
                        {error}
                    </p>
                )}

                {!loading && !error && filtered.length === 0 && (
                    <div className="employees__empty">
                        <FiUsers aria-hidden="true" />

                        <strong>
                            Nenhum funcion&aacute;rio encontrado
                        </strong>

                        <p>
                            {employees.length
                                ? "Altere os filtros da busca."
                                : "Cadastre o primeiro funcionario desta unidade."}
                        </p>
                    </div>
                )}

                {!loading && !error && filtered.length > 0 && (
                    <div className="employees__table-wrapper">
                        <table className="employees__table">
                            <thead>
                                <tr>
                                    <th>Funcion&aacute;rio</th>
                                    <th>E-mail</th>
                                    <th>Situa&ccedil;&atilde;o</th>
                                    <th>A&ccedil;&otilde;es</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filtered.map(employee => {
                                    const state =
                                        getEmployeeStatus(employee)

                                    return (
                                        <tr key={employee._id}>
                                            <td>
                                                <div className="employees__identity">
                                                    <span className="employees__avatar">
                                                        {employee.name?.trim().charAt(0).toUpperCase() || "F"}
                                                    </span>

                                                    <strong>{employee.name}</strong>
                                                </div>
                                            </td>

                                            <td>{employee.email}</td>

                                            <td>
                                                <span className={
                                                    "employees__badge employees__badge--" +
                                                    state.tone
                                                }>
                                                    {state.label}
                                                </span>
                                            </td>

                                            <td>
                                                <div className="employees__row-actions">

                                                    <button
                                                        type="button"
                                                        className="settings__button-secondary"
                                                        disabled={mutation.saving}
                                                        onClick={() =>
                                                            openDialog({
                                                                type: "edit",
                                                                employee
                                                            })
                                                        }
                                                    >
                                                        <FiEdit2 aria-hidden="true" />

                                                        Editar
                                                    </button>

                                                    {employee.active && (
                                                        <button
                                                            type="button"
                                                            className="settings__button-secondary"
                                                            disabled={mutation.saving}
                                                            onClick={() =>
                                                                openDialog({
                                                                    type: "reset",
                                                                    employee
                                                                })
                                                            }
                                                        >
                                                            <FiMail aria-hidden="true" />
                                                            Nova senha
                                                        </button>
                                                    )}

                                                    <button
                                                        type="button"
                                                        className="settings__button-secondary"
                                                        disabled={mutation.saving}
                                                        onClick={() =>
                                                            openDialog({
                                                                type: employee.active
                                                                    ? "disable"
                                                                    : "enable",
                                                                employee
                                                            })
                                                        }
                                                    >
                                                        {employee.active
                                                            ? "Desativar"
                                                            : "Ativar"}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {(
                dialog?.type === "create" ||
                dialog?.type === "edit"
            ) && (
                <Popup
                    title={
                        dialog.type === "edit"
                            ? "Editar funcionario"
                            : "Cadastrar funcionario"
                    }
                    onClosePopup={closeDialog}
                    disabled={mutation.saving}
                >
                    <form
                        className="employees__form"
                        onSubmit={handleCreate}
                    >
                        <div className="employees__form-notice">
                            <strong>Unidade: {store.name}</strong>

                            <p>
                                {dialog.type === "edit"

                                    ? "Alterar somente o nome preserva a senha atual. Alterar o e-mail revoga o acesso anterior e envia uma nova senha de seis digitos."

                                    : "Uma senha temporaria de seis digitos sera gerada automaticamente e enviada ao e-mail cadastrado."}
                            </p>
                        </div>

                        <label>
                            Nome completo

                            <input
                                autoFocus
                                required
                                minLength={2}
                                maxLength={120}
                                autoComplete="off"
                                value={name}
                                disabled={mutation.saving}
                                onChange={event =>
                                    setName(event.target.value)
                                }
                                placeholder="Nome do funcionario"
                            />
                        </label>

                        <label>
                            E-mail

                            <input
                                type="email"
                                required
                                maxLength={254}
                                autoComplete="off"
                                value={email}
                                disabled={mutation.saving}
                                onChange={event =>
                                    setEmail(event.target.value)
                                }
                                placeholder="funcionario@exemplo.com"
                            />
                        </label>

                        {mutation.error && (
                            <p className="settings__error" role="alert">
                                {mutation.error}
                            </p>
                        )}

                        <div className="settings__actions">
                            <button
                                type="button"
                                className="settings__button-secondary"
                                onClick={closeDialog}
                                disabled={mutation.saving}
                            >
                                Cancelar
                            </button>

                            <button
                                type="submit"
                                className="settings__button"
                                disabled={
                                    mutation.saving ||
                                    name.trim().length < 2 ||
                                    !email.trim()
                                }
                            >
                                {mutation.saving

                                    ? "Salvando..."

                                    : dialog.type === "edit"

                                        ? "Salvar alteracoes"

                                        : "Cadastrar e enviar convite"}
                            </button>
                        </div>
                    </form>
                </Popup>
            )}

            {dialog?.employee && dialog.type !== "edit" && (
                <Popup
                    title={actionLabel}
                    size="small"
                    disabled={mutation.saving}
                    onClosePopup={closeDialog}
                >
                    {mutation.error && (
                        <p className="settings__error" role="alert">
                            {mutation.error}
                        </p>
                    )}

                    <Confirmation
                        message={confirmationMessage}
                        valueLabel="Funcionario"
                        value={dialog.employee.name}
                        confirmText={
                            mutation.saving
                                ? "Processando..."
                                : actionLabel
                        }
                        disabled={mutation.saving}
                        onConfirm={handleConfirmation}
                        onCancel={closeDialog}
                    />
                </Popup>
            )}
        </>
    )
}

export default function Employees() {
    const {
        currentUser,
        selectedStore,
        storesLoading,
        storesError,
        reloadStores
    } = useContext(CurrentUserContext)

    if (currentUser?.role !== "owner") {
        return <Navigate to="/" replace />
    }

    return (
        <section className="settings-page employees-page">
            {storesLoading ? (
                <p className="settings__notice">
                    Carregando unidades...
                </p>
            ) : storesError ? (
                <div className="settings__card">
                    <p className="settings__error" role="alert">
                        {storesError}
                    </p>

                    <button
                        type="button"
                        className="settings__button"
                        onClick={reloadStores}
                    >
                        Tentar novamente
                    </button>
                </div>
            ) : !selectedStore ? (
                <p className="settings__notice">
                    Nenhuma unidade dispon&iacute;vel.
                </p>
            ) : (
                <EmployeeWorkspace
                    key={currentUser._id + ":" + selectedStore._id}
                    store={selectedStore}
                />
            )}
        </section>
    )
}
