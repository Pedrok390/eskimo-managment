import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiLink,
    FiRefreshCw,
    FiAlertTriangle
} from "react-icons/fi"

import purchasesApi from "../../utils/purchasesApi"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import Popup from "../Popup/Popup"

import AddProduct from
    "../Popup/components/AddProduct/AddProduct"

import productsApi from
    "../../utils/productsApi"

import Button from "./shared/PurchaseButton"

import Notice from "./shared/PurchaseNotice"

import MappingMetrics from "./mappings/FactoryMappingMetrics"

import MappingForm from "./mappings/FactoryMappingForm"

import UnlinkForm from "./mappings/FactoryUnlinkForm"

import {
    statusNames,
    issueNames,
    PAGE_SIZE,
    normalize,
    formatNumber,
    factorySuggestedProductName
} from "./mappings/factoryMappingUtils"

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
