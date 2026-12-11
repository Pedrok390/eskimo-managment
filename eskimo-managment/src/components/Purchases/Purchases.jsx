import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiTruck,
    FiUpload,
    FiDownload,
    FiRefreshCw,
    FiPlus,
    FiFileText,
    FiSearch
} from "react-icons/fi"

import CurrentUserContext from "../../contexts/CurrentUserContext"
import purchasesApi from "../../utils/purchasesApi"
import Popup from "../Popup/Popup"
import FactoryMappings from "./FactoryMappings"
import FactoryOrders from "./FactoryOrders"

const statusNames = {
    draft: "Em revisão",
    active: "Ativo",
    archived: "Arquivado"
}

const fieldNames = {
    description: "Descrição",
    grossCratePriceInCents: "Preço por engradado",
    unitsPerCrate: "Unidades por engradado",
    discountRate: "Desconto",
    available: "Disponibilidade",
    cells: "Células",
    formulas: "Fórmulas",
    configurationReferences: "Referências",
    editable: "Permissão de preenchimento",
    soldOut: "Esgotado"
}

const currency = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
})

function money(cents) {
    return Number.isFinite(cents)
        ? currency.format(cents / 100)
        : "—"
}

function percent(value) {
    return Number.isFinite(value)
        ? (value * 100).toLocaleString("pt-BR") + "%"
        : "—"
}

function date(value) {
    return value
        ? new Date(value).toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })
        : "—"
}

function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
}

function valueLabel(field, value) {
    if (field === "grossCratePriceInCents") {
        return money(value)
    }

    if (field === "discountRate") {
        return percent(value)
    }

    if (field === "available") {
        return value ? "Disponível" : "Indisponível"
    }

    return String(value ?? "—")
}

function Button({ children, primary, ...props }) {
    return (
        <button
            type="button"
            {...props}
            className={
                "purchases__button" +
                (primary ? " purchases__button_primary" : "")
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
                (error ? " purchases__notice_error" : "")
            }
        >
            {children}
        </div>
    )
}

function Metrics({ summary }) {
    if (!summary) return null

    return (
        <section className="purchases__metrics">
            {[
                ["Total de produtos", summary.totalProducts],
                ["Disponíveis", summary.availableProducts],
                ["Indisponíveis", summary.unavailableProducts],
                ["Esgotados", summary.soldOutProducts]
            ].map(([label, value]) => (
                <article
                    className="purchases__metric"
                    key={label}
                >
                    <span>{label}</span>
                    <strong>{value ?? "—"}</strong>
                </article>
            ))}
        </section>
    )
}

// =====================================
// CARREGAMENTO COM ISOLAMENTO DE ESCOPO
// =====================================

