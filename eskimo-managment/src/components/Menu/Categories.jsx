
import { useRef, useState } from "react"

import Popup from "../Popup/Popup"

import CategoryForm from
    "../Popup/components/CategoryForm/CategoryForm"

import CategoryCommercialForm from
    "../Popup/components/CategoryCommercialForm/CategoryCommercialForm"

import Confirmation from
    "../Popup/components/Confirmation/Confirmation"

import categoriesApi from "../../utils/categoriesApi"

import {
    useSettingsData
} from "../../utils/useSettingsRequest"

// =====================================
// NORMALIZAR BUSCA
// =====================================

function normalizeSearch(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

// =====================================
// GERENCIAMENTO DE CATEGORIAS
// =====================================

export default function Categories({
    store,
    busy,
    onBusyChange
}) {

    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(
        categoriesApi.getCategories,
        store._id
    )

    const [search, setSearch] = useState("")
    const [status, setStatus] = useState("all")
    const [popup, setPopup] = useState(null)
    const [actionError, setActionError] = useState("")
    const [success, setSuccess] = useState("")

    const mutationRef = useRef(false)

    const categories = data || []

    const registeredCount = categories.filter(
        item => item.registered
    ).length

    const pendingCount =
        categories.length - registeredCount

    const filtered = categories.filter(category => {

        const matchesSearch = normalizeSearch(
            category.name
        ).includes(normalizeSearch(search))

        const matchesStatus =
            status === "all" ||
            (
                status === "registered" &&
                category.registered
            ) ||
            (
                status === "legacy" &&
                !category.registered
            )

        return matchesSearch && matchesStatus
    })

    // =====================================
    // POPUPS
    // =====================================

    function handleOpenPopup(type, category = null) {

        if (busy || mutationRef.current) return

        setActionError("")
        setSuccess("")

        setPopup({
            type,
            category
        })
    }

    function handleClosePopup() {

        if (busy || mutationRef.current) return

        setPopup(null)
        setActionError("")
    }

    // =====================================
    // EXECUTAR OPERAÇÃO
    // =====================================

    async function runMutation(action, message) {

        if (busy || mutationRef.current) return

        mutationRef.current = true

        onBusyChange(true)
        setActionError("")
        setSuccess("")

        try {

            const response = await action()

            setSuccess(
                response?.message || message
            )

            setPopup(null)
            reload()

        } catch (error) {

            setActionError(
                error.message ||
                "Não foi possível concluir a operação"
            )

        } finally {

            mutationRef.current = false
            onBusyChange(false)
        }
    }

    // =====================================
    // CADASTRAR OU EDITAR
    // =====================================

    function handleSave(payload) {

        if (
            !popup ||
            !["add", "edit"].includes(popup.type)
        ) {
            return
        }

        const category = popup.category

        const action = category?.registered

            ? () => categoriesApi.updateCategory(
                store._id,
                category._id,
                payload
            )

            : () => categoriesApi.createCategory(
                store._id,
                payload
            )

        return runMutation(
            action,
            "Categoria salva com sucesso"
        )
    }

    // =====================================
    // IMPORTAR CATEGORIAS
    // =====================================

    function handleImport() {

        if (popup?.type !== "import") return

        return runMutation(
            () => categoriesApi.importCategories(
                store._id
            ),

            "Categorias importadas com sucesso"
        )
    }

    // =====================================
    // SALVAR CONFIGURAÇÕES COMERCIAIS
    // =====================================

    function handleSaveCommercial(payload) {

        if (
            popup?.type !== "commercial" ||
            !popup.category?.registered
        ) {
            return
        }

        return runMutation(
            () => categoriesApi.updateCommercial(
                store._id,
                popup.category._id,
                payload
            ),

            "Configurações comerciais atualizadas"
        )
    }

    // =====================================
    // CARREGAMENTO
    // =====================================

    if (loading) {
        return (
            <p className="settings__notice">
                Carregando categorias da unidade...
            </p>
        )
    }

    if (error) {
        return (

            <section className="settings__card">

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

            </section>
        )
    }

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (

        <div className="categories">

            <div className="categories__metrics">

                {[
                    ["Total de categorias", categories.length],
                    ["Registradas", registeredCount],
                    ["A importar", pendingCount]
                ].map(([label, value]) => (

                    <div
                        key={label}
                        className="menu__counter-container"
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

                <p
                    className="settings__success"
                    role="status"
                >
                    {success}
                </p>

            )}

            {pendingCount > 0 && (

                <section className="categories__import">

                    <div>

                        <h3>Categorias existentes</h3>

                        <p>

                            Existem {pendingCount} categorias dos
                            produtos antigos que ainda não possuem
                            cadastro próprio.

                        </p>

                    </div>

                    <button
                        type="button"
                        className="settings__button-secondary"
                        disabled={busy}
                        onClick={() =>
                            handleOpenPopup("import")
                        }
                    >
                        Importar categorias
                    </button>

                </section>

            )}

            <section className="menu__container">

                <header className="menu__container-intro">

                    <div>

                        <h2>Categorias da unidade</h2>

                        <p className="menu__description">
                            {filtered.length} categorias encontradas
                        </p>

                    </div>

                    <div className="menu__header-actions">

                        <button
                            type="button"
                            className="settings__button-secondary"
                            disabled={busy}
                            onClick={reload}
                        >
                            Atualizar
                        </button>

                        <button
                            type="button"
                            className="menu__container-button"
                            disabled={busy}
                            onClick={() =>
                                handleOpenPopup("add")
                            }
                        >
                            + Nova categoria
                        </button>

                    </div>

                </header>

                {/* FILTROS */}

                <div className="categories__filters">

                    <input
                        type="search"
                        value={search}
                        aria-label="Buscar categoria"
                        placeholder="Buscar categoria..."
                        onChange={event =>
                            setSearch(event.target.value)
                        }
                    />

                    <select
                        value={status}
                        aria-label="Filtrar categorias"
                        onChange={event =>
                            setStatus(event.target.value)
                        }
                    >

                        <option value="all">
                            Todas as categorias
                        </option>

                        <option value="registered">
                            Registradas
                        </option>

                        <option value="legacy">
                            A importar
                        </option>

                    </select>

                </div>

                {/* LISTAGEM */}

                <div className="menu__table-container">

                    <table className="menu__table categories__table">

                        <thead>

                            <tr>

                                <th>Categoria</th>
                                <th>Produtos</th>
                                <th>Ordem</th>
                                <th>Cadastro</th>
                                <th>Ações</th>

                            </tr>

                        </thead>

                        <tbody>

                            {filtered.map(category => (

                                <tr key={category.name}>

                                    <td>

                                        <div className="categories__name">

                                            <strong>
                                                {category.name}
                                            </strong>

                                            {category.description && (

                                                <span>
                                                    {category.description}
                                                </span>

                                            )}

                                        </div>

                                    </td>

                                    <td>
                                        {category.productCount}
                                    </td>

                                    <td>
                                        {category.sortOrder}
                                    </td>

                                    <td>

                                        <span className={
                                            category.registered

                                                ? "menu__status menu__status--active"

                                                : "menu__status menu__status--warning"
                                        }>

                                            {category.registered
                                                ? "Registrada"
                                                : "A importar"}

                                        </span>

                                    </td>

                                    <td>

                                        <div className="menu__row-actions">

                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() =>
                                                    handleOpenPopup(
                                                        "edit",
                                                        category
                                                    )
                                                }
                                            >

                                                {category.registered
                                                    ? "Editar"
                                                    : "Registrar"}

                                            </button>

                                            {category.registered && (

                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        handleOpenPopup(
                                                            "commercial",
                                                            category
                                                        )
                                                    }
                                                >

                                                    Comercial

                                                </button>

                                            )}

                                        </div>

                                    </td>

                                </tr>

                            ))}

                            {filtered.length === 0 && (

                                <tr>

                                    <td
                                        colSpan={5}
                                        className="menu__empty"
                                    >

                                        Nenhuma categoria encontrada.

                                    </td>

                                </tr>

                            )}

                        </tbody>

                    </table>

                </div>

            </section>

            {/* CADASTRO E EDIÇÃO */}

            {popup &&
                ["add", "edit"].includes(popup.type) && (

                <Popup
                    title={
                        popup.category?.registered
                            ? "Editar categoria"
                            : "Cadastrar categoria"
                    }
                    size="small"
                    disabled={busy}
                    onClosePopup={handleClosePopup}
                >

                    <CategoryForm
                        category={popup.category}
                        busy={busy}
                        error={actionError}
                        onSave={handleSave}
                        onCancel={handleClosePopup}
                    />

                </Popup>

            )}

            {/* CONFIGURAÇÕES COMERCIAIS */}

            {popup?.type === "commercial" && (

                <Popup
                    title={`Comercial — ${popup.category.name}`}
                    size="small"
                    disabled={busy}
                    onClosePopup={handleClosePopup}
                >

                    <CategoryCommercialForm
                        key={popup.category._id}
                        store={store}
                        category={popup.category}
                        busy={busy}
                        error={actionError}
                        onSave={handleSaveCommercial}
                        onCancel={handleClosePopup}
                    />

                </Popup>

            )}

            {/* CONFIRMAR IMPORTAÇÃO */}

            {popup?.type === "import" && (

                <Popup
                    title="Importar categorias"
                    size="small"
                    disabled={busy}
                    onClosePopup={handleClosePopup}
                >

                    {actionError && (

                        <p
                            className="settings__error"
                            role="alert"
                        >
                            {actionError}
                        </p>

                    )}

                    <Confirmation
                        message={
                            "Deseja registrar as categorias existentes " +
                            "nesta unidade? Nenhum produto, preço ou " +
                            "estoque será alterado."
                        }
                        valueLabel="Categorias pendentes"
                        value={pendingCount}
                        confirmText={
                            busy
                                ? "Importando..."
                                : "Importar categorias"
                        }
                        disabled={busy}
                        onConfirm={handleImport}
                        onCancel={handleClosePopup}
                    />

                </Popup>

            )}

        </div>

    )
}
