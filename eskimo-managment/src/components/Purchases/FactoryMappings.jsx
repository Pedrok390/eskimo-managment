import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiLink,
    FiSearch,
    FiRefreshCw,
    FiCheckCircle,
    FiAlertTriangle,
    FiPackage
} from "react-icons/fi"

import purchasesApi from "../../utils/purchasesApi"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"
import Popup from "../Popup/Popup"

import AddProduct from
    "../Popup/components/AddProduct/AddProduct"

import productsApi from
    "../../utils/productsApi"

const statusNames = {
    linked: "Vinculado",
    unlinked: "Sem vinculação",
    review: "Revisão necessária"
}

const issueNames = {
    internal_product_missing:
        "Produto interno não encontrado",

    internal_product_changed:
        "Cadastro interno alterado",

    description_changed:
        "Descrição da fábrica alterada",

    packaging_changed:
        "Quantidade por embalagem alterada"
}

const PAGE_SIZE = 25

function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

function formatNumber(value) {
    return Number.isFinite(value)
        ? value.toLocaleString("pt-BR")
        : "—"
}

function Button({ children, primary, ...props }) {
    return (
        <button
            type="button"
            {...props}
            className={
                "purchases__button" +
                (primary
                    ? " purchases__button_primary"
                    : "")
            }
        >
            {children}
        </button>
    )
}

function Notice({ error, children }) {
    return (
        <div
            role={error ? "alert" : "status"}
            className={
                "purchases__notice" +
                (error
                    ? " purchases__notice_error"
                    : "")
            }
        >
            {children}
        </div>
    )
}

// =====================================
// INDICADORES
// =====================================

function MappingMetrics({ summary }) {
    return (
        <section className="purchases__metrics">

            {[
                ["Produtos da fábrica",
                    summary.totalProducts],

                ["Vinculados",
                    summary.linkedProducts],

                ["Sem vinculação",
                    summary.unlinkedProducts],

                ["Em revisão",
                    summary.reviewProducts]
            ].map(([label, value]) => (

                <article
                    className="purchases__metric"
                    key={label}
                >
                    <span>{label}</span>

                    <strong>
                        {formatNumber(value)}
                    </strong>
                </article>

            ))}
        </section>
    )
}

// =====================================
// SELETOR DE PRODUTOS INTERNOS
// =====================================

function ProductPicker({
    catalog,
    selectedId,
    onSelect,
    disabled
}) {
    const [query, setQuery] = useState("")
    const [page, setPage] = useState(0)

    const search = normalize(query)

    const filtered = catalog.filter(item =>
        normalize(
            item.name + " " + item.category
        ).includes(search)
    )

    const size = 30

    const lastPage = Math.max(
        0,
        Math.ceil(filtered.length / size) - 1
    )

    const currentPage = Math.min(page, lastPage)

    const visible = filtered.slice(
        currentPage * size,
        (currentPage + 1) * size
    )

    return (
        <section className="factory-mappings__picker">

            <label className="purchases__search">

                <FiSearch />

                <input
                    value={query}
                    disabled={disabled}
                    placeholder="Buscar nome ou categoria"
                    aria-label="Buscar produto interno"
                    onChange={e => {
                        setQuery(e.target.value)
                        setPage(0)
                    }}
                />

            </label>

            <small>
                {filtered.length} produtos encontrados
            </small>

            <div className="factory-mappings__picker-list">

                {visible.map(item => (

                    <button
                        type="button"
                        key={item.storeProductId}
                        disabled={disabled}
                        aria-pressed={
                            selectedId === item.storeProductId
                        }
                        className={
                            "factory-mappings__option" +
                            (
                                selectedId === item.storeProductId
                                    ? " is-selected"
                                    : ""
                            )
                        }
                        onClick={() =>
                            onSelect(item.storeProductId)
                        }
                    >

                        <div>
                            <strong>{item.name}</strong>

                            <small>
                                {item.category}
                                {!item.available
                                    ? " — Inativo na loja"
                                    : ""}
                            </small>
                        </div>

                        {selectedId === item.storeProductId
                            ? <FiCheckCircle />
                            : <FiPackage />}

                    </button>

                ))}

                {!visible.length && (
                    <Notice>
                        Nenhum produto interno encontrado.
                    </Notice>
                )}

            </div>

            {filtered.length > size && (

                <div className="factory-mappings__pagination">

                    <Button
                        disabled={
                            disabled ||
                            currentPage === 0
                        }
                        onClick={() =>
                            setPage(currentPage - 1)
                        }
                    >
                        Anterior
                    </Button>

                    <small>
                        Página {currentPage + 1}
                        {" de "}
                        {lastPage + 1}
                    </small>

                    <Button
                        disabled={
                            disabled ||
                            currentPage === lastPage
                        }
                        onClick={() =>
                            setPage(currentPage + 1)
                        }
                    >
                        Próxima
                    </Button>

                </div>

            )}

        </section>
    )
}

