
import { useState } from "react"


// =====================================
// FUNÇÕES AUXILIARES
// =====================================

function decimalText(value) {
    return value === null || value === undefined
        ? ""
        : String(value).replace(".", ",")
}

function money(value) {
    return Number(value || 0).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    )
}

function initialPromotion(promotion) {
    return {
        promotionalPrice: decimalText(
            promotion?.promotionalPrice
        ),

        minimumQuantity: String(
            promotion?.minimumQuantity || ""
        )
    }
}

function normalizePromotion(promotion) {
    const priceText =
        String(promotion.promotionalPrice).trim()

    const quantityText =
        String(promotion.minimumQuantity).trim()

    if (
        priceText &&
        !/^\d+(?:[.,]\d{1,2})?$/.test(priceText)
    ) {
        throw new Error("Preço promocional inválido")
    }

    if (
        quantityText &&
        !/^\d+$/.test(quantityText)
    ) {
        throw new Error("Quantidade mínima inválida")
    }

    const price = Number(
        priceText.replace(",", ".")
    )

    const quantity = Number(quantityText)

    if (
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isSafeInteger(Math.round(price * 100)) ||
        !Number.isSafeInteger(quantity) ||
        quantity < 0
    ) {
        throw new Error("Configuração promocional inválida")
    }

    if (price === 0 || quantity === 0) {
        return {
            promotionalPrice: null,
            minimumQuantity: 0
        }
    }

    return {
        promotionalPrice: price,
        minimumQuantity: quantity
    }
}

function promotionText(promotion) {
    try {
        const config = normalizePromotion(promotion)

        if (
            !config.promotionalPrice ||
            !config.minimumQuantity
        ) {
            return "Sem promoção"
        }

        return (
            `${money(config.promotionalPrice)} ` +
            `a partir de ${config.minimumQuantity} un.`
        )

    } catch {
        return "Configuração inválida"
    }
}

function initialProducts(category) {
    return (category?.products || []).map(product => ({
        ...product,

        promotionMode:
            product.promotionMode || "legacy",

        customPromotion: initialPromotion(
            product.customPromotion
        )
    }))
}

// =====================================
// CAMPOS PROMOCIONAIS
// =====================================

function PromotionFields({
    promotion,
    onChange,
    busy
}) {
    return (
        <div className="category-promotion__fields">

            <label className="category-form__field">

                Preço promocional (R$)

                <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={promotion.promotionalPrice}
                    disabled={busy}
                    onChange={event => {
                        const value = event.target.value

                        if (/^\d*(?:[.,]\d{0,2})?$/.test(value)) {
                            onChange({
                                ...promotion,
                                promotionalPrice: value
                            })
                        }
                    }}
                />

            </label>

            <label className="category-form__field">

                Quantidade mínima

                <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={promotion.minimumQuantity}
                    disabled={busy}
                    onChange={event => {
                        const value = event.target.value

                        if (/^\d*$/.test(value)) {
                            onChange({
                                ...promotion,
                                minimumQuantity: value
                            })
                        }
                    }}
                />

            </label>

        </div>
    )
}

// =====================================
// FORMULÁRIO DE CATEGORIA
// =====================================

