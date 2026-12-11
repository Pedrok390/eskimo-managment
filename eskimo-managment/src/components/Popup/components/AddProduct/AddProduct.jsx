
import { useEffect, useRef, useState } from "react"

import categoriesApi from "../../../../utils/categoriesApi"

const TABS = [
    { id: "general", label: "Informações gerais" },
    { id: "commercial", label: "Comercial" },
    { id: "nutrition", label: "Informações nutricionais" }
]

const FIELDS = [
    { key: "price", label: "Preço de venda (R$)" },
    { key: "costPrice", label: "Preço de custo (R$)" },
    { key: "minimumStock", label: "Estoque mínimo" }
]

const ALLERGENS = [
    "Amendoim",
    "Aveia",
    "Avelã",
    "Castanha-de-caju",
    "Castanha-do-pará",
    "Centeio",
    "Cevada",
    "Crustáceos",
    "Látex natural",
    "Leite",
    "Macadâmia",
    "Nozes",
    "Ovos",
    "Peixes",
    "Pecã",
    "Pistache",
    "Soja",
    "Trigo"
]

const NUTRIENTS = [
    ["energy", "Valor energético (kcal)"],
    ["carbohydrates", "Carboidratos (g)"],
    ["totalSugars", "Açúcares totais (g)"],
    ["addedSugars", "Açúcares adicionados (g)"],
    ["proteins", "Proteínas (g)"],
    ["totalFat", "Gorduras totais (g)"],
    ["saturatedFat", "Gorduras saturadas (g)"],
    ["transFat", "Gorduras trans (g)"],
    ["fiber", "Fibra alimentar (g)"],
    ["sodium", "Sódio (mg)"]
]

const NEW_CATEGORY = "__new_category__"

const EMPTY_COMMERCIAL = {
    price: null,
    costPrice: null,
    minimumStock: null
}

function decimalText(value) {
    return value == null
        ? ""
        : String(value).replace(".", ",")
}

function decimalNumber(value, label, optional = false) {
    const text = String(value ?? "").trim()

    if (!text && optional) return null

    if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) {
        throw new Error(`${label}: valor inválido`)
    }

    const number = Number(text.replace(",", "."))

    if (
        !Number.isFinite(number) ||
        number < 0 ||
        !Number.isSafeInteger(Math.round(number * 100))
    ) {
        throw new Error(`${label}: valor inválido`)
    }

    return number
}

function integerNumber(value, label) {
    if (!/^\d+$/.test(String(value))) {
        throw new Error(`${label}: informe um número inteiro`)
    }

    const number = Number(value)

    if (!Number.isSafeInteger(number) || number < 0) {
        throw new Error(`${label}: valor inválido`)
    }

    return number
}

// =====================================
// ESTADO INICIAL
// =====================================

function initialForm(record) {
    const product = record?.product || {}
    const nutrition = product.nutrition || {}

    return {
        name: product.name || "",
        category: product.category || "",
        description: product.description || "",
        ingredients: product.ingredients || "",

        allergy: Array.isArray(product.allergy)
            ? product.allergy
            : [],

        gluten: product.gluten || "",

        price: decimalText(record?.price ?? product.price),

        costPrice: decimalText(record?.costPrice ?? 0),

        minimumStock: String(record?.minimumStock ?? 0),

        stock: String(record?.stock ?? 0),

        available: record?.available ?? true,

        availableOnline: record?.availableOnline ?? true,

        commercialModes: Object.fromEntries(
            FIELDS.map(({ key }) => [
                key,

                record

                    ? record.commercialModes?.[key] === "category"
                        ? "category"
                        : "individual"

                    : "auto"
            ])
        ),

        promotionMode:
            record?.promotionMode ||
            (record ? "legacy" : "category"),

        customPromotion: {
            promotionalPrice: decimalText(
                record?.promotionMode === "custom" ? record?.customPromotion?.promotionalPrice :
                product.sale?.promotionalPrice
            ),

            minimumQuantity: decimalText(
                record?.promotionMode === "custom" ? record?.customPromotion?.minimumQuantity :
                product.sale?.quantity
            )
        },

        nutrition: {
            portion: {
                amount: decimalText(nutrition.portion?.amount),

                unit: nutrition.portion?.unit || "g",

                description:
                    nutrition.portion?.description || ""
            },

            values: Object.fromEntries(
                NUTRIENTS.map(([key]) => {
                    const item = nutrition.values?.[key] || {}

                    return [
                        key,
                        {
                            per100g: decimalText(item.per100g),

                            perPortion: decimalText(item.perPortion),

                            dailyValue: decimalText(item.dailyValue)
                        }
                    ]
                })
            )
        }
    }
}

