
import { useEffect, useState } from "react"

import categoriesApi from "../../../../utils/categoriesApi"

const FIELDS = [
    { key: "price", label: "Preço de venda", short: "Venda" },
    { key: "costPrice", label: "Preço de custo", short: "Custo" },
    { key: "minimumStock", label: "Estoque mínimo", short: "Est. mín." }
]

function inputText(value) {
    return value == null
        ? ""
        : String(value).replace(".", ",")
}

function formatValue(value, field) {
    if (value == null) return "Não definido"

    if (field === "minimumStock") {
        return String(value)
    }

    return Number(value).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

function normalizeValue(value, field) {
    const text = String(value ?? "").trim()

    if (!text) return null

    const pattern = field.key === "minimumStock"
        ? /^\d+$/
        : /^\d+(?:[.,]\d{1,2})?$/

    if (!pattern.test(text)) {
        throw new Error(`${field.label} inválido`)
    }

    const number = Number(text.replace(",", "."))

    const valid = field.key === "minimumStock"
        ? Number.isSafeInteger(number)
        : Number.isSafeInteger(Math.round(number * 100))

    if (!Number.isFinite(number) || number < 0 || !valid) {
        throw new Error(`${field.label} inválido`)
    }

    return number
}

function normalizeSearch(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

function modesOf(product) {
    return Object.fromEntries(
        FIELDS.map(({ key }) => [
            key,
            product.commercialModes?.[key] === "category"
                ? "category"
                : "individual"
        ])
    )
}

// =====================================
// FORMULÁRIO COMERCIAL
// =====================================

function CommercialFields({
    data,
    busy,
    error,
    onSave,
    onCancel
}) {
    const products = data.products

    const [values, setValues] = useState(() =>
        Object.fromEntries(
            FIELDS.map(({ key }) => [
                key,
                inputText(data.commercial[key])
            ])
        )
    )

    const [modes, setModes] = useState(() =>
        Object.fromEntries(
            products.map(product => [
                product.storeProductId,
                modesOf(product)
            ])
        )
    )

    const [search, setSearch] = useState("")
    const [localError, setLocalError] = useState("")
    const [review, setReview] = useState(null)

    const filtered = products.filter(product =>
        normalizeSearch(product.name)
            .includes(normalizeSearch(search))
    )

    function linked(id, field) {
        return modes[id]?.[field] === "category"
    }

    function fieldDefined(field) {
        try {
            return normalizeValue(
                values[field.key],
                field
            ) !== null

        } catch {
            return false
        }
    }

    function changeMode(id, field, checked) {
        setModes(current => ({
            ...current,
            [id]: {
                ...current[id],

                [field]: checked
                    ? "category"
                    : "individual"
            }
        }))

        setLocalError("")
    }

    function changeAll(field, checked) {
        setModes(current =>
            Object.fromEntries(
                products.map(product => [
                    product.storeProductId,
                    {
                        ...current[product.storeProductId],

                        [field]: checked
                            ? "category"
                            : "individual"
                    }
                ])
            )
        )

        setLocalError("")
    }

    function allLinked(field) {
        return products.length > 0 &&
            products.every(product =>
                linked(
                    product.storeProductId,
                    field
                )
            )
    }

    function changeValue(field, value) {
        setValues(current => ({
            ...current,
            [field.key]: value
        }))

        setLocalError("")
    }

    const inheritedCount = products.filter(product =>
        FIELDS.some(field =>
            linked(
                product.storeProductId,
                field.key
            )
        )
    ).length

    // =====================================
    // PREPARAR ALTERAÇÕES
    // =====================================

    function prepareReview(event) {
        event.preventDefault()

        if (busy) return

        setLocalError("")

        try {
            const commercial = Object.fromEntries(
                FIELDS.map(field => [
                    field.key,
                    normalizeValue(
                        values[field.key],
                        field
                    )
                ])
            )

            const selections = products.map(product => {
                const nextModes =
                    modes[product.storeProductId]

                for (const field of FIELDS) {
                    if (
                        nextModes[field.key] === "category" &&
                        commercial[field.key] === null
                    ) {
                        throw new Error(
                            `Defina ${field.label.toLowerCase()} ` +
                            `ou desvincule os produtos deste campo.`
                        )
                    }
                }

                return {
                    storeProductId:
                        product.storeProductId,

                    commercialModes: nextModes,

                    expectedModes: modesOf(product),

                    expected: Object.fromEntries(
                        FIELDS.map(({ key }) => [
                            key,
                            product[key]
                        ])
                    )
                }
            })

            if (selections.length > 1000) {
                throw new Error(
                    "A categoria excede o limite de 1.000 produtos por operação."
                )
            }

            const changes = selections.flatMap(selection => {
                const product = products.find(item =>
                    item.storeProductId ===
                        selection.storeProductId
                )

                const fields = FIELDS.flatMap(field => {
                    const key = field.key

                    const oldMode =
                        selection.expectedModes[key]

                    const newMode =
                        selection.commercialModes[key]

                    const oldValue =
                        selection.expected[key]

                    const newValue =
                        newMode === "category"
                            ? commercial[key]
                            : oldValue

                    if (
                        oldMode === newMode &&
                        oldValue === newValue
                    ) {
                        return []
                    }

                    return [{
                        key,
                        label: field.label,
                        oldValue,
                        newValue,
                        oldMode,
                        newMode
                    }]
                })

                return fields.length
                    ? [{
                        id: product.storeProductId,
                        name: product.name,
                        fields
                    }]
                    : []
            })

            setReview({
                commercial,
                selections,
                changes,
                revision: data.revision
            })

        } catch (error) {
            setLocalError(error.message)
        }
    }

    // =====================================
    // CONFERÊNCIA
    // =====================================

    if (review) {
        return (
            <div className="category-form category-form--promotion">

                <div className="category-promotion__body">
                    <section className="category-promotion__section">

                        <h3>Conferir alterações</h3>

                        <p className="category-form__hint">
                            Os produtos vinculados continuarão seguindo
                            os valores padrão em futuras alterações.
                        </p>

                        <div className="category-promotion__summary">
                            <span>Produtos afetados</span>
                            <strong>{review.changes.length}</strong>
                        </div>

                        {FIELDS.map(field => (
                            <div
                                className="category-form__count"
                                key={field.key}
                            >
                                <span>{field.label} padrão</span>

                                <strong>
                                    {formatValue(
                                        review.commercial[field.key],
                                        field.key
                                    )}
                                </strong>
                            </div>
                        ))}

                        {review.changes.map(product => (
                            <article
                                key={product.id}
                                className="category-promotion__product"
                            >
                                <strong>{product.name}</strong>

                                {product.fields.map(field => (
                                    <div
                                        key={field.key}
                                        className="category-form__hint"
                                    >
                                        <p>
                                            {field.label}{": "}

                                            {formatValue(
                                                field.oldValue,
                                                field.key
                                            )}

                                            {" → "}

                                            <strong>
                                                {formatValue(
                                                    field.newValue,
                                                    field.key
                                                )}
                                            </strong>
                                        </p>

                                        <p>
                                            {field.oldMode === "category"
                                                ? "Categoria"
                                                : "Individual"}

                                            {" → "}

                                            {field.newMode === "category"
                                                ? "Categoria"
                                                : "Individual"}
                                        </p>
                                    </div>
                                ))}
                            </article>
                        ))}

                        {review.changes.length === 0 && (
                            <p className="category-form__hint">
                                Nenhum valor ou vínculo dos produtos
                                será modificado.
                            </p>
                        )}

                    </section>
                </div>

                {error && (
                    <p className="settings__error" role="alert">
                        {error}
                    </p>
                )}

                <div className="confirmation__actions">

                    <button
                        type="button"
                        className="confirmation__cancel"
                        disabled={busy}
                        onClick={() => setReview(null)}
                    >
                        Voltar
                    </button>

                    <button
                        type="button"
                        className="confirmation__submit"
                        disabled={busy}
                        onClick={() => onSave({
                            commercial: review.commercial,
                            selections: review.selections,
                            revision: review.revision
                        })}
                    >
                        {busy ? "Aplicando..." : "Confirmar e salvar"}
                    </button>

                </div>
            </div>
        )
    }

    // =====================================
    // EDIÇÃO
    // =====================================

    return (
        <form
            className="category-form category-form--promotion"
            onSubmit={prepareReview}
            noValidate
        >
            <div className="category-promotion__body">
                <section className="category-promotion__section">

                    <h3>Valores padrão da categoria</h3>

                    <p className="category-form__hint">
                        Campos vazios não possuem valor padrão.
                        Novos produtos herdarão os campos definidos.
                    </p>

                    <div className="category-promotion__fields">

                        {FIELDS.map(field => (
                            <label
                                key={field.key}
                                className="category-form__field"
                            >
                                {field.label}

                                <input
                                    type="text"
                                    inputMode={
                                        field.key === "minimumStock"
                                            ? "numeric"
                                            : "decimal"
                                    }
                                    value={values[field.key]}
                                    placeholder="Não definido"
                                    disabled={busy}
                                    onChange={event => {
                                        const value = event.target.value

                                        const pattern =
                                            field.key === "minimumStock"
                                                ? /^\d*$/
                                                : /^\d*(?:[.,]\d{0,2})?$/

                                        if (pattern.test(value)) {
                                            changeValue(field, value)
                                        }
                                    }}
                                />
                            </label>
                        ))}

                    </div>

                    <h3>Herança dos produtos existentes</h3>

                    <p className="category-form__hint">
                        Marque os campos que devem seguir a categoria.
                        Desmarcar um campo mantém o valor atual do
                        produto e interrompe a herança.
                    </p>

                    <div className="category-form__count">
                        <span>Produtos com herança comercial</span>
                        <strong>{inheritedCount} de {products.length}</strong>
                    </div>

                    <div className="category-promotion__migration">

                        {FIELDS.map(field => {
                            const all = allLinked(field.key)

                            return (
                                <button
                                    key={field.key}
                                    type="button"
                                    className="settings__button-secondary"
                                    disabled={
                                        busy ||
                                        !products.length ||
                                        (!all && !fieldDefined(field))
                                    }
                                    onClick={() =>
                                        changeAll(field.key, !all)
                                    }
                                >
                                    {all ? "Desvincular todos:" : "Vincular todos:"}
                                    {" "}{field.short}
                                </button>
                            )
                        })}

                    </div>

                    <label className="category-form__field">
                        Buscar produto

                        <input
                            type="search"
                            value={search}
                            placeholder="Nome do produto..."
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                        />
                    </label>

                    {filtered.map(product => (
                        <article
                            key={product.storeProductId}
                            className="category-promotion__product"
                        >
                            <strong>{product.name}</strong>

                            {FIELDS.map(field => {
                                const key = field.key

                                const checked = linked(
                                    product.storeProductId,
                                    key
                                )

                                return (
                                    <label
                                        className="category-form__hint"
                                        key={key}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={
                                                busy ||
                                                (
                                                    !checked &&
                                                    !fieldDefined(field)
                                                )
                                            }
                                            onChange={event =>
                                                changeMode(
                                                    product.storeProductId,
                                                    key,
                                                    event.target.checked
                                                )
                                            }
                                        />

                                        {" "}

                                        {field.label}{": "}

                                        {formatValue(
                                            product[key],
                                            key
                                        )}

                                        {checked && (
                                            <strong>
                                                {" → "}

                                                {fieldDefined(field)

                                                    ? formatValue(
                                                        Number(
                                                            values[key]
                                                                .replace(",", ".")
                                                        ),
                                                        key
                                                    )

                                                    : "Defina um valor padrão"}
                                            </strong>
                                        )}
                                    </label>
                                )
                            })}
                        </article>
                    ))}

                    {filtered.length === 0 && (
                        <p className="category-form__hint">
                            Nenhum produto encontrado.
                        </p>
                    )}

                </section>
            </div>

            {(localError || error) && (
                <p className="settings__error" role="alert">
                    {localError || error}
                </p>
            )}

            <div className="confirmation__actions">

                <button
                    type="button"
                    className="confirmation__cancel"
                    disabled={busy}
                    onClick={onCancel}
                >
                    Cancelar
                </button>

                <button
                    type="submit"
                    className="confirmation__submit"
                    disabled={busy}
                >
                    Conferir alterações
                </button>

            </div>
        </form>
    )
}

// =====================================
// CARREGAR CONFIGURAÇÃO
// =====================================

export default function CategoryCommercialForm({
    store,
    category,
    busy,
    error,
    onSave,
    onCancel
}) {
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState("")
    const [reload, setReload] = useState(0)

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setLoading(true)
        setData(null)
        setLoadError("")

        categoriesApi.getCommercial(
            store._id,
            category._id,
            controller.signal
        )
            .then(response => {
                if (!active) return

                if (
                    response?.storeId !== store._id ||
                    response?.storeCategoryId !== category._id ||
                    !response.commercial ||
                    !Array.isArray(response.products) ||
                    !Number.isSafeInteger(response.revision)
                ) {
                    throw new Error("Resposta comercial inválida")
                }

                setData(response)
            })
            .catch(error => {
                if (!active || error.name === "AbortError") {
                    return
                }

                setLoadError(error.message)
            })
            .finally(() => {
                if (active) setLoading(false)
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [store._id, category._id, reload])

    if (loading) {
        return (
            <p className="settings__notice">
                Carregando configurações comerciais...
            </p>
        )
    }

    if (loadError) {
        return (
            <div className="category-form">

                <p className="settings__error" role="alert">
                    {loadError}
                </p>

                <button
                    type="button"
                    className="settings__button"
                    onClick={() =>
                        setReload(value => value + 1)
                    }
                >
                    Tentar novamente
                </button>

            </div>
        )
    }

    if (!data) return null

    return (
        <CommercialFields
            data={data}
            busy={busy}
            error={error}
            onSave={onSave}
            onCancel={onCancel}
        />
    )
}