// =====================================
// POPUP DE VINCULACAO
// =====================================

function MappingForm({
    item,
    catalog,
    busy,
    onSave,
    onClose,
    onCreateProduct,
    preselectedId = ""
}) {

    const product = item.factoryProduct

    const existing =
        item.mapping?.active
            ? item.mapping
            : null

    const packagingChanged =
        item.issues.includes("packaging_changed")

    const [selectedId, setSelectedId] = useState(
        preselectedId ||
        (
            existing
                ? item.internalProduct?.storeProductId || ""
                : ""
        )
    )

    const [quantity, setQuantity] = useState(
        preselectedId
            ? String(product.unitsPerCrate)
            : packagingChanged
                ? ""
                : String(
                    existing?.stockUnitsPerCrate ??
                    product.unitsPerCrate
                )
    )

    const [confirmed, setConfirmed] = useState(false)

    const selected = catalog.find(
        entry => entry.storeProductId === selectedId
    )

    const numericQuantity = Number(quantity)

    const validQuantity =
        /^\d+$/.test(quantity) &&
        Number.isSafeInteger(numericQuantity) &&
        numericQuantity >= 1 &&
        numericQuantity <= 100000

    const canSave = Boolean(
        selected &&
        validQuantity &&
        confirmed &&
        !busy
    )

    function selectProduct(id) {

        if (id !== selectedId) {
            setSelectedId(id)

            setQuantity(
                String(product.unitsPerCrate)
            )

            setConfirmed(false)
        }
    }

    return (
        <form
            className="factory-mappings__form"
            onSubmit={e => {
                e.preventDefault()

                if (!canSave) return

                onSave({
                    action: "link",

                    storeProductId: selectedId,

                    stockUnitsPerCrate:
                        numericQuantity
                })
            }}
        >

            <div className="factory-mappings__source">

                <small>
                    Produto da fábrica · {product.factoryCode}
                </small>

                <h3>{product.description}</h3>

                <p>
                    {formatNumber(product.unitsPerCrate)}
                    {" unidades por engradado"}
                </p>

            </div>

            {item.issues.length > 0 && (

                <Notice error>
                    {item.issues.map(issue => (
                        <p key={issue}>
                            {issueNames[issue] || issue}
                        </p>
                    ))}
                </Notice>

            )}

            {existing && (

                <Notice>
                    Conversão anteriormente confirmada:
                    {" "}
                    {formatNumber(existing.stockUnitsPerCrate)}
                    {" unidades de estoque por engradado."}
                </Notice>

            )}

            {item.suggestions.length > 0 && (

                <section className="factory-mappings__suggestions">

                    <h3>Sugestões do sistema</h3>

                    <small>
                        Compare o sabor, o tipo e a embalagem.
                        A pontuação indica apenas similaridade textual.
                    </small>

                    {item.suggestions.map(suggestion => (

                        <button
                            type="button"
                            key={suggestion.storeProductId}
                            disabled={busy}
                            aria-pressed={
                                selectedId === suggestion.storeProductId
                            }
                            className={
                                "factory-mappings__option" +
                                (
                                    selectedId === suggestion.storeProductId
                                        ? " is-selected"
                                        : ""
                                )
                            }
                            onClick={() =>
                                selectProduct(
                                    suggestion.storeProductId
                                )
                            }
                        >

                            <div>
                                <strong>{suggestion.name}</strong>

                                <small>
                                    {suggestion.category}
                                    {!suggestion.available
                                        ? " — Inativo na loja"
                                        : ""}
                                </small>
                            </div>

                            <span>
                                {suggestion.score}/100
                            </span>

                        </button>

                    ))}

                </section>

            )}

            <h3>Selecionar produto manualmente</h3>

            <ProductPicker
                catalog={catalog}
                selectedId={selectedId}
                onSelect={selectProduct}
                disabled={busy}
            />

            <section className="factory-mappings__create-product">

                <div>
                    <strong>Produto ainda não cadastrado?</strong>

                    <small>
                        Pesquise primeiro o catálogo para evitar
                        cadastros duplicados.
                    </small>
                </div>

                <Button
                    disabled={busy}
                    onClick={onCreateProduct}
                >
                    + Cadastrar novo produto
                </Button>

            </section>

            {selected && (

                <section className="factory-mappings__conversion">

                    <FactoryLinkedCostPreview

                        product={product}

                        quantity={quantity}

                    />



                    <small>Produto selecionado</small>

                    <h3>{selected.name}</h3>

                    <p>{selected.category}</p>

                    {!selected.available && (
                        <Notice>
                            Este produto está inativo na loja.
                            A vinculação não irá reativá-lo.
                        </Notice>
                    )}

                    <label>
                        <strong>
                            Unidades de estoque por engradado
                        </strong>

                        <input
                            type="number"
                            min="1"
                            max="100000"
                            step="1"
                            required
                            value={quantity}
                            disabled={busy}
                            onChange={e => {
                                setQuantity(e.target.value)
                                setConfirmed(false)
                            }}
                        />
                    </label>

                    <Button
                        disabled={busy}
                        onClick={() => {
                            setQuantity(
                                String(product.unitsPerCrate)
                            )

                            setConfirmed(false)
                        }}
                    >
                        Usar quantidade da fábrica
                    </Button>

                    {validQuantity && (

                        <div className="factory-mappings__equation">

                            <div>
                                <strong>1</strong>
                                <small>Engradado</small>
                            </div>

                            <FiLink />

                            <div>
                                <strong>
                                    {formatNumber(numericQuantity)}
                                </strong>
                                <small>Unidades no estoque</small>
                            </div>

                        </div>

                    )}

                    <small>
                        Informe quantas unidades do produto
                        interno correspondem a um engradado
                        da fábrica.
                    </small>

                </section>

            )}

            <label className="purchases__confirmation">

                <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={
                        busy ||
                        !selected ||
                        !validQuantity
                    }
                    onChange={e =>
                        setConfirmed(e.target.checked)
                    }
                />

                Confirmo que o produto e a conversão
                de unidades estão corretos.

            </label>

            <div className="purchases__actions">

                <Button
                    disabled={busy}
                    onClick={onClose}
                >
                    Cancelar
                </Button>

                <Button
                    primary
                    type="submit"
                    disabled={!canSave}
                >
                    {busy
                        ? "Salvando..."
                        : "Confirmar vinculação"}
                </Button>

            </div>

        </form>
    )
}