// =====================================
// COMPRESSÃO DE IMAGEM
// =====================================

async function compressImage(file) {
    if (
        !["image/jpeg", "image/png", "image/webp"]
            .includes(file.type)
    ) {
        throw new Error("Selecione uma imagem JPG, PNG ou WebP.")
    }

    const source = URL.createObjectURL(file)

    try {
        const image = new Image()

        await new Promise((resolve, reject) => {
            image.onload = resolve

            image.onerror = () =>
                reject(new Error("Não foi possível carregar a imagem"))

            image.src = source
        })

        const scale = Math.min(
            1,
            1200 / Math.max(
                image.naturalWidth,
                image.naturalHeight
            )
        )

        const canvas = document.createElement("canvas")

        canvas.width = Math.max(
            1,
            Math.round(image.naturalWidth * scale)
        )

        canvas.height = Math.max(
            1,
            Math.round(image.naturalHeight * scale)
        )

        const context = canvas.getContext("2d")

        if (!context) {
            throw new Error("Não foi possível processar a imagem")
        }

        context.drawImage(
            image,
            0,
            0,
            canvas.width,
            canvas.height
        )

        const blob = await new Promise(resolve =>
            canvas.toBlob(resolve, "image/webp", 0.85)
        )

        if (
            !blob ||
            blob.type !== "image/webp" ||
            blob.size > 5 * 1024 * 1024
        ) {
            throw new Error("Imagem incompatível ou muito grande")
        }

        return new File(
            [blob],
            `${file.name.replace(/\.[^.]+$/, "")}.webp`,
            { type: "image/webp" }
        )

    } finally {
        URL.revokeObjectURL(source)
    }
}

// =====================================
// CAMPOS REUTILIZÁVEIS
// =====================================

function DecimalInput({ value, onChange, ...props }) {
    return (
        <input
            {...props}
            type="text"
            inputMode="decimal"
            value={value}
            onChange={event => {
                const text = event.target.value

                if (/^\d*(?:[.,]\d{0,2})?$/.test(text)) {
                    onChange(text)
                }
            }}
        />
    )
}

function IntegerInput({ value, onChange, ...props }) {
    return (
        <input
            {...props}
            type="text"
            inputMode="numeric"
            value={value}
            onChange={event => {
                if (/^\d*$/.test(event.target.value)) {
                    onChange(event.target.value)
                }
            }}
        />
    )
}

// =====================================
// FORMULÁRIO
// =====================================