export default function CategoryForm({
    category = null,
    onSave,
    onCancel,
    busy = false,
    error = ""
}) {
    const editing = Boolean(category?.registered)

    const [tab, setTab] = useState("general")

    const [name, setName] = useState(
        category?.name || ""
    )

    const [description, setDescription] = useState(
        category?.description || ""
    )

    const [sortOrder, setSortOrder] = useState(
        String(category?.sortOrder ?? 0)
    )

    const [promotion, setPromotion] = useState(
        () => initialPromotion(category?.promotion)
    )

    const [products, setProducts] = useState(
        () => initialProducts(category)
    )

    const [search, setSearch] = useState("")

    const [localError, setLocalError] = useState("")

    const inheritedCount = products.filter(
        product => product.promotionMode === "category"
    ).length

    const customCount = products.filter(
        product => product.promotionMode === "custom"
    ).length

    const legacyCount = products.filter(
        product => product.promotionMode === "legacy"
    ).length

    const filtered = products.filter(product =>
        product.name.toLocaleLowerCase("pt-BR")
            .includes(
                search.toLocaleLowerCase("pt-BR").trim()
            )
    )

    // =====================================
    // ATUALIZAR PRODUTO
    // =====================================

    function updateProduct(storeProductId, changes) {
        setProducts(current =>
            current.map(product =>
                product.storeProductId === storeProductId

                    ? { ...product, ...changes }

                    : product
            )
        )

        setLocalError("")
    }

    // =====================================
    // VINCULAR PRODUTOS ANTIGOS
    // =====================================

    function inheritLegacyProducts() {
        setProducts(current =>
            current.map(product =>
                product.promotionMode === "legacy"

                    ? {
                        ...product,
                        promotionMode: "category"
                    }

                    : product
            )
        )

        setLocalError("")
    }

    // =====================================
    // CONFIGURAÇÕES MODIFICADAS
    // =====================================

    function getProductUpdates() {
        const originals = new Map(
            initialProducts(category).map(product => [
                product.storeProductId,
                product
            ])
        )

        return products.flatMap(product => {
            const original = originals.get(
                product.storeProductId
            )

            if (!original) return []

            const modeChanged =
                original.promotionMode !==
                product.promotionMode

            const customChanged =
                product.promotionMode === "custom" &&
                (
                    original.customPromotion.promotionalPrice !==
                        product.customPromotion.promotionalPrice ||

                    original.customPromotion.minimumQuantity !==
                        product.customPromotion.minimumQuantity
                )

            if (!modeChanged && !customChanged) {
                return []
            }

            return [{
                storeProductId: product.storeProductId,

                promotionMode: product.promotionMode,

                ...(product.promotionMode === "custom" && {
                    customPromotion: normalizePromotion(
                        product.customPromotion
                    )
                })
            }]
        })
    }

    // =====================================
    // SALVAR
    // =====================================

    function handleSubmit(event) {
        event.preventDefault()

        if (busy) return

        setLocalError("")

        let payload

        try {
            if (
                !name.trim() ||
                (!category && name.trim().length > 120)
            ) {
                setTab("general")

                throw new Error(
                    "Informe um nome de categoria válido"
                )
            }

            if (description.length > 500) {
                setTab("general")

                throw new Error(
                    "Descrição muito longa"
                )
            }

            if (
                !/^\d+$/.test(sortOrder) ||
                !Number.isSafeInteger(Number(sortOrder)) ||
                Number(sortOrder) < 0 ||
                Number(sortOrder) > 9999
            ) {
                setTab("general")

                throw new Error(
                    "Ordem de exibição inválida"
                )
            }

            let normalizedPromotion

            try {
                normalizedPromotion =
                    normalizePromotion(promotion)

            } catch (error) {
                setTab("promotion")
                throw error
            }

            let productUpdates

            try {
                productUpdates = getProductUpdates()

            } catch (error) {
                setTab("products")
                throw error
            }

            payload = {
                description: description.trim(),

                sortOrder: Number(sortOrder),

                promotion: normalizedPromotion,

                productUpdates
            }

            if (!editing) {
                payload.name = category
                    ? category.name
                    : name.trim()
            }

        } catch (error) {
            setLocalError(error.message)
            return
        }

        onSave(payload)
    }

    // =====================================
    // ABAS
    // =====================================

    const tabs = [
        {
            id: "general",
            label: "Informações gerais"
        },
        {
            id: "promotion",
            label: "Promoção padrão"
        },
        {
            id: "products",
            label: `Produtos (${products.length})`
        }
    ]

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (

        <form
            className="category-form category-form--promotion"
            onSubmit={handleSubmit}
            noValidate
        >

            <nav
                className="category-promotion__tabs"
                aria-label="Configurações da categoria"
            >

                {tabs.map(item => (
                    <button
                        key={item.id}
                        type="button"
                        disabled={busy}
                        aria-pressed={tab === item.id}
                        className={
                            "category-promotion__tab" +
                            (
                                tab === item.id
                                    ? " category-promotion__tab--active"
                                    : ""
                            )
                        }
                        onClick={() => setTab(item.id)}
                    >
                        {item.label}
                    </button>
                ))}

            </nav>

            <div className="category-promotion__body">

                {/* INFORMAÇÕES GERAIS */}

                {tab === "general" && (

                    <section className="category-promotion__section">

                        <label className="category-form__field">

                            Nome da categoria

                            <input
                                type="text"
                                value={name}
                                readOnly={Boolean(category)}
                                disabled={busy}
                                maxLength={category ? undefined : 120}
                                onChange={event =>
                                    setName(event.target.value)
                                }
                            />

                        </label>

                        {category && (
                            <p className="category-form__hint">

                                O nome permanece vinculado aos
                                produtos existentes.

                            </p>
                        )}

                        <label className="category-form__field">

                            Descrição (opcional)

                            <textarea
                                value={description}
                                maxLength={500}
                                disabled={busy}
                                onChange={event =>
                                    setDescription(event.target.value)
                                }
                            />

                        </label>

                        <label className="category-form__field">

                            Ordem de exibição

                            <input
                                type="number"
                                min="0"
                                max="9999"
                                step="1"
                                value={sortOrder}
                                disabled={busy}
                                onChange={event =>
                                    setSortOrder(event.target.value)
                                }
                            />

                        </label>

                        <div className="category-form__count">

                            <span>Produtos vinculados</span>

                            <strong>
                                {products.length}
                            </strong>

                        </div>

                    </section>

                )}

                {/* PROMOÇÃO PADRÃO */}

                {tab === "promotion" && (

                    <section className="category-promotion__section">

                        <h3>Promoção padrão da categoria</h3>

                        <p className="category-form__hint">

                            Todo novo produto criado nesta categoria
                            seguirá automaticamente esta configuração.

                        </p>

                        <PromotionFields
                            promotion={promotion}
                            onChange={setPromotion}
                            busy={busy}
                        />

                        <div className="category-promotion__summary">

                            <span>Configuração promocional</span>

                            <strong>
                                {promotionText(promotion)}
                            </strong>

                        </div>

                        <p className="category-form__hint">

                            Se qualquer campo estiver vazio ou
                            zerado, a promoção padrão ficará
                            desativada.

                        </p>

                        <p className="category-form__hint">

                            A quantidade mínima considera a soma
                            dos produtos participantes da categoria.

                            A promoção será aplicada tanto no
                            catálogo online quanto no futuro PDV,
                            desde que seja mais vantajosa que
                            o preço normal.

                        </p>

                        <div className="category-form__count">

                            <span>Produtos que herdam a promoção</span>

                            <strong>{inheritedCount}</strong>

                        </div>

                    </section>

                )}

                {/* PRODUTOS DA CATEGORIA */}

                {tab === "products" && (

                    <section className="category-promotion__section">

                        <div className="category-promotion__metrics">

                            <div>
                                <span>Categoria</span>
                                <strong>{inheritedCount}</strong>
                            </div>

                            <div>
                                <span>Personalizada</span>
                                <strong>{customCount}</strong>
                            </div>

                            <div>
                                <span>Legada</span>
                                <strong>{legacyCount}</strong>
                            </div>

                        </div>

                        {legacyCount > 0 && (

                            <div className="category-promotion__migration">

                                <p className="category-form__hint">

                                    Vincule os produtos antigos
                                    à promoção da categoria.
                                    As exceções personalizadas
                                    serão preservadas.

                                </p>

                                <button
                                    type="button"
                                    className="settings__button-secondary"
                                    disabled={busy}
                                    onClick={inheritLegacyProducts}
                                >
                                    Vincular produtos antigos
                                </button>

                            </div>

                        )}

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
                                className="category-promotion__product"
                                key={product.storeProductId}
                            >

                                <div className="category-promotion__product-header">

                                    <div>

                                        <strong>{product.name}</strong>

                                        <span>
                                            Venda: {money(product.price)}
                                        </span>

                                    </div>

                                    <select
                                        aria-label={
                                            `Promoção de ${product.name}`
                                        }
                                        value={product.promotionMode}
                                        disabled={busy}
                                        onChange={event =>
                                            updateProduct(
                                                product.storeProductId,
                                                {
                                                    promotionMode:
                                                        event.target.value
                                                }
                                            )
                                        }
                                    >

                                        <option value="category">
                                            Categoria
                                        </option>

                                        <option value="custom">
                                            Personalizada
                                        </option>

                                        <option value="legacy">
                                            Legada
                                        </option>

                                    </select>

                                </div>

                                {product.promotionMode === "category" && (

                                    <p className="category-form__hint">

                                        {promotionText(promotion)}

                                    </p>

                                )}

                                {product.promotionMode === "legacy" && (

                                    <p className="category-form__hint">

                                        Mantém o comportamento
                                        promocional anterior.

                                    </p>

                                )}

                                {product.promotionMode === "custom" && (

                                    <>

                                        <PromotionFields
                                            promotion={
                                                product.customPromotion
                                            }
                                            busy={busy}
                                            onChange={value =>
                                                updateProduct(
                                                    product.storeProductId,
                                                    {
                                                        customPromotion: value
                                                    }
                                                )
                                            }
                                        />

                                        <p className="category-form__hint">

                                            {promotionText(
                                                product.customPromotion
                                            )}

                                        </p>

                                    </>

                                )}

                            </article>

                        ))}

                        {filtered.length === 0 && (

                            <p className="category-form__hint">

                                Nenhum produto encontrado.

                            </p>

                        )}

                        <p className="category-form__hint">

                            As alterações nos produtos somente
                            serão aplicadas ao salvar.

                        </p>

                    </section>

                )}

            </div>

            {(localError || error) && (

                <p
                    className="settings__error"
                    role="alert"
                >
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
                    {busy
                        ? "Salvando..."
                        : editing
                            ? "Salvar alterações"
                            : "Cadastrar categoria"}
                </button>

            </div>

        </form>

    )
}