// =====================================
// DESATIVAR VINCULACAO
// =====================================

function UnlinkForm({
    item,
    busy,
    onSave,
    onClose
}) {

    const [confirmed, setConfirmed] = useState(false)

    return (
        <div className="factory-mappings__form">

            <Notice>
                A vinculação do produto abaixo será
                desativada. Nenhum produto do catálogo
                será excluído e o estoque permanecerá
                inalterado.
            </Notice>

            <h3>{item.factoryProduct.description}</h3>

            <p>
                Produto interno:
                {" "}
                {item.internalProduct?.name ||
                    "Cadastro não encontrado"}
            </p>

            <label className="purchases__confirmation">

                <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={busy}
                    onChange={e =>
                        setConfirmed(e.target.checked)
                    }
                />

                Confirmo a desativação da vinculação.

            </label>

            <div className="purchases__actions">

                <Button
                    disabled={busy}
                    onClick={onClose}
                >
                    Cancelar
                </Button>

                <Button
                    primary
                    disabled={busy || !confirmed}
                    onClick={() =>
                        onSave({ action: "unlink" })
                    }
                >
                    {busy
                        ? "Salvando..."
                        : "Desativar vinculação"}
                </Button>

            </div>
        </div>
    )
}

// =====================================
// PAGINA DE VINCULACOES
// =====================================