function useSuppliers(storeId, revision) {
    const [state, setState] = useState({
        loading: true,
        items: [],
        error: ""
    })

    useEffect(() => {
        const controller = new AbortController()
        let active = true

        setState({ loading: true, items: [], error: "" })

        purchasesApi.getSuppliers(storeId, controller.signal)
            .then(items => {
                if (active) {
                    setState({
                        loading: false,
                        items,
                        error: ""
                    })
                }
            })
            .catch(error => {
                if (active) {
                    setState({
                        loading: false,
                        items: [],
                        error: error.message
                    })
                }
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [storeId, revision])

    return state
}

// =====================================
// TABELA DE PRODUTOS
// =====================================

function ProductTable({ products = [] }) {
    const [query, setQuery] = useState("")

    const search = normalize(query)

    const filtered = products.filter(product =>
        normalize(
            product.factoryCode + " " + product.description
        ).includes(search)
    )

    return (
        <div className="purchases__product-list">
            <label className="purchases__search">
                <FiSearch />
                <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Buscar nome ou código"
                />
            </label>

            <small>
                {filtered.length} de {products.length} produtos
            </small>

            <div className="purchases__table-scroll">
                <table className="purchases__table">
                    <thead>
                        <tr>
                            <th>Código</th>
                            <th>Produto</th>
                            <th>Un./eng.</th>
                            <th>Valor bruto</th>
                            <th>Desconto</th>
                            <th>Situação</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map(product => (
                            <tr key={product.factoryCode}>
                                <td>{product.factoryCode}</td>
                                <td>{product.description}</td>
                                <td>{product.unitsPerCrate}</td>
                                <td>
                                    {money(product.grossCratePriceInCents)}
                                </td>
                                <td>{percent(product.discountRate)}</td>
                                <td>
                                    {product.available
                                        ? "Disponível"
                                        : "Indisponível"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {!filtered.length && (
                    <p className="purchases__empty">
                        Nenhum produto encontrado.
                    </p>
                )}
            </div>
        </div>
    )
}

// =====================================
// CADASTRO DE FORNECEDOR
// =====================================

function SupplierForm({ supplier, onSave, busy }) {

    const [data, setData] = useState({
        name: supplier?.name || "",
        type: supplier?.type || "factory",
        legalName: supplier?.legalName || "",
        document: supplier?.document || "",
        contactName: supplier?.contactName || "",
        phone: supplier?.phone || "",
        email: supplier?.email || "",
        notes: supplier?.notes || "",
        active: supplier?.active ?? true
    })

    function update(field, value) {
        setData(old => ({
            ...old,
            [field]: value
        }))
    }

    return (
        <form
            className="purchases__form"
            onSubmit={e => {
                e.preventDefault()
                onSave(data)
            }}
        >
            {[
                ["name", "Nome do fornecedor", 150],
                ["legalName", "Razão social", 200],
                ["document", "CPF/CNPJ", 40],
                ["contactName", "Responsável", 150],
                ["phone", "Telefone", 40],
                ["email", "E-mail de contato", 254]
            ].map(([field, label, max]) => (
                <label key={field}>
                    <span>{label}</span>
                    <input
                        type={field === "email" ? "email" : "text"}
                        value={data[field]}
                        maxLength={max}
                        required={field === "name"}
                        disabled={busy}
                        onChange={e => update(field, e.target.value)}
                    />
                </label>
            ))}

            <label>
                <span>Tipo de fornecedor</span>
                <select
                    disabled={busy || Boolean(supplier)}
                    value={data.type}
                    onChange={e => update("type", e.target.value)}
                >
                    <option value="factory">Fábrica</option>
                    <option value="other">Outro fornecedor</option>
                </select>
            </label>

            <label>
                <span>Situação</span>
                <select
                    disabled={busy}
                    value={String(data.active)}
                    onChange={e =>
                        update("active", e.target.value === "true")
                    }
                >
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                </select>
            </label>

            <label className="purchases__full">
                <span>Observações</span>
                <textarea
                    rows={3}
                    maxLength={1000}
                    disabled={busy}
                    value={data.notes}
                    onChange={e => update("notes", e.target.value)}
                />
            </label>

            <div className="purchases__actions purchases__full">
                <Button primary type="submit" disabled={busy}>
                    {busy ? "Salvando..." : "Salvar fornecedor"}
                </Button>
            </div>
        </form>
    )
}

// =====================================
// REVISAO DE MODELOS
// =====================================

function Review({ review, busy, onActivate }) {

    const [confirmed, setConfirmed] = useState(false)
    const [tab, setTab] = useState("added")

    const comparison = review.comparison
    const summary = comparison.summary

    const sections = [
        ["added", "Novos", summary.addedProducts],
        ["removed", "Removidos", summary.removedProducts],
        ["changed", "Alterados", summary.changedProducts],
        ["relocated", "Deslocados", summary.relocatedProducts],
        ["technical", "Técnicos", summary.technicalChanges]
    ]

    return (
        <div className="purchases__review">

            <Notice>
                {review.firstActivation
                    ? "Primeiro modelo da fábrica. Revise os produtos antes de ativar."
                    : "Comparação da versão " +
                        review.previous?.version +
                        " com a versão " +
                        review.candidate.version + "."}
            </Notice>

            <Metrics summary={review.candidate.summary} />

            <div className="purchases__metrics">
                {sections.map(([key, label, count]) => (
                    <article
                        key={key}
                        className="purchases__metric"
                    >
                        <span>{label}</span>
                        <strong>{count}</strong>
                    </article>
                ))}
            </div>

            {comparison.templateChanges?.protectionChanged && (
                <Notice>Os intervalos protegidos foram alterados.</Notice>
            )}

            {comparison.templateChanges?.discountStructureChanged && (
                <Notice>A estrutura de descontos foi alterada.</Notice>
            )}

            <nav className="purchases__tabs">
                {sections.map(([key, label, count]) => (
                    <button
                        type="button"
                        key={key}
                        disabled={busy}
                        className={tab === key ? "is-active" : ""}
                        onClick={() => setTab(key)}
                    >
                        {label} ({count})
                    </button>
                ))}
            </nav>

            {["added", "removed"].includes(tab) && (
                <ProductTable
                    key={tab}
                    products={comparison[tab]}
                />
            )}

            {tab === "changed" && (
                <div className="purchases__change-list">
                    {comparison.changed.map(product => (
                        <article
                            key={product.factoryCode}
                            className="purchases__change"
                        >
                            <strong>
                                {product.factoryCode} — {product.description}
                            </strong>

                            {product.changes.map(change => (
                                <div key={change.field}>
                                    <span>
                                        {fieldNames[change.field] || change.field}
                                    </span>
                                    <del>
                                        {valueLabel(change.field, change.before)}
                                    </del>
                                    <strong>
                                        {valueLabel(change.field, change.after)}
                                    </strong>
                                </div>
                            ))}
                        </article>
                    ))}

                    {!comparison.changed.length && (
                        <p>Nenhuma alteração comercial.</p>
                    )}
                </div>
            )}

            {tab === "relocated" && (
                <div className="purchases__change-list">
                    {comparison.relocated.map(product => (
                        <article
                            className="purchases__change"
                            key={product.factoryCode}
                        >
                            <strong>
                                {product.factoryCode} — {product.description}
                            </strong>
                            <p>{product.before} → {product.after}</p>
                        </article>
                    ))}
                    {!comparison.relocated.length && (
                        <p>Nenhum produto deslocado.</p>
                    )}
                </div>
            )}

            {tab === "technical" && (
                <div className="purchases__change-list">
                    {comparison.technical.map(product => (
                        <article
                            className="purchases__change"
                            key={product.factoryCode}
                        >
                            <strong>Código {product.factoryCode}</strong>
                            <p>
                                {product.fields.map(field =>
                                    fieldNames[field] || field
                                ).join(", ")}
                            </p>
                        </article>
                    ))}

                    {!comparison.technical.length && (
                        <p>Nenhuma alteração técnica.</p>
                    )}
                </div>
            )}

            {review.canActivate ? (
                <>
                    <label className="purchases__confirmation">
                        <input
                            type="checkbox"
                            disabled={busy}
                            checked={confirmed}
                            onChange={e => setConfirmed(e.target.checked)}
                        />
                        Revisei o modelo e confirmo sua ativação.
                    </label>

                    <small>
                        A ativação não altera o estoque nem o
                        preço de venda dos produtos.
                    </small>

                    <div className="purchases__actions">
                        <Button
                            primary
                            disabled={!confirmed || busy}
                            onClick={onActivate}
                        >
                            {busy ? "Ativando..." : "Ativar modelo"}
                        </Button>
                    </div>
                </>
            ) : (
                <Notice>
                    Este modelo não está disponível para ativação.
                </Notice>
            )}
        </div>
    )
}

// =====================================
// MODELOS DA FABRICA
// =====================================

function FactoryTemplates({ storeId, supplier }) {

    const supplierId = supplier._id

    const [templates, setTemplates] = useState([])
    const [loading, setLoading] = useState(true)
    const [revision, setRevision] = useState(0)
    const [error, setError] = useState("")
    const [message, setMessage] = useState("")
    const [modal, setModal] = useState(null)
    const [file, setFile] = useState(null)
    const [busy, setBusy] = useState(false)

    const lock = useRef(false)

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setLoading(true)
        setTemplates([])
        setError("")

        purchasesApi.getTemplates(
            storeId,
            supplierId,
            controller.signal
        )
            .then(items => {
                if (active) setTemplates(items)
            })
            .catch(error => {
                if (active) setError(error.message)
            })
            .finally(() => {
                if (active) setLoading(false)
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [storeId, supplierId, revision])

    function reload() {
        setRevision(value => value + 1)
    }

    function closeModal() {
        if (lock.current) return

        setModal(null)
        setFile(null)
        setError("")
    }

    async function run(action) {
        if (lock.current) return

        lock.current = true
        setBusy(true)
        setError("")
        setMessage("")

        try {
            await action()
        } catch (error) {
            setError(
                error.message ||
                "Não foi possível concluir a operação."
            )
        } finally {
            lock.current = false
            setBusy(false)
        }
    }

    function importFile() {
        if (
            !file ||
            !/\.xlsx$/i.test(file.name) ||
            file.size > 5 * 1024 * 1024
        ) {
            setError("Selecione um arquivo XLSX de até 5 MB.")
            return
        }

        run(async () => {
            const result = await purchasesApi.importTemplate(
                storeId,
                supplierId,
                file
            )

            setModal(null)
            setFile(null)

            setMessage(
                result.duplicate
                    ? "Este modelo já foi importado."
                    : "Modelo importado. Revise antes de ativar."
            )

            reload()
        })
    }

    function openDetail(template) {
        run(async () => {
            const detail = await purchasesApi.getTemplate(
                storeId,
                supplierId,
                template._id
            )

            setModal({
                type: "detail",
                data: detail
            })
        })
    }

    function openReview(template) {
        run(async () => {
            const review = await purchasesApi.compareTemplate(
                storeId,
                supplierId,
                template._id
            )

            setModal({
                type: "review",
                data: review
            })
        })
    }

    function activate() {
        const review = modal?.data

        if (
            modal?.type !== "review" ||
            !review?.canActivate
        ) return

        run(async () => {
            // Fechar a revisão para não reutilizar
            // uma confirma??o antiga em caso de falha.
            setModal(null)

            try {
                await purchasesApi.activateTemplate(
                    storeId,
                    supplierId,
                    review.candidate._id,
                    review.reviewToken
                )

                setMessage("Modelo ativado com sucesso.")
                reload()

            } catch (error) {
                reload()

                throw new Error(
                    error.message +
                    " Consulte o histórico e revise novamente."
                )
            }
        })
    }

    const active = templates.find(
        item => item.status === "active"
    )

    const newest = templates[0]

    return (
        <>
            <section className="purchases__panel">

                <header className="purchases__heading">
                    <div>
                        <h2>Modelo vigente</h2>
                        <p>
                            {active
                                ? "Versão " + active.version
                                : "Nenhum modelo ativo"}
                        </p>
                    </div>

                    <Button disabled={loading || busy} onClick={reload}>
                        <FiRefreshCw /> Atualizar
                    </Button>
                </header>

                {active && (
                    <Metrics summary={active.summary} />
                )}

                {!active && newest && (
                    <>
                        <Notice>
                            Modelo disponível para revisão:
                            versão {newest.version}.
                        </Notice>
                        <Metrics summary={newest.summary} />
                    </>
                )}
            </section>

            <section className="purchases__panel purchases__import">
                <FiUpload size={28} />

                <h2>Importar modelo Excel</h2>

                <p>
                    Envie a planilha original e vazia da fábrica.
                    Novos produtos serão identificados pelo código.
                </p>

                <Button
                    primary
                    disabled={busy || loading || !supplier.active}
                    onClick={() => {
                        setError("")
                        setModal({ type: "import" })
                    }}
                >
                    <FiUpload /> Importar planilha
                </Button>
            </section>

            {!modal && error && (
                <Notice error>{error}</Notice>
            )}

            {message && <Notice>{message}</Notice>}

            <section className="purchases__panel">
                <h2>Histórico de modelos</h2>

                {loading ? (
                    <p>Carregando modelos...</p>
                ) : (
                    <div className="purchases__versions">

                        {!templates.length && !error && (
                            <p>Nenhum modelo importado.</p>
                        )}

                        {templates.map(template => (
                            <article
                                key={template._id}
                                className="purchases__version"
                            >
                                <div className="purchases__version-info">
                                    <strong>
                                        Versão {template.version}
                                    </strong>

                                    <span
                                        className={
                                            "purchases__status " +
                                            "purchases__status_" +
                                            template.status
                                        }
                                    >
                                        {statusNames[template.status] ||
                                            template.status}
                                    </span>

                                    <p>{template.originalFilename}</p>

                                    <small>
                                        {template.summary?.totalProducts} produtos
                                        {" · "}
                                        {template.summary?.availableProducts} disponíveis
                                        {" · "}
                                        {date(template.importedAt)}
                                    </small>
                                </div>

                                <div className="purchases__actions">
                                    <Button
                                        disabled={busy}
                                        onClick={() => openDetail(template)}
                                    >
                                        <FiFileText /> Produtos
                                    </Button>

                                    <Button
                                        disabled={busy}
                                        onClick={() => run(() =>
                                            purchasesApi.downloadTemplate(
                                                storeId,
                                                supplierId,
                                                template,
                                                "xlsx"
                                            )
                                        )}
                                    >
                                        <FiDownload /> Excel
                                    </Button>

                                    <Button
                                        disabled={busy}
                                        onClick={() => run(() =>
                                            purchasesApi.downloadTemplate(
                                                storeId,
                                                supplierId,
                                                template,
                                                "xml"
                                            )
                                        )}
                                    >
                                        <FiDownload /> XML
                                    </Button>

                                    {template.status === "draft" && (
                                        <Button
                                            primary
                                            disabled={busy}
                                            onClick={() => openReview(template)}
                                        >
                                            Revisar modelo
                                        </Button>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            {modal && (
                <Popup
                    title={
                        modal.type === "import"
                            ? "Importar planilha da fábrica"
                            : modal.type === "review"
                                ? "Revisão do modelo"
                                : "Produtos da versão " + modal.data.version
                    }
                    onClosePopup={closeModal}
                    disabled={busy}
                >
                    <div className="purchases-dialog">

                        {error && <Notice error>{error}</Notice>}

                        {modal.type === "import" && (
                            <div className="purchases__form">
                                <label className="purchases__full">
                                    <span>Planilha original XLSX</span>

                                    <input
                                        type="file"
                                        accept=".xlsx"
                                        disabled={busy}
                                        onChange={e =>
                                            setFile(e.target.files?.[0] || null)
                                        }
                                    />
                                </label>

                                <p className="purchases__full">
                                    O arquivo será armazenado em revisão.
                                    O modelo vigente continuará ativo.
                                </p>

                                <div className="purchases__actions purchases__full">
                                    <Button disabled={busy} onClick={closeModal}>
                                        Cancelar
                                    </Button>

                                    <Button
                                        primary
                                        disabled={!file || busy}
                                        onClick={importFile}
                                    >
                                        {busy ? "Importando..." : "Importar"}
                                    </Button>
                                </div>
                            </div>
                        )}

                        {modal.type === "detail" && (
                            <>
                                <Metrics summary={modal.data.summary} />

                                <ProductTable
                                    products={modal.data.metadata.products}
                                />
                            </>
                        )}

                        {modal.type === "review" && (
                            <Review
                                review={modal.data}
                                busy={busy}
                                onActivate={activate}
                            />
                        )}
                    </div>
                </Popup>
            )}
        </>
    )
}

// =====================================
// AREA DE COMPRAS POR UNIDADE
// =====================================

function PurchasesWorkspace({ store, role }) {

    const storeId = store._id

    const canManagePurchases =
        role === "owner"

    const allowedTabs = canManagePurchases
        ? ["orders", "templates", "mappings", "suppliers"]
        : ["orders", "mappings", "suppliers"]

    const [requestedTab, setRequestedTab] = useState(
        canManagePurchases ? "templates" : "orders"
    )

    const tab = allowedTabs.includes(requestedTab)
        ? requestedTab
        : "orders"

    function setTab(nextTab) {

        if (!allowedTabs.includes(nextTab)) return

        setRequestedTab(nextTab)
    }
    const [revision, setRevision] = useState(0)
    const [selectedSupplier, setSelectedSupplier] = useState("")
    const [supplierModal, setSupplierModal] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")

    const lock = useRef(false)

    const suppliers = useSuppliers(storeId, revision)

    const factories = suppliers.items.filter(
        item => item.type === "factory"
    )

    const factory =
        factories.find(item =>
            item._id === selectedSupplier
        ) ||
        factories.find(item => item.active) ||
        factories[0]

    function openSupplier(supplier = null) {

        if (!canManagePurchases) return

        setError("")
        setSupplierModal({ supplier })
    }

    async function saveSupplier(data) {
        if (!canManagePurchases || lock.current || !supplierModal) return

        lock.current = true
        setBusy(true)
        setError("")

        try {
            const result = await purchasesApi.saveSupplier(
                storeId,
                supplierModal.supplier?._id,
                data
            )

            if (result.type === "factory") {
                setSelectedSupplier(result._id)
            }

            setSupplierModal(null)
            setRevision(value => value + 1)

        } catch (error) {
            setError(error.message)

        } finally {
            lock.current = false
            setBusy(false)
        }
    }

    return (
        <>
            <header className="purchases__heading">
                <div>
                    <span className="purchases__eyebrow">
                        GESTÃO DE COMPRAS
                    </span>

                    <h1>Compras</h1>

                    <p>{store.name}</p>
                </div>

                <FiTruck size={32} />
            </header>

            <nav className="purchases__tabs">

                <button
                    type="button"
                    className={tab === "orders" ? "is-active" : ""}
                    onClick={() => setTab("orders")}
                >
                    Pedidos à fábrica
                </button>

                {canManagePurchases && (
                    <button
                    type="button"
                    className={tab === "templates" ? "is-active" : ""}
                    onClick={() => setTab("templates")}
                >
                    Modelos da fábrica
                </button>
                )}

                <button
                    type="button"
                    className={tab === "mappings" ? "is-active" : ""}
                    onClick={() => setTab("mappings")}
                >
                    Vinculação de produtos
                </button>

                <button
                    type="button"
                    className={tab === "suppliers" ? "is-active" : ""}
                    onClick={() => setTab("suppliers")}
                >
                    Fornecedores
                </button>
            </nav>

            {suppliers.loading ? (
                <Notice>Carregando fornecedores...</Notice>
            ) : suppliers.error ? (
                <section className="purchases__panel">
                    <Notice error>{suppliers.error}</Notice>

                    <Button
                        onClick={() => setRevision(value => value + 1)}
                    >
                        Tentar novamente
                    </Button>
                </section>
            ) : ["orders", "templates", "mappings"].includes(tab) ? (
                <>
                    <section className="purchases__panel">

                        <header className="purchases__heading">
                            <h2>Fornecedor da fábrica</h2>

                            {canManagePurchases && (
                                <Button onClick={() => openSupplier()}>
                                <FiPlus /> Cadastrar fornecedor
                            </Button>
                            )}
                        </header>

                        {factories.length ? (
                            <select
                                aria-label="Fornecedor da fábrica"
                                value={factory?._id || ""}
                                onChange={e =>
                                    setSelectedSupplier(e.target.value)
                                }
                            >
                                {factories.map(item => (
                                    <option
                                        key={item._id}
                                        value={item._id}
                                    >
                                        {item.name}
                                        {!item.active ? " — Inativo" : ""}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <Notice>
                                {canManagePurchases
                                    ? "Cadastre o fornecedor da fábrica para importar uma planilha."
                                    : "Nenhum fornecedor da fábrica cadastrado. Solicite a configuração ao proprietário."}
                            </Notice>
                        )}

                    </section>

                    {factory && (
                        tab === "orders" ? (
                            <FactoryOrders
                                key={"orders:" + storeId + ":" + factory._id}
                                storeId={storeId}
                                supplier={factory}
                            />
                        ) : tab === "mappings" ? (
                            <FactoryMappings
                                key={"mappings:" + storeId + ":" + factory._id}
                                storeId={storeId}
                                supplier={factory}
                            />
                        ) : tab === "templates" && canManagePurchases ? (
                            <FactoryTemplates
                                key={storeId + ":" + factory._id}
                                storeId={storeId}
                                supplier={factory}
                            />
                        ) : null
                    )}
                </>
            ) : (
                <section className="purchases__panel">

                    <header className="purchases__heading">
                        <h2>Fornecedores cadastrados</h2>

                        {!canManagePurchases && (
                            <small>
                                Somente consulta
                            </small>
                        )}

                        {canManagePurchases && (
                            <Button
                            primary
                            onClick={() => openSupplier()}
                        >
                            <FiPlus /> Novo fornecedor
                        </Button>
                        )}
                    </header>

                    {!suppliers.items.length && (
                        <p>Nenhum fornecedor cadastrado.</p>
                    )}

                    {suppliers.items.map(supplier => (
                        <article
                            className="purchases__version"
                            key={supplier._id}
                        >
                            <div className="purchases__version-info">

                                <strong>{supplier.name}</strong>

                                <span>
                                    {supplier.type === "factory"
                                        ? "Fábrica"
                                        : "Outro fornecedor"}
                                    {" · "}
                                    {supplier.active ? "Ativo" : "Inativo"}
                                </span>

                                <small>
                                    {supplier.email || "Sem e-mail de contato"}
                                </small>
                            </div>

                            {canManagePurchases && (
                                <Button
                                onClick={() => openSupplier(supplier)}
                            >
                                Editar
                            </Button>
                            )}
                        </article>
                    ))}
                </section>
            )}

            {canManagePurchases && supplierModal && (
                <Popup
                    title={
                        supplierModal.supplier
                            ? "Editar fornecedor"
                            : "Cadastrar fornecedor"
                    }
                    disabled={busy}
                    onClosePopup={() => {
                        if (!lock.current) {
                            setSupplierModal(null)
                        }
                    }}
                >
                    <div className="purchases-dialog">

                        {error && <Notice error>{error}</Notice>}

                        <SupplierForm
                            supplier={supplierModal.supplier}
                            busy={busy}
                            onSave={saveSupplier}
                        />
                    </div>
                </Popup>
            )}
        </>
    )
}

// =====================================
// PROTECAO DA PAGINA
// =====================================

export default function Purchases() {

    const {
        currentUser,
        selectedStore,
        storesLoading,
        storesError
    } = useContext(CurrentUserContext)

    const canAccessPurchases =
        ["owner", "employee"].includes(
            currentUser?.role
        )

    return (
        <main className="purchases">
            {!canAccessPurchases ? (
                <Notice error>
                    Seu usuário não possui permissão
                    para acessar a gestão de compras.
                </Notice>
            ) : storesLoading ? (
                <Notice>Carregando unidade...</Notice>
            ) : storesError ? (
                <Notice error>{storesError}</Notice>
            ) : !selectedStore ? (
                <Notice>Selecione uma unidade.</Notice>
            ) : (
                <PurchasesWorkspace
                    key={selectedStore._id + ":" + currentUser?.role}
                    store={selectedStore}
                    role={currentUser?.role}
                />
            )}
        </main>
    )
}