export default function AddProduct({
    store,
    record = null,
    categories = [],
    onSave,
    onCancel,
    onBusyChange,
    purchaseSourceName = "",
    fromFactory = false
}) {
    const editing = Boolean(record)

    const [form, setForm] = useState(() => {

        const initial = initialForm(record)

        if (fromFactory && !record) {

            initial.name =
                String(purchaseSourceName || "").trim()

            initial.stock = "0"

            initial.availableOnline = false
        }

        return initial
    })

    const [tab, setTab] = useState("general")

    const [categoryChoice, setCategoryChoice] =
        useState(record?.product?.category || "")

    const [registered, setRegistered] = useState(null)
    const [categoryConfig, setCategoryConfig] = useState(null)
    const [categoryError, setCategoryError] = useState("")
    const [reload, setReload] = useState(0)

    const [file, setFile] = useState(null)

    const [imagePreview, setImagePreview] = useState(
        record?.product?.image?.url || ""
    )

    const [saving, setSaving] = useState(false)
    const [processingImage, setProcessingImage] = useState(false)
    const [error, setError] = useState("")

    const runningRef = useRef(false)
    const mountedRef = useRef(false)

    const busy = saving || processingImage

    const categoryName = categoryChoice === NEW_CATEGORY
        ? form.category.trim()
        : form.category

    const configReady =
        registered !== null &&
        categoryConfig?.name === categoryName &&
        !categoryError

    const commercial = configReady
        ? categoryConfig.commercial
        : EMPTY_COMMERCIAL

    const categoryPromotion = configReady
        ? categoryConfig.promotion
        : null

    const categoryList = [
        ...new Set([
            ...categories,
            ...(registered || []).map(item => item.name),
            record?.product?.category
        ].filter(Boolean))
    ].sort((a, b) => a.localeCompare(b, "pt-BR"))

    const allergens = [
        ...new Set([
            ...ALLERGENS,
            ...form.allergy
        ])
    ]

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    // =====================================
    // CONSULTAR CATEGORIAS
    // =====================================

    useEffect(() => {
        let active = true
        const controller = new AbortController()

        setRegistered(null)
        setCategoryConfig(null)
        setCategoryError("")

        categoriesApi.getCategories(
            store._id,
            controller.signal
        )
            .then(items => {
                if (active) setRegistered(items)
            })
            .catch(error => {
                if (active && error.name !== "AbortError") {
                    setCategoryError(error.message)
                }
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [store._id, reload])

    // =====================================
    // CARREGAR CONFIGURAÇÃO DA CATEGORIA
    // =====================================

    useEffect(() => {
        if (registered === null) return

        let active = true
        const controller = new AbortController()

        setCategoryConfig(null)
        setCategoryError("")

        const category = registered.find(item =>
            item.name === categoryName &&
            item.registered
        )

        if (!category) {
            setCategoryConfig({
                name: categoryName,

                commercial: EMPTY_COMMERCIAL,

                promotion: null,

                revision: undefined
            })

            return
        }

        categoriesApi.getCommercial(
            store._id,
            category._id,
            controller.signal
        )
            .then(data => {
                if (!active) return

                if (
                    data?.storeId !== store._id ||
                    data?.storeCategoryId !== category._id ||
                    data?.categoryName !== categoryName ||
                    !data.commercial ||
                    !Number.isSafeInteger(data.revision)
                ) {
                    throw new Error("Configuração da categoria inválida")
                }

                setCategoryConfig({
                    name: categoryName,

                    commercial: data.commercial,

                    promotion: category.promotion || null,

                    revision: data.revision
                })
            })
            .catch(error => {
                if (active && error.name !== "AbortError") {
                    setCategoryError(error.message)
                }
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [registered, categoryName, store._id])

    useEffect(() => {
        if (!file) return

        const url = URL.createObjectURL(file)

        setImagePreview(url)

        return () => URL.revokeObjectURL(url)

    }, [file])

    // =====================================
    // CAMPOS COMERCIAIS
    // =====================================

    function effectiveMode(field) {
        const mode = form.commercialModes[field]

        if (mode !== "auto") return mode

        return commercial[field] != null

            ? "category"

            : "individual"
    }

    function fieldValue(field) {
        return effectiveMode(field) === "category"

            ? decimalText(commercial[field])

            : form[field]
    }

    function changeCommercialMode(field, checked) {
        const inheritedValue = commercial[field]

        setForm(current => ({
            ...current,

            ...(
                !checked && inheritedValue != null

                    ? { [field]: decimalText(inheritedValue) }

                    : {}
            ),

            commercialModes: {
                ...current.commercialModes,

                [field]: checked
                    ? "category"
                    : "individual"
            }
        }))

        setError("")
    }

    function changePromotionMode(mode) {
        setForm(current => ({
            ...current,

            promotionMode: mode,

            ...(
                mode === "custom" &&
                current.promotionMode === "category"

                    ? {
                        customPromotion: {
                            promotionalPrice: decimalText(
                                categoryPromotion?.promotionalPrice
                            ),

                            minimumQuantity: decimalText(
                                categoryPromotion?.minimumQuantity
                            )
                        }
                    }

                    : {}
            )
        }))

        setError("")
    }

    function update(field, value) {
        setForm(current => ({
            ...current,
            [field]: value
        }))

        setError("")
    }

    function updatePromotion(field, value) {
        setForm(current => ({
            ...current,

            customPromotion: {
                ...current.customPromotion,
                [field]: value
            }
        }))

        setError("")
    }

    function updatePortion(field, value) {
        setForm(current => ({
            ...current,

            nutrition: {
                ...current.nutrition,

                portion: {
                    ...current.nutrition.portion,
                    [field]: value
                }
            }
        }))
    }

    function updateNutrition(nutrient, field, value) {
        setForm(current => ({
            ...current,

            nutrition: {
                ...current.nutrition,

                values: {
                    ...current.nutrition.values,

                    [nutrient]: {
                        ...current.nutrition.values[nutrient],
                        [field]: value
                    }
                }
            }
        }))
    }

    function toggleAllergen(allergen) {
        setForm(current => ({
            ...current,

            allergy: current.allergy.includes(allergen)

                ? current.allergy.filter(item => item !== allergen)

                : [...current.allergy, allergen]
        }))
    }

    // =====================================
    // IMAGEM
    // =====================================

    async function handleImageChange(event) {
        const selected = event.target.files?.[0]

        event.target.value = ""

        if (!selected || busy) return

        setProcessingImage(true)
        onBusyChange?.(true)
        setError("")

        try {
            const compressed = await compressImage(selected)

            if (mountedRef.current) {
                setFile(compressed)
            }

        } catch (error) {
            if (mountedRef.current) {
                setError(error.message)
            }

        } finally {
            if (mountedRef.current) {
                setProcessingImage(false)
                onBusyChange?.(false)
            }
        }
    }

    function restoreImage() {
        setFile(null)

        setImagePreview(
            record?.product?.image?.url || ""
        )

        setError("")
    }

    // =====================================
    // CONSTRUIR PAYLOAD
    // =====================================

    function buildFormData() {
        setTab("general")

        if (!form.name.trim()) {
            throw new Error("Informe o nome do produto")
        }

        if (
            !categoryName.trim() ||
            categoryName === NEW_CATEGORY
        ) {
            throw new Error("Informe a categoria")
        }

        if (!editing && !file) {
            throw new Error("Selecione a imagem do produto")
        }

        if (!configReady) {
            throw new Error("A configuração da categoria não foi carregada")
        }

        setTab("commercial")

        const commercialModes = Object.fromEntries(
            FIELDS.map(({ key }) => [
                key,
                effectiveMode(key)
            ])
        )

        const effective = {}

        for (const field of FIELDS) {
            const key = field.key

            if (
                commercialModes[key] === "category" &&
                commercial[key] == null
            ) {
                throw new Error(
                    `${field.label}: a categoria não possui um valor padrão`
                )
            }

            effective[key] = key === "minimumStock"

                ? integerNumber(
                    fieldValue(key),
                    field.label
                )

                : decimalNumber(
                    fieldValue(key),
                    field.label
                )
        }

        const stock = editing

            ? undefined

            : fromFactory

                ? 0

                : integerNumber(
                    form.stock,
                    "Estoque inicial"
                )

        let customPromotion

        if (form.promotionMode === "custom") {
            const price = decimalNumber(
                form.customPromotion.promotionalPrice,
                "Preço promocional",
                true
            )

            const quantity = integerNumber(
                form.customPromotion.minimumQuantity || "0",
                "Quantidade mínima promocional"
            )

            const active = price > 0 && quantity > 0

            if (active && price > effective.price) {
                throw new Error(
                    "O preço promocional não pode superar o preço de venda"
                )
            }

            customPromotion = active

                ? {
                    promotionalPrice: price,
                    minimumQuantity: quantity
                }

                : {
                    promotionalPrice: null,
                    minimumQuantity: 0
                }
        }

        setTab("nutrition")

        if (!form.gluten) {
            throw new Error("Informe a presença de glúten")
        }

        const amount = decimalNumber(
            form.nutrition.portion.amount,
            "Porção",
            true
        )

        if (amount === 0) {
            throw new Error("A porção deve ser maior que zero")
        }

        const values = Object.fromEntries(
            NUTRIENTS.map(([key, label]) => [
                key,

                Object.fromEntries(
                    ["per100g", "perPortion", "dailyValue"]
                        .map(field => [
                            field,

                            decimalNumber(
                                form.nutrition.values[key][field],
                                label,
                                true
                            )
                        ])
                )
            ])
        )

        if (
            amount === null &&
            Object.values(values).some(
                item => Object.values(item).some(
                    value => value !== null
                )
            )
        ) {
            throw new Error(
                "Informe a porção dos valores nutricionais"
            )
        }

        const payload = new FormData()

        payload.append("storeId", store._id)
        payload.append("name", form.name.trim())
        payload.append("category", categoryName)
        payload.append("description", form.description)
        payload.append("ingredients", form.ingredients)
        payload.append("gluten", form.gluten)

        payload.append(
            "allergy",
            JSON.stringify(form.allergy)
        )

        payload.append(
            "nutrition",
            JSON.stringify({
                portion: {
                    ...form.nutrition.portion,
                    amount
                },

                values
            })
        )

        // Enviar apenas os valores individuais.
        // Os valores herdados serão resolvidos no backend.

        for (const field of FIELDS) {
            const key = field.key

            if (commercialModes[key] === "individual") {
                payload.append(key, String(effective[key]))
            }
        }

        payload.append(
            "commercialModes",
            JSON.stringify(commercialModes)
        )

        if (categoryConfig.revision !== undefined) {
            payload.append(
                "categoryRevision",
                String(categoryConfig.revision)
            )
        }

        payload.append(
            "promotionMode",
            form.promotionMode
        )

        if (customPromotion) {
            payload.append(
                "customPromotion",
                JSON.stringify(customPromotion)
            )
        }

        if (!editing) {
            payload.append("stock", String(stock))
        }

        payload.append(
            "available",
            String(form.available)
        )

        payload.append(
            "availableOnline",
            String(form.availableOnline)
        )

        if (file) {
            payload.append("image", file)
        }

        return payload
    }

    // =====================================
    // SALVAR
    // =====================================

    async function handleSubmit(event) {
        event.preventDefault()

        if (runningRef.current || busy) return

        setError("")

        let payload

        try {
            payload = buildFormData()

        } catch (error) {
            setError(error.message)
            return
        }

        runningRef.current = true

        setSaving(true)
        onBusyChange?.(true)

        try {
            await onSave(payload)

        } catch (error) {
            if (mountedRef.current) {
                setError(
                    error.message ||
                    "Não foi possível salvar o produto"
                )
            }

        } finally {
            runningRef.current = false

            if (mountedRef.current) {
                setSaving(false)
            }

            onBusyChange?.(false)
        }
    }

    // =====================================
    // INDICADORES
    // =====================================

    const price = Number(
        fieldValue("price").replace(",", ".")
    )

    const cost = Number(
        fieldValue("costPrice").replace(",", ".")
    )

    const margin = price > 0

        ? ((price - cost) / price) * 100

        : null

    const promotionPrice =
        form.promotionMode === "category"

            ? decimalText(categoryPromotion?.promotionalPrice)

            : form.customPromotion.promotionalPrice

    const promotionQuantity =
        form.promotionMode === "category"

            ? decimalText(categoryPromotion?.minimumQuantity)

            : form.customPromotion.minimumQuantity

    const promotionActive =
        Number(promotionPrice.replace(",", ".")) > 0 &&
        Number(promotionQuantity) > 0

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (
        <form
            className="product-form"
            onSubmit={handleSubmit}
            noValidate
        >
            <p className="product-form__store">
                Unidade: {store.name}
            </p>

            {fromFactory && !editing && (
                <div className="product-form__factory-notice">
                    Produto originado na planilha da fábrica.
                    O estoque inicial será zero.
                    A entrada de mercadorias será realizada
                    no recebimento físico do pedido.
                </div>
            )}

            <nav
                className="product-form__tabs"
                aria-label="Seções do produto"
            >
                {TABS.map(item => (
                    <button
                        key={item.id}
                        type="button"
                        disabled={busy}
                        aria-pressed={tab === item.id}
                        className={
                            "product-form__tab" +
                            (
                                tab === item.id
                                    ? " product-form__tab--active"
                                    : ""
                            )
                        }
                        onClick={() => setTab(item.id)}
                    >
                        {item.label}
                    </button>
                ))}
            </nav>

            <div className="product-form__body">
                <fieldset disabled={busy}>

                    {/* INFORMAÇÕES GERAIS */}

                    {tab === "general" && (
                        <section className="product-form__section">

                            <h3>Identificação do produto</h3>

                            <div className="product-form__grid">

                                <label>
                                    Nome do produto

                                    <input
                                        value={form.name}
                                        onChange={event =>
                                            update("name", event.target.value)
                                        }
                                    />
                                </label>

                                <label>
                                    Categoria

                                    <select
                                        value={categoryChoice}
                                        onChange={event => {
                                            const value = event.target.value

                                            setCategoryChoice(value)

                                            update(
                                                "category",
                                                value === NEW_CATEGORY
                                                    ? ""
                                                    : value
                                            )
                                        }}
                                    >
                                        <option value="">
                                            Selecione
                                        </option>

                                        {categoryList.map(category => (
                                            <option
                                                key={category}
                                                value={category}
                                            >
                                                {category}
                                            </option>
                                        ))}

                                        <option value={NEW_CATEGORY}>
                                            + Nova categoria
                                        </option>
                                    </select>
                                </label>

                            </div>

                            {categoryChoice === NEW_CATEGORY && (
                                <label>
                                    Nome da nova categoria

                                    <input
                                        value={form.category}
                                        onChange={event =>
                                            update(
                                                "category",
                                                event.target.value
                                            )
                                        }
                                    />
                                </label>
                            )}

                            {!configReady && !categoryError && (
                                <p className="product-form__hint">
                                    Carregando configuração da categoria...
                                </p>
                            )}

                            {configReady && categoryName && (
                                <p className="product-form__hint">
                                    Configuração comercial da categoria carregada.
                                </p>
                            )}

                            <div className="product-form__image-area">

                                <div className="product-form__image-preview">

                                    {imagePreview
                                        ? (
                                            <img
                                                src={imagePreview}
                                                alt="Prévia do produto"
                                            />
                                        )
                                        : <span>Sem imagem</span>}

                                </div>

                                <div>
                                    <label>
                                        Foto do produto

                                        <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            onChange={handleImageChange}
                                        />
                                    </label>

                                    {processingImage && (
                                        <p>Processando imagem...</p>
                                    )}

                                    {file && (
                                        <button
                                            type="button"
                                            className="confirmation__cancel"
                                            onClick={restoreImage}
                                        >
                                            {editing
                                                ? "Restaurar imagem anterior"
                                                : "Remover imagem selecionada"}
                                        </button>
                                    )}
                                </div>

                            </div>

                            <label>
                                Descrição

                                <textarea
                                    value={form.description}
                                    onChange={event =>
                                        update(
                                            "description",
                                            event.target.value
                                        )
                                    }
                                />
                            </label>

                        </section>
                    )}

                    {/* CONFIGURAÇÕES COMERCIAIS */}

                    {tab === "commercial" && (
                        <section className="product-form__section">

                            <h3>Configurações da categoria</h3>

                            <p className="product-form__hint">
                                Categoria: {categoryName || "Não selecionada"}
                            </p>

                            {!configReady && (
                                <p className="product-form__hint">
                                    Selecione a categoria e aguarde
                                    o carregamento das configurações.
                                </p>
                            )}

                            {FIELDS.map(field => {
                                const key = field.key

                                const inherited =
                                    effectiveMode(key) === "category"

                                const Input = key === "minimumStock"
                                    ? IntegerInput
                                    : DecimalInput

                                return (
                                    <div
                                        key={key}
                                        className="category-promotion__product"
                                    >
                                        <label>
                                            {field.label}

                                            <Input
                                                value={fieldValue(key)}
                                                readOnly={inherited}
                                                placeholder={
                                                    inherited &&
                                                    commercial[key] == null
                                                        ? "Não definido"
                                                        : "0"
                                                }
                                                onChange={value =>
                                                    update(key, value)
                                                }
                                            />
                                        </label>

                                        <label className="product-form__checkbox">
                                            <input
                                                type="checkbox"
                                                checked={inherited}
                                                disabled={
                                                    !configReady ||
                                                    (
                                                        !inherited &&
                                                        commercial[key] == null
                                                    )
                                                }
                                                onChange={event =>
                                                    changeCommercialMode(
                                                        key,
                                                        event.target.checked
                                                    )
                                                }
                                            />

                                            Utilizar valor da categoria
                                        </label>

                                        <p className="product-form__hint">
                                            {inherited

                                                ? commercial[key] == null

                                                    ? "Defina o valor na categoria ou utilize um valor individual."

                                                    : "Este campo acompanha as alterações da categoria."

                                                : "Valor individual do produto."}
                                        </p>

                                    </div>
                                )
                            })}

                            <div className="product-form__metric">

                                <span>Margem bruta estimada</span>

                                <strong>
                                    {Number.isFinite(margin)
                                        ? `${margin.toFixed(2).replace(".", ",")}%`
                                        : "—"}
                                </strong>

                                <small>
                                    Antes de taxas, impostos e despesas.
                                </small>

                            </div>

                            <h3>Estoque físico</h3>

                            <label>
                                {editing
                                    ? "Estoque atual"
                                    : "Estoque inicial"}

                                <IntegerInput
                                    value={form.stock}
                                    readOnly={editing || fromFactory}
                                    onChange={value =>
                                        update("stock", value)
                                    }
                                />
                            </label>

                            {editing && (
                                <p className="product-form__hint">
                                    Utilize o módulo de movimentações
                                    para alterar o estoque físico.
                                </p>
                            )}

                            <h3>Disponibilidade</h3>

                            <label className="product-form__checkbox">
                                <input
                                    type="checkbox"
                                    checked={form.available}
                                    onChange={event =>
                                        update(
                                            "available",
                                            event.target.checked
                                        )
                                    }
                                />

                                Produto ativo na unidade
                            </label>

                            <label className="product-form__checkbox">
                                <input
                                    type="checkbox"
                                    checked={form.availableOnline}
                                    onChange={event =>
                                        update(
                                            "availableOnline",
                                            event.target.checked
                                        )
                                    }
                                />

                                Disponível no catálogo online
                            </label>

                            <h3>Promoção</h3>

                            <label>
                                Configuração promocional

                                <select
                                    value={form.promotionMode}
                                    onChange={event =>
                                        changePromotionMode(
                                            event.target.value
                                        )
                                    }
                                >
                                    <option value="category">
                                        Utilizar promoção da categoria
                                    </option>

                                    <option value="custom">
                                        Promoção personalizada
                                    </option>

                                    {editing && (
                                        <option value="legacy">
                                            Manter modalidade legada
                                        </option>
                                    )}
                                </select>
                            </label>

                            {form.promotionMode === "legacy" ? (
                                <p className="product-form__hint">
                                    Mantém o comportamento anterior e as
                                    campanhas promocionais existentes.
                                    Selecione Categoria ou Personalizada
                                    para utilizar a nova configuração.
                                </p>
                            ) : (
                                <>
                                    <div className="product-form__grid">

                                        <label>
                                            Preço promocional (R$)

                                            <DecimalInput
                                                value={promotionPrice}
                                                placeholder="0,00"
                                                readOnly={
                                                    form.promotionMode === "category"
                                                }
                                                onChange={value =>
                                                    updatePromotion(
                                                        "promotionalPrice",
                                                        value
                                                    )
                                                }
                                            />
                                        </label>

                                        <label>
                                            Quantidade mínima

                                            <IntegerInput
                                                value={promotionQuantity}
                                                placeholder="0"
                                                readOnly={
                                                    form.promotionMode === "category"
                                                }
                                                onChange={value =>
                                                    updatePromotion(
                                                        "minimumQuantity",
                                                        value
                                                    )
                                                }
                                            />
                                        </label>

                                    </div>

                                    <p className="product-form__hint">

                                        <strong>
                                            {promotionActive
                                                ? "Promoção configurada"
                                                : "Sem promoção padrão"}
                                        </strong>

                                        {" — "}

                                        Se qualquer campo estiver vazio
                                        ou zerado, não haverá promoção
                                        nesta configuração.

                                    </p>

                                </>
                            )}

                        </section>
                    )}

                    {/* INFORMAÇÕES NUTRICIONAIS */}

                    {tab === "nutrition" && (
                        <section className="product-form__section">

                            <h3>Ingredientes e alergênicos</h3>

                            <label>
                                Ingredientes

                                <textarea
                                    value={form.ingredients}
                                    onChange={event =>
                                        update(
                                            "ingredients",
                                            event.target.value
                                        )
                                    }
                                />
                            </label>

                            <div className="product-form__allergens">

                                {allergens.map(allergen => (
                                    <label
                                        key={allergen}
                                        className="product-form__checkbox"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={form.allergy.includes(allergen)}
                                            onChange={() =>
                                                toggleAllergen(allergen)
                                            }
                                        />

                                        {allergen}
                                    </label>
                                ))}

                            </div>

                            <label>
                                Glúten

                                <select
                                    value={form.gluten}
                                    onChange={event =>
                                        update(
                                            "gluten",
                                            event.target.value
                                        )
                                    }
                                >
                                    <option value="">
                                        Selecione conforme o rótulo
                                    </option>

                                    <option value="CONTÉM GLÚTEN">
                                        Contém glúten
                                    </option>

                                    <option value="NÃO CONTÉM GLÚTEN">
                                        Não contém glúten
                                    </option>

                                    <option value="PODE CONTER GLÚTEN">
                                        Pode conter glúten
                                    </option>
                                </select>
                            </label>

                            <h3>Porção</h3>

                            <div className="product-form__grid">

                                <label>
                                    Quantidade

                                    <DecimalInput
                                        value={form.nutrition.portion.amount}
                                        onChange={value =>
                                            updatePortion("amount", value)
                                        }
                                    />
                                </label>

                                <label>
                                    Unidade

                                    <select
                                        value={form.nutrition.portion.unit}
                                        onChange={event =>
                                            updatePortion(
                                                "unit",
                                                event.target.value
                                            )
                                        }
                                    >
                                        <option value="g">g</option>
                                        <option value="ml">ml</option>
                                        <option value="unidade">Unidade</option>
                                    </select>
                                </label>

                            </div>

                            <label>
                                Descrição da porção

                                <input
                                    value={
                                        form.nutrition.portion.description
                                    }
                                    placeholder="Ex.: 1 picolé"
                                    onChange={event =>
                                        updatePortion(
                                            "description",
                                            event.target.value
                                        )
                                    }
                                />
                            </label>

                            <h3>Tabela nutricional</h3>

                            <p className="product-form__hint">
                                Campos não informados permanecerão vazios.
                                Preencha conforme o rótulo do fabricante.
                            </p>

                            <div className="product-form__table-wrapper">

                                <table className="product-form__table">

                                    <thead>
                                        <tr>
                                            <th>Nutriente</th>

                                            <th>
                                                {form.nutrition.portion.unit === "ml"
                                                    ? "100 ml"
                                                    : "100 g"}
                                            </th>

                                            <th>Porção</th>
                                            <th>% VD</th>
                                        </tr>
                                    </thead>

                                    <tbody>

                                        {NUTRIENTS.map(([key, label]) => (
                                            <tr key={key}>

                                                <td>{label}</td>

                                                {[
                                                    "per100g",
                                                    "perPortion",
                                                    "dailyValue"
                                                ].map(field => (
                                                    <td key={field}>

                                                        <DecimalInput
                                                            aria-label={`${label} - ${field}`}
                                                            value={
                                                                form.nutrition.values[key][field]
                                                            }
                                                            onChange={value =>
                                                                updateNutrition(
                                                                    key,
                                                                    field,
                                                                    value
                                                                )
                                                            }
                                                        />

                                                    </td>
                                                ))}

                                            </tr>
                                        ))}

                                    </tbody>
                                </table>

                            </div>

                        </section>
                    )}

                </fieldset>
            </div>

            {categoryError && (
                <div className="product-form__error" role="alert">

                    <p>{categoryError}</p>

                    <button
                        type="button"
                        className="confirmation__cancel"
                        disabled={busy}
                        onClick={() =>
                            setReload(value => value + 1)
                        }
                    >
                        Recarregar categoria
                    </button>

                </div>
            )}

            {error && (
                <p className="product-form__error" role="alert">
                    {error}
                </p>
            )}

            <footer className="product-form__footer">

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
                    disabled={busy || !configReady}
                >
                    {saving
                        ? "Salvando..."
                        : editing
                            ? "Salvar alterações"
                            : "Cadastrar produto"}
                </button>

            </footer>

        </form>
    )
}