export default function FactoryMappings({
    storeId,
    supplier
}) {

    const supplierId = supplier._id

    const {
        currentUser,
        selectedStore
    } = useContext(CurrentUserContext)

    const canManageMappings =
        currentUser?.role === "owner"

    const [data, setData] = useState(null)

    const [loading, setLoading] = useState(true)
    const [revision, setRevision] = useState(0)

    const [query, setQuery] = useState("")
    const [status, setStatus] = useState("all")
    const [availability, setAvailability] = useState("all")
    const [page, setPage] = useState(0)

    const [modal, setModal] = useState(null)
    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")
    const [notice, setNotice] = useState(null)

    const lock = useRef(false)

    const creatingProduct = useRef(false)

    const pendingProduct = useRef(null)

    useEffect(() => {

        const controller = new AbortController()
        let active = true

        setLoading(true)
        setData(null)
        setError("")

        purchasesApi.getMappings(
            storeId,
            supplierId,
            controller.signal
        )
            .then(result => {

                if (!active) return

                if (
                    String(result.storeId) !== String(storeId) ||
                    String(result.supplierId) !== String(supplierId) ||
                    !result.template?._id ||
                    !result.summary ||
                    !Array.isArray(result.items) ||
                    !Array.isArray(result.catalog)
                ) {
                    throw new Error(
                        "Resposta de vinculações inválida."
                    )
                }

                setData(result)

                const pending = pendingProduct.current

                if (pending) {

                    pendingProduct.current = null

                    const source = result.items.find(item =>
                        item.factoryProduct.factoryCode ===
                            pending.factoryCode
                    )

                    const target = result.catalog.find(item =>
                        item.storeProductId ===
                            pending.storeProductId
                    )

                    const sameTemplate =
                        result.template._id ===
                            pending.templateId

                    const sameMapping =
                        (source?.mapping?.revision ?? null) ===
                            pending.expectedRevision

                    if (
                        source &&
                        target &&
                        sameTemplate &&
                        sameMapping
                    ) {

                        setModal({
                            type: "link",
                            item: source,
                            preselectedId:
                                target.storeProductId
                        })

                    } else {

                        setNotice({
                            error: true,

                            text:
                                "O produto foi cadastrado, mas o " +
                                "modelo ou a vinculação mudou. " +
                                "Selecione o produto manualmente."
                        })
                    }
                }
            })
            .catch(error => {
                if (active) {
                    setError(error.message)
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false)
                }
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [storeId, supplierId, revision])

    function refresh() {
        setRevision(value => value + 1)
    }

    function closeModal() {
        if (!lock.current) {
            setModal(null)
        }
    }

    function openModal(type, item) {

        if (!canManageMappings) return

        setNotice(null)
        setModal({ type, item })
    }

    function openCreateProduct() {

        if (
            !canManageMappings ||
            lock.current ||
            !modal ||
            modal.type !== "link" ||
            !supplier.active
        ) return

        setModal({
            type: "create",
            item: modal.item
        })
    }

    function cancelCreateProduct() {

        if (lock.current || !modal) return

        setModal({
            type: "link",
            item: modal.item
        })
    }

    function handleProductBusy(value) {

        lock.current = Boolean(value)

        setBusy(Boolean(value))
    }

    async function saveNewProduct(payload) {

        if (
            !canManageMappings ||
            creatingProduct.current ||
            !data ||
            modal?.type !== "create" ||
            !supplier.active
        ) {
            throw new Error(
                "Cadastro indisponível."
            )
        }

        if (
            !(payload instanceof FormData) ||
            payload.get("storeId") !== storeId
        ) {
            throw new Error(
                "Unidade do cadastro inválida."
            )
        }

        const item = modal.item

        // Garantia adicional: nenhum produto
        // criado pelo fluxo de compras entra
        // com mercadorias em estoque.

        payload.set("stock", "0")

        creatingProduct.current = true

        try {

            const saved =
                await productsApi.createProduct(
                    payload
                )

            if (
                !saved?._id ||
                !saved.product?._id ||
                String(saved.store) !== String(storeId)
            ) {
                throw new Error(
                    "Resposta de cadastro incompatível."
                )
            }

            pendingProduct.current = {
                factoryCode:
                    item.factoryProduct.factoryCode,

                storeProductId:
                    String(saved._id),

                templateId:
                    data.template._id,

                expectedRevision:
                    item.mapping?.revision ?? null
            }

            setModal(null)

            setNotice({
                error: false,

                text:
                    "Produto cadastrado. Confira e confirme " +
                    "a vinculação e a conversão de unidades."
            })

            refresh()

        } catch (error) {

            // Evitar novo cadastro imediato quando
            // o resultado da requisição é incerto.

            pendingProduct.current = null

            setModal(null)

            setNotice({
                error: true,

                text:
                    error.message +
                    " Confira o catálogo atualizado antes " +
                    "de tentar cadastrar novamente."
            })

            refresh()

        } finally {

            creatingProduct.current = false
        }
    }

    async function save(actionData) {

        if (
            !canManageMappings ||
            lock.current ||
            !modal ||
            !data ||
            !supplier.active
        ) return

        lock.current = true

        setBusy(true)
        setNotice(null)

        const item = modal.item

        try {

            const result =
                await purchasesApi.saveMapping(
                    storeId,
                    supplierId,
                    item.factoryProduct.factoryCode,

                    {
                        ...actionData,

                        templateId:
                            data.template._id,

                        expectedRevision:
                            item.mapping?.revision ?? null
                    }
                )

            setNotice({
                error: false,

                text: result.message ||
                    "Vinculação atualizada."
            })

        } catch (error) {

            setNotice({
                error: true,

                text:
                    error.message +
                    " Confira o estado atualizado antes de tentar novamente."
            })

        } finally {

            setModal(null)

            refresh()

            lock.current = false
            setBusy(false)
        }
    }

    if (loading) {
        return (
            <Notice>
                Carregando vinculações e sugestões...
            </Notice>
        )
    }

    if (error || !data) {
        return (
            <section className="purchases__panel">

                {notice && (
                    <Notice error={notice.error}>
                        {notice.text}
                    </Notice>
                )}

                <Notice error>
                    {error ||
                        "Não foi possível carregar as vinculações."}
                </Notice>

                <Button onClick={refresh}>
                    <FiRefreshCw />
                    Tentar novamente
                </Button>

            </section>
        )
    }

    const search = normalize(query)

    const filtered = data.items.filter(item => {

        const product = item.factoryProduct

        const matchesText = normalize(
            product.factoryCode + " " +
            product.description + " " +
            (item.internalProduct?.name || "")
        ).includes(search)

        const matchesStatus =
            status === "all" ||
            item.status === status

        const matchesAvailability =
            availability === "all" ||
            (
                availability === "available" &&
                product.available
            ) ||
            (
                availability === "unavailable" &&
                !product.available
            )

        return (
            matchesText &&
            matchesStatus &&
            matchesAvailability
        )
    })

    const lastPage = Math.max(
        0,
        Math.ceil(filtered.length / PAGE_SIZE) - 1
    )

    const currentPage = Math.min(page, lastPage)

    const visible = filtered.slice(
        currentPage * PAGE_SIZE,
        (currentPage + 1) * PAGE_SIZE
    )

    return (
        <>

            <section className="purchases__panel">

                <header className="purchases__heading">

                    <div>
                        <h2>Vinculação de produtos</h2>

                        <p>
                            Modelo vigente:
                            {" versão "}
                            {data.template.version}
                        </p>
                    </div>

                    <Button
                        disabled={busy}
                        onClick={refresh}
                    >
                        <FiRefreshCw />
                        Atualizar
                    </Button>

                </header>

                <MappingMetrics summary={data.summary} />

                {!canManageMappings && (
                    <Notice>
                        Modo de consulta. Somente o
                        proprietário pode alterar
                        as vinculações.
                    </Notice>
                )}

                <Notice>
                    Vincular produtos não altera o estoque.
                    As conversões serão utilizadas no
                    recebimento físico dos pedidos.
                </Notice>

                {!supplier.active && (
                    <Notice error>
                        Fornecedor inativo.
                        As vinculações estão disponíveis
                        apenas para consulta.
                    </Notice>
                )}

            </section>

            {notice && (
                <Notice error={notice.error}>
                    {notice.text}
                </Notice>
            )}

            <section className="purchases__panel">

                <div className="factory-mappings__filters">

                    <label>
                        <span>Buscar produto</span>

                        <input
                            value={query}
                            placeholder="Nome ou código"
                            onChange={e => {
                                setQuery(e.target.value)
                                setPage(0)
                            }}
                        />
                    </label>

                    <label>
                        <span>Situação da vinculação</span>

                        <select
                            value={status}
                            onChange={e => {
                                setStatus(e.target.value)
                                setPage(0)
                            }}
                        >
                            <option value="all">Todos</option>

                            <option value="linked">
                                Vinculados
                            </option>

                            <option value="unlinked">
                                Sem vinculação
                            </option>

                            <option value="review">
                                Em revisão
                            </option>
                        </select>
                    </label>

                    <label>
                        <span>Disponibilidade na fábrica</span>

                        <select
                            value={availability}
                            onChange={e => {
                                setAvailability(e.target.value)
                                setPage(0)
                            }}
                        >
                            <option value="all">Todos</option>

                            <option value="available">
                                Disponíveis
                            </option>

                            <option value="unavailable">
                                Indisponíveis
                            </option>
                        </select>
                    </label>

                </div>

                <small>
                    {filtered.length} de {data.items.length} produtos
                </small>

                <div className="factory-mappings__list">

                    {visible.map(item => {

                        const product = item.factoryProduct

                        return (

                            <article
                                className="factory-mappings__item"
                                key={product.factoryCode}
                            >

                                <div className="factory-mappings__item-source">

                                    <small>
                                        Código {product.factoryCode}
                                    </small>

                                    <strong>
                                        {product.description}
                                    </strong>

                                    <small>
                                        {formatNumber(product.unitsPerCrate)}
                                        {" unidades/engradado"}
                                    </small>

                                    {!product.available && (
                                        <span className="factory-mappings__unavailable">
                                            Indisponível na fábrica
                                        </span>
                                    )}

                                </div>

                                <div className="factory-mappings__item-link">

                                    <span
                                        className={
                                            "factory-mappings__status " +
                                            "factory-mappings__status_" +
                                            item.status
                                        }
                                    >
                                        {statusNames[item.status] ||
                                            item.status}
                                    </span>

                                    {item.mapping?.active ? (

                                        <>
                                            <strong>
                                                {item.internalProduct?.name ||
                                                    "Produto não encontrado"}
                                            </strong>

                                            <small>
                                                {formatNumber(
                                                    item.mapping.stockUnitsPerCrate
                                                )}
                                                {" unidades de estoque/engradado"}
                                            </small>
                                        </>

                                    ) : item.suggestions.length ? (

                                        <>
                                            <small>Sugestão principal</small>

                                            <strong>
                                                {item.suggestions[0].name}
                                            </strong>

                                            <small>
                                                Similaridade:
                                                {" "}
                                                {item.suggestions[0].score}/100
                                            </small>
                                        </>

                                    ) : (

                                        <small>
                                            Nenhuma sugestão encontrada.
                                            Selecione manualmente.
                                        </small>

                                    )}

                                    {item.issues.map(issue => (

                                        <small
                                            className="factory-mappings__issue"
                                            key={issue}
                                        >
                                            <FiAlertTriangle />

                                            {issueNames[issue] || issue}
                                        </small>

                                    ))}

                                </div>

                                {canManageMappings && (
                                    <div className="factory-mappings__item-actions">

                                    <Button
                                        primary={item.status !== "linked"}
                                        disabled={busy || !supplier.active}
                                        onClick={() =>
                                            openModal("link", item)
                                        }
                                    >
                                        <FiLink />

                                        {item.status === "linked"
                                            ? "Editar"
                                            : item.status === "review"
                                                ? "Revisar"
                                                : "Vincular"}
                                    </Button>

                                    {item.mapping?.active && (

                                        <Button
                                            disabled={
                                                busy ||
                                                !supplier.active
                                            }
                                            onClick={() =>
                                                openModal("unlink", item)
                                            }
                                        >
                                            Desvincular
                                        </Button>

                                    )}

                                </div>
                                )}

                            </article>

                        )
                    })}

                    {!visible.length && (
                        <Notice>
                            Nenhum produto encontrado.
                        </Notice>
                    )}

                </div>

                {filtered.length > PAGE_SIZE && (

                    <div className="factory-mappings__pagination">

                        <Button
                            disabled={currentPage === 0}
                            onClick={() =>
                                setPage(currentPage - 1)
                            }
                        >
                            Anterior
                        </Button>

                        <small>
                            Página {currentPage + 1}
                            {" de "}
                            {lastPage + 1}
                        </small>

                        <Button
                            disabled={currentPage === lastPage}
                            onClick={() =>
                                setPage(currentPage + 1)
                            }
                        >
                            Próxima
                        </Button>

                    </div>

                )}

            </section>

            {data.removedMappings?.length > 0 && (

                <section className="purchases__panel">

                    <h2>Vínculos de produtos removidos</h2>

                    <Notice>
                        Estes códigos não fazem mais parte
                        do modelo vigente. As vinculações
                        anteriores serão preservadas.
                    </Notice>

                    <details>

                        <summary>
                            Ver {data.removedMappings.length} vínculos
                        </summary>

                        <div className="factory-mappings__removed">

                            {data.removedMappings.map(item => (

                                <p key={item._id}>
                                    {item.factoryCode}
                                    {" — "}
                                    {item.confirmedDescription}
                                </p>

                            ))}

                        </div>

                    </details>

                </section>

            )}

            {modal && (

                <Popup
                    title={
                        modal.type === "create"
                            ? "Cadastrar produto da fábrica"
                            : modal.type === "unlink"
                                ? "Desativar vinculação"
                                : "Vincular produto da fábrica"
                    }
                    onClosePopup={closeModal}
                    disabled={busy}
                >

                    <div className="purchases-dialog">

                        {modal.type === "create" ? (

                            <AddProduct

                                key={
                                    "factory:" +
                                    modal.item.factoryProduct.factoryCode
                                }

                                store={{
                                    _id: storeId,

                                    name:
                                        selectedStore?.name ||
                                        storeId
                                }}

                                record={null}

                                categories={
                                    [...new Set(
                                        data.catalog
                                            .map(item => item.category)
                                            .filter(Boolean)
                                    )]
                                }

                                fromFactory={true}

                                purchaseSourceName={
                            factorySuggestedProductName(
                                modal.item.factoryProduct.description
                            )
                        }

                                onSave={saveNewProduct}

                                onCancel={cancelCreateProduct}

                                onBusyChange={handleProductBusy}

                            />

                        ) : modal.type === "link" ? (

                            <MappingForm
                                key={
                                    modal.item.factoryProduct.factoryCode
                                }
                                item={modal.item}
                                catalog={data.catalog}
                                busy={busy}
                                onSave={save}
                                onClose={closeModal}

                                onCreateProduct={
                                    openCreateProduct
                                }

                                preselectedId={
                                    modal.preselectedId || ""
                                }
                            />

                        ) : (

                            <UnlinkForm
                                item={modal.item}
                                busy={busy}
                                onSave={save}
                                onClose={closeModal}
                            />

                        )}

                    </div>

                </Popup>

            )}

        </>
    )
}



function factorySuggestedProductName(description) {

    return String(description || "")

        // Remover indicador de indisponibilidade.
        .replace(/^\s*\(ESGOTADO\)\s*/i, "")

        // Remover informacoes de embalagem.
        .replace(
            /\s*[-–—]\s*\d+\s*(?:CXS?\.?|CAIXAS?|ENGRADADOS?)?\s*[X×]\s*\d+\s*(?:UN(?:IDADES?)?|UND?S?)\.?\s*$/i,
            ""
        )

        // Remover espacos excedentes.
        .replace(/\s+/g, " ")

        .trim()

        // Primeira letra de cada palavra maiuscula.
        .toLocaleLowerCase("pt-BR")

        .replace(
            /(^|[\s(/-])(\p{L})/gu,
            (match, prefix, letter) =>
                prefix + letter.toLocaleUpperCase("pt-BR")
        )
}



function previewFactoryLinkedCost(product, quantity) {

    const gross =
        product?.grossCratePriceInCents

    const rate =
        product?.discountRate

    const units =
        Number(quantity)

    if (

        !Number.isSafeInteger(gross) ||

        gross <= 0 ||

        typeof rate !== "number" ||

        !Number.isFinite(rate) ||

        rate < 0 ||

        rate >= 1 ||

        !Number.isSafeInteger(units) ||

        units < 1 ||

        units > 100000

    ) return null

    const scaledRate =
        Math.round(rate * 1000000)

    if (

        Math.abs(
            rate * 1000000 - scaledRate
        ) > 0.000001 ||

        scaledRate >= 1000000

    ) return null

    const numerator =

        BigInt(gross) *

        BigInt(1000000 - scaledRate)

    const denominator =

        1000000n *

        BigInt(units)

    const cents =

        (2n * numerator + denominator) /

        (2n * denominator)

    if (

        cents <= 0n ||

        cents > BigInt(Number.MAX_SAFE_INTEGER)

    ) return null

    return {

        gross: gross / 100,

        rate,

        net: gross * (1 - rate) / 100,

        cost: Number(cents) / 100,

        units
    }
}




function FactoryLinkedCostPreview({

    product,
    quantity

}) {

    const result =
        previewFactoryLinkedCost(
            product,
            quantity
        )

    function format(value) {

        return value.toLocaleString("pt-BR", {

            style: "currency",

            currency: "BRL"
        })
    }

    if (!result) {

        return (

            <div className="factory-linked-cost">

                <strong>
                    Custo unitário
                </strong>

                <small>
                    Informe uma quantidade de unidades válida
                    para calcular o custo.
                </small>

            </div>
        )
    }

    return (

        <div className="factory-linked-cost">

            <strong>
                Custo automático pela fábrica
            </strong>

            <div className="factory-linked-cost__line">

                <span>Preço bruto do engradado</span>

                <strong>
                    {format(result.gross)}
                </strong>

            </div>

            <div className="factory-linked-cost__line">

                <span>Desconto da fábrica</span>

                <strong>

                    {(result.rate * 100)
                        .toLocaleString("pt-BR")}%

                </strong>

            </div>

            <div className="factory-linked-cost__line">

                <span>Preço líquido do engradado</span>

                <strong>
                    {format(result.net)}
                </strong>

            </div>

            <div className="factory-linked-cost__line">

                <span>Unidades internas</span>

                <strong>
                    {result.units.toLocaleString("pt-BR")}
                </strong>

            </div>

            <div className="factory-linked-cost__result">

                <small>
                    Custo unitário calculado
                </small>

                <strong>
                    {format(result.cost)}
                </strong>

            </div>

            <small>

                O custo individual será atualizado ao
                confirmar a vinculação.

                O preço de venda e o estoque permanecerão
                inalterados.

            </small>

        </div>
    )
}

