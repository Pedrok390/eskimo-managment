import Button from "./shared/PurchaseButton"

import Notice from "./shared/PurchaseNotice"

import Totals from "./orders/FactoryOrderTotals"

import OrderHistory from "./orders/FactoryOrderHistory"

import { money, number } from "./orders/factoryOrderUtils"

import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiSearch,
    FiShoppingCart,
    FiRefreshCw,
    FiTrash2,
    FiCheckCircle,
    FiAlertTriangle
} from "react-icons/fi"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import purchasesApi from
    "../../utils/purchasesApi"

import Popup from "../Popup/Popup"

import FactoryOrderEmailSettings from
    "./email/FactoryOrderEmailSettings"

import ProductRow from "./orders/FactoryOrderProductRow"

import OrderReview from "./orders/FactoryOrderReview"

import { MAX_CRATES, normalize, readPending } from "./orders/factoryOrderCreationUtils"

export default function FactoryOrders({
    storeId,
    supplier
}) {

    const supplierId = supplier._id

    const { currentUser } =
        useContext(CurrentUserContext)

    const canManageEmailSettings =
        currentUser?.role === "owner"

    const pendingKey =
        "factory-order-pending:" +
        (currentUser?._id || currentUser?.id) +
        ":" + storeId +
        ":" + supplierId

    const [data, setData] = useState(null)

    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState("")
    const [revision, setRevision] = useState(0)

    const [quantities, setQuantities] = useState({})

    const [historyOpen, setHistoryOpen] =
        useState(false)

    const [editing, setEditing] =
        useState(null)

    const [query, setQuery] = useState("")
    const [filter, setFilter] = useState("available")

    const [notes, setNotes] = useState("")

    const [review, setReview] = useState(null)
    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")
    const [saved, setSaved] = useState(null)

    const [pending, setPending] = useState(
        () => readPending(pendingKey)
    )

    const [rejected, setRejected] = useState(false)

    const lock = useRef(false)

    // =====================================
    // CARREGAR MODELO VIGENTE
    // =====================================

    useEffect(() => {

        const controller = new AbortController()

        let active = true

        setLoading(true)
        setLoadError("")

        purchasesApi.getMappings(
            storeId,
            supplierId,
            controller.signal
        )
            .then(result => {

                if (!active) return

                if (
                    String(result.storeId) !==
                        String(storeId) ||

                    String(result.supplierId) !==
                        String(supplierId) ||

                    !result.template?._id ||

                    !Array.isArray(result.items)
                ) {
                    throw new Error(
                        "Resposta de produtos inválida."
                    )
                }

                setData(result)

            })
            .catch(error => {

                if (active) {
                    setData(null)
                    setLoadError(error.message)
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

    // =====================================
    // SELECAO DOS PRODUTOS
    // =====================================

    const catalog = data?.items || []

    const selected = catalog
        .filter(item =>
            Number(
                quantities[
                    item.factoryProduct.factoryCode
                ] || 0
            ) > 0
        )
        .map(item => ({

            ...item,

            crates: Number(
                quantities[
                    item.factoryProduct.factoryCode
                ]
            )
        }))

    const missingSelection = Object.entries(
        quantities
    ).some(([code, quantity]) =>

        Number(quantity) > 0 &&

        !catalog.some(item =>
            item.factoryProduct.factoryCode === code
        )
    )

    const invalidSelection =
        missingSelection ||

        selected.some(item =>
            !item.factoryProduct.available ||

            !Number.isSafeInteger(item.crates) ||

            item.crates < 1 ||

            item.crates > MAX_CRATES
        )

    const totals = selected.reduce(
        (sum, item) => {

            const product = item.factoryProduct

            const gross =
                item.crates *
                product.grossCratePriceInCents

            const net = Math.round(
                gross *
                (1 - product.discountRate)
            )

            sum.distinctProducts++

            sum.totalCrates += item.crates

            sum.totalFactoryUnits +=
                item.crates * product.unitsPerCrate

            sum.grossInCents += gross

            sum.netInCents += net

            sum.discountInCents += gross - net

            return sum
        },

        {
            distinctProducts: 0,
            totalCrates: 0,
            totalFactoryUnits: 0,
            grossInCents: 0,
            netInCents: 0,
            discountInCents: 0
        }
    )

    const filtered = catalog.filter(item => {

        const product = item.factoryProduct

        const matchesText = normalize(
            product.factoryCode +
            " " +
            product.description
        ).includes(normalize(query))

        const matchesFilter =
            filter === "all" ||

            (
                filter === "available" &&
                product.available
            ) ||

            (
                filter === "selected" &&
                Number(
                    quantities[product.factoryCode]
                ) > 0
            ) ||

            (
                filter === "unavailable" &&
                !product.available
            )

        return matchesText && matchesFilter
    })

    const disabled =
        busy ||
        Boolean(pending) ||
        !supplier.active ||
        loading

    function changeQuantity(code, value) {

        if (lock.current || pending) return

        setQuantities(old => ({
            ...old,
            [code]: value
        }))

        setSaved(null)
        setError("")
    }

    function clearSelection() {

        if (lock.current || pending) return

        setEditing(null)
        setQuantities({})
        setNotes("")
        setReview(null)
        setError("")
    }

    // =====================================
    // CALCULAR PEDIDO OFICIAL
    // =====================================

    function startEditing(order) {

        if (
            disabled ||
            lock.current ||
            editing ||
            selected.length ||
            missingSelection ||
            notes.trim()
        ) {
            throw new Error(
                "Salve ou limpe o pedido atual primeiro."
            )
        }

        if (
            order.status !== "draft" ||

            order.templateId !== data?.template?._id ||

            String(order.storeId) !== String(storeId) ||

            String(order.supplierId) !== String(supplierId)
        ) {
            throw new Error(
                "Pedido indisponível para edição."
            )
        }

        const next = {}

        for (const item of order.items) {

            const source = catalog.find(product =>
                product.factoryProduct.factoryCode ===
                    item.factoryCode
            )

            if (
                !source?.factoryProduct.available ||

                !Number.isSafeInteger(item.crates) ||

                item.crates < 1 ||

                item.crates > MAX_CRATES
            ) {
                throw new Error(
                    "O pedido contém produtos indisponíveis."
                )
            }

            next[item.factoryCode] =
                String(item.crates)
        }

        setEditing({
            _id: order._id,

            revision: order.revision,

            templateId: order.templateId
        })

        setQuantities(next)
        setNotes(order.notes || "")

        setHistoryOpen(false)
        setSaved(null)
        setError("")
        setReview(null)
        setQuery("")
        setFilter("available")
    }

    

    function startRepeatOrder(
        order,
        dispatchStatus
    ) {

        // Não sobrescrever outro pedido
        // que esteja sendo preparado.

        if (

            disabled ||

            busy ||

            lock.current ||

            editing ||

            pending ||

            review ||

            selected.length ||

            missingSelection ||

            notes.trim()

        ) {

            throw new Error(

                "Salve ou limpe o pedido atual antes de repetir outro."
            )
        }

        // O pedido original precisa
        // pertencer à unidade selecionada.

        if (

            dispatchStatus !== "accepted" ||

            order.status === "cancelled" ||

            String(order.storeId) !==
                String(storeId) ||

            String(order.supplierId) !==
                String(supplierId)

        ) {

            throw new Error(

                "Pedido indisponível para repetição."
            )
        }

        if (

            !data?.template?._id ||

            !supplier.active ||

            !Array.isArray(catalog)

        ) {

            throw new Error(

                "Não existe um catálogo vigente disponível."
            )
        }

        if (

            !Array.isArray(order.items) ||

            !order.items.length

        ) {

            throw new Error(

                "O pedido anterior não possui produtos."
            )
        }

        const next = {}

        const incompatible = []

        function normalizeDescription(value) {

            return String(value || "")

                .normalize("NFD")

                .replace(/[\u0300-\u036f]/g, "")

                .replace(/\s+/g, " ")

                .trim()

                .toUpperCase()
        }

        // =====================================
        // CONFERIR PRODUTOS NO MODELO VIGENTE
        // =====================================

        for (const item of order.items) {

            const code =
                String(item.factoryCode || "")

            if (

                !/^\d{1,20}$/.test(code) ||

                Object.hasOwn(next, code) ||

                !Number.isSafeInteger(item.crates) ||

                item.crates < 1 ||

                item.crates > MAX_CRATES

            ) {

                throw new Error(

                    "O pedido anterior possui quantidades ou códigos inválidos."
                )
            }

            const current =
                catalog.find(product =>

                    String(
                        product.factoryProduct.factoryCode
                    ) === code
                )?.factoryProduct

            // Não copiar produtos indisponíveis
            // ou cuja embalagem tenha mudado.

            if (

                !current?.available ||

                !Number.isSafeInteger(
                    current.unitsPerCrate
                ) ||

                current.unitsPerCrate < 1 ||

                current.unitsPerCrate !==
                    item.unitsPerCrate ||

                !normalizeDescription(
                    current.description
                ) ||

                normalizeDescription(
                    current.description
                ) !==
                    normalizeDescription(
                        item.description
                    )

            ) {

                incompatible.push(

                    code + " - " +

                    (item.description || "Produto")
                )

                continue
            }

            // Copiar somente a quantidade.
            // Preços, descontos e vinculações
            // serão recalculados normalmente.

            next[code] =
                String(item.crates)
        }

        // Nenhum produto será removido
        // silenciosamente durante a repetição.

        if (incompatible.length) {

            throw new Error(

                "O pedido contém produtos indisponíveis " +

                "ou alterados no modelo vigente: " +

                incompatible.slice(0, 5).join("; ") +

                (
                    incompatible.length > 5

                        ? " e outros " +
                            (incompatible.length - 5)

                        : ""
                ) +

                ". Monte uma nova compra utilizando o catálogo atual."
            )
        }

        if (!Object.keys(next).length) {

            throw new Error(

                "Nenhum produto disponível para repetição."
            )
        }

        // =====================================
        // ABRIR COMO NOVO PEDIDO
        // =====================================

        // Nunca utilizar o ID do pedido anterior
        // como identificador de edição.

        setEditing(null)

        setQuantities(next)

        setNotes(

            "Pedido complementar baseado no pedido #" +

            order._id.slice(-8).toUpperCase()
        )

        setHistoryOpen(false)

        setSaved(null)

        setError("")

        setReview(null)

        setQuery("")

        setFilter("available")
    }


    async function openReview() {

        if (
            disabled ||
            lock.current ||
            !data ||
            !selected.length ||
            invalidSelection
        ) return

        if (
            editing &&
            editing.templateId !== data.template._id
        ) {

            setError(
                "O modelo vigente mudou. " +
                "Este rascunho não pode ser editado."
            )

            return
        }

        lock.current = true

        setBusy(true)
        setError("")

        const input = {
            templateId: data.template._id,

            items: selected.map(item => ({
                factoryCode:
                    item.factoryProduct.factoryCode,

                crates: item.crates
            })),

            notes: notes.trim()
        }

        try {

            const preview =
                await purchasesApi.previewFactoryOrder(
                    storeId,
                    supplierId,
                    input
                )

            if (
                preview.template?._id !==
                    input.templateId ||

                !preview.totals ||

                !preview.mappingSummary ||

                !Array.isArray(preview.items) ||

                preview.items.length !==
                    input.items.length
            ) {
                throw new Error(
                    "Prévia do pedido inválida."
                )
            }

            setReview({
                input,
                preview
            })

        } catch (error) {

            setError(error.message)

            if (error.status === 409) {
                setRevision(value => value + 1)
            }

        } finally {

            lock.current = false
            setBusy(false)
        }
    }

    // =====================================
    // SALVAR COM PROTECAO CONTRA DUPLICIDADE
    // =====================================

    async function saveOrder(payload) {

        if (
            lock.current ||
            !payload
        ) return

        lock.current = true

        setBusy(true)
        setError("")
        setRejected(false)

        try {

            // Persistir o identificador ANTES
            // de realizar a requisição.

            sessionStorage.setItem(
                pendingKey,
                JSON.stringify(payload)
            )

            setPending(payload)
            setReview(null)

            const result =
                await purchasesApi.createFactoryOrder(
                    storeId,
                    supplierId,
                    payload
                )

            if (
                !result.order?._id ||

                String(result.order.storeId) !==
                    String(storeId) ||

                String(result.order.supplierId) !==
                    String(supplierId)
            ) {
                throw new Error(
                    "Resposta de criação inválida."
                )
            }

            sessionStorage.removeItem(pendingKey)

            setPending(null)
            setSaved(result.order)

            setQuantities({})
            setNotes("")

        } catch (error) {

            setError(
                error.message ||
                "Não foi possível confirmar o pedido."
            )

            // Em caso de falha de rede, manter
            // exatamente a mesma requisição.
            // Não criar outro UUID automaticamente.

            if (
                [400, 403, 404, 409].includes(
                    error.status
                )
            ) {
                setRejected(true)
            }

        } finally {

            lock.current = false
            setBusy(false)
        }
    }

    async function saveEditedOrder() {

        if (
            lock.current ||
            !review ||
            !editing ||
            pending
        ) return

        lock.current = true

        setBusy(true)
        setError("")

        const input = review.input

        const current = editing

        setReview(null)

        try {

            const result =
                await purchasesApi.updateFactoryOrder(
                    storeId,
                    supplierId,
                    current._id,
                    {
                        ...input,

                        expectedRevision:
                            current.revision
                    }
                )

            const order = result.order

            if (
                order?._id !== current._id ||

                String(order.storeId) !==
                    String(storeId) ||

                String(order.supplierId) !==
                    String(supplierId) ||

                order.status !== "draft" ||

                order.revision !==
                    current.revision + 1
            ) {
                throw new Error(
                    "Edição não confirmada pelo servidor."
                )
            }

            setSaved(order)
            setEditing(null)
            setQuantities({})
            setNotes("")

        } catch (error) {

            setError(
                error.message +
                " Consulte os pedidos salvos para " +
                "conferir a revisão atual antes de tentar novamente."
            )

            if (error.status === 409) {
                setRevision(value => value + 1)
            }

        } finally {

            lock.current = false
            setBusy(false)
        }
    }

    function confirmReview() {

        if (!review || pending || lock.current) {
            return
        }

        if (editing) {

            saveEditedOrder()

            return
        }

        if (!globalThis.crypto?.randomUUID) {

            setError(
                "Não foi possível gerar o identificador seguro."
            )

            return
        }

        saveOrder({
            ...review.input,

            clientRequestId:
                crypto.randomUUID()
        })
    }

    function clearRejectedAttempt() {

        if (
            !rejected ||
            lock.current
        ) return

        sessionStorage.removeItem(pendingKey)

        setPending(null)
        setRejected(false)
        setReview(null)

        setError(
            "Tentativa rejeitada encerrada. " +
            "Revise os dados antes de criar outro pedido."
        )

        setRevision(value => value + 1)
    }

    // =====================================
    // RENDERIZACAO
    // =====================================

    return (
        <>

            <nav className="purchases__tabs">

                <button
                    type="button"
                    disabled={busy || Boolean(review)}
                    className={
                        !historyOpen ? "is-active" : ""
                    }
                    onClick={() =>
                        setHistoryOpen(false)
                    }
                >
                    {editing
                        ? "Editar rascunho"
                        : "Novo pedido"}
                </button>

                <button
                    type="button"
                    disabled={busy || Boolean(review)}
                    className={
                        historyOpen ? "is-active" : ""
                    }
                    onClick={() =>
                        setHistoryOpen(true)
                    }
                >
                    Pedidos salvos
                </button>

            </nav>

            

            {canManageEmailSettings && (
                <FactoryOrderEmailSettings

                    key={
                        String(storeId) +
                        ":" +
                        String(supplierId)
                    }

                    storeId={storeId}

                    supplierId={supplierId}

                />
            )}

            {pending && (

                <section className="purchases__panel">

                    <Notice error>

                        <strong>
                            Existe uma criação pendente de confirmação.
                        </strong>

                        <p>
                            Reutilize o identificador da tentativa
                            anterior para evitar pedidos duplicados.
                        </p>

                    </Notice>

                    {error && (
                        <Notice error>{error}</Notice>
                    )}

                    <div className="purchases__actions">

                        <Button
                            primary
                            disabled={busy}
                            onClick={() =>
                                saveOrder(pending)
                            }
                        >
                            {busy
                                ? "Verificando..."
                                : "Repetir a mesma solicitação"}
                        </Button>

                        {rejected && (

                            <Button
                                disabled={busy}
                                onClick={clearRejectedAttempt}
                            >
                                Encerrar tentativa rejeitada
                            </Button>

                        )}

                    </div>

                </section>

            )}

            {saved && (

                <section className="purchases__panel">

                    <div className="factory-orders__saved">

                        <FiCheckCircle size={24} />

                        <div>

                            <strong>
                                {saved.status === "draft"
                                    ? "Rascunho salvo com sucesso."
                                    : "Pedido existente localizado."}
                            </strong>

                            <p>Pedido: {saved._id}</p>

                            <p>
                                Valor registrado:
                                {" "}
                                {money(saved.totals?.netInCents)}
                            </p>

                        </div>

                    </div>

                    <Notice>
                        Nenhum e-mail foi enviado.
                        Nenhuma mercadoria foi adicionada
                        ao estoque.
                    </Notice>

                </section>

            )}

            {historyOpen && (

                <OrderHistory
                    storeId={storeId}
                    supplierId={supplierId}
                    activeTemplateId={
                        data?.template?._id || ""
                    }
                    canEdit={
                        !disabled &&
                        !editing &&
                        !selected.length &&
                        !missingSelection &&
                        !notes.trim() &&
                        Boolean(data)
                    }
                    canCancel={
                        !busy &&
                        !pending &&
                        !editing
                    }
                    onEdit={startEditing}
                    onRepeat={startRepeatOrder}
                />

            )}

            {!historyOpen && (loading ? (

                <Notice>
                    Carregando produtos da fábrica...
                </Notice>

            ) : loadError ? (

                <section className="purchases__panel">

                    <Notice error>{loadError}</Notice>

                    <Button
                        disabled={busy}
                        onClick={() =>
                            setRevision(value => value + 1)
                        }
                    >
                        Tentar novamente
                    </Button>

                </section>

            ) : data && (

                <>

                    <section className="purchases__panel">

                        <header className="purchases__heading">

                            <div>

                                <h2>
                                    {editing
                                        ? "Editar pedido #" +
                                            editing._id.slice(-8).toUpperCase()
                                        : "Novo pedido à fábrica"}
                                </h2>

                                <p>
                                    {supplier.name}
                                    {" · Modelo versão "}
                                    {data.template.version}
                                </p>

                            </div>

                            <Button
                                disabled={disabled}
                                onClick={() =>
                                    setRevision(value => value + 1)
                                }
                            >
                                <FiRefreshCw /> Atualizar
                            </Button>

                        </header>

                        

                        {!editing &&

                            notes.startsWith(

                                "Pedido complementar baseado no pedido #"
                            ) && (

                            <Notice>

                                <strong>

                                    Novo pedido baseado
                                    em uma compra anterior.

                                </strong>

                                <p>

                                    Os produtos e as quantidades
                                    foram carregados para edição.

                                    Os preços serão calculados
                                    utilizando o modelo vigente.

                                </p>

                                <p>

                                    Se estiver complementando
                                    uma compra já enviada,

                                    remova os produtos e as
                                    quantidades que não deseja
                                    comprar novamente.

                                </p>

                                <small>

                                    O pedido anterior
                                    permanecerá intacto.

                                </small>

                            </Notice>

                        )}

                        {editing && (

                            <Notice>

                                Você está editando um
                                rascunho existente.

                                <p>
                                    Revisão {editing.revision}.
                                    Nenhum novo pedido será criado.
                                </p>

                                <Button
                                    disabled={busy}
                                    onClick={clearSelection}
                                >
                                    Sair da edição sem salvar
                                </Button>

                            </Notice>

                        )}

                        {!supplier.active && (
                            <Notice error>
                                Fornecedor inativo.
                            </Notice>
                        )}

                        {invalidSelection && (
                            <Notice error>
                                Existem produtos selecionados
                                que não estão mais disponíveis.
                                Revise ou limpe a seleção.
                            </Notice>
                        )}

                    </section>

                    {!pending && error && (
                        <Notice error>{error}</Notice>
                    )}

                    <div className="factory-orders__workspace">

                        {/* PRODUTOS */}

                        <section className="purchases__panel factory-orders__catalog">

                            <h2>Produtos da fábrica</h2>

                            <label className="factory-orders__search">

                                <FiSearch />

                                <input
                                    value={query}
                                    placeholder="Buscar nome ou código"
                                    onChange={e =>
                                        setQuery(e.target.value)
                                    }
                                />

                            </label>

                            <select
                                value={filter}
                                aria-label="Filtrar produtos"
                                onChange={e =>
                                    setFilter(e.target.value)
                                }
                            >
                                <option value="available">
                                    Disponíveis
                                </option>

                                <option value="all">
                                    Todos os produtos
                                </option>

                                <option value="selected">
                                    Selecionados
                                </option>

                                <option value="unavailable">
                                    Indisponíveis
                                </option>

                            </select>

                            <small>
                                {filtered.length} produtos encontrados
                            </small>

                            <div className="factory-orders__catalog-list">

                                {filtered.map(item => {

                                    const code =
                                        item.factoryProduct.factoryCode

                                    return (

                                        <ProductRow
                                            key={code}
                                            item={item}
                                            disabled={disabled}
                                            quantity={
                                                quantities[code] ?? "0"
                                            }
                                            onChange={value =>
                                                changeQuantity(
                                                    code,
                                                    value
                                                )
                                            }
                                        />

                                    )
                                })}

                                {!filtered.length && (
                                    <Notice>
                                        Nenhum produto encontrado.
                                    </Notice>
                                )}

                            </div>

                        </section>

                        {/* RESUMO */}

                        <section className="purchases__panel factory-orders__summary">

                            <header className="purchases__heading">

                                <h2>
                                    <FiShoppingCart />
                                    {" Resumo do pedido"}
                                </h2>

                                <Button
                                    disabled={
                                        busy ||
                                        Boolean(pending)
                                    }
                                    onClick={clearSelection}
                                >
                                    <FiTrash2 />
                                    Limpar
                                </Button>

                            </header>

                            <div className="factory-orders__selected">

                                {selected.map(item => {

                                    const product =
                                        item.factoryProduct

                                    const code =
                                        product.factoryCode

                                    return (

                                        <article
                                            className="factory-orders__selected-item"
                                            key={code}
                                        >

                                            <strong>
                                                {product.description}
                                            </strong>

                                            <small>
                                                {item.crates}
                                                {" eng. · "}
                                                {number(
                                                    item.crates *
                                                    product.unitsPerCrate
                                                )}
                                                {" un."}
                                            </small>

                                            <div>

                                                <strong>
                                                    {money(Math.round(
                                                        item.crates *
                                                        product.grossCratePriceInCents *
                                                        (1 - product.discountRate)
                                                    ))}
                                                </strong>

                                                <button
                                                    type="button"
                                                    disabled={disabled}
                                                    aria-label={
                                                        "Remover " +
                                                        product.description
                                                    }
                                                    onClick={() =>
                                                        changeQuantity(code, "0")
                                                    }
                                                >
                                                    <FiTrash2 />
                                                </button>

                                            </div>

                                            {item.status !== "linked" && (
                                                <small className="factory-orders__warning">
                                                    <FiAlertTriangle />
                                                    {" Vinculação pendente"}
                                                </small>
                                            )}

                                        </article>

                                    )
                                })}

                                {!selected.length && (
                                    <Notice>
                                        Selecione os produtos
                                        que deseja comprar.
                                    </Notice>
                                )}

                            </div>

                            <Totals totals={totals} estimated />

                            <label className="factory-orders__notes">

                                <strong>Observações</strong>

                                <textarea
                                    rows={3}
                                    maxLength={2000}
                                    value={notes}
                                    disabled={disabled}
                                    placeholder="Observações internas do pedido"
                                    onChange={e =>
                                        setNotes(e.target.value)
                                    }
                                />

                            </label>

                            <Button
                                primary
                                disabled={
                                    disabled ||
                                    invalidSelection ||
                                    !selected.length
                                }
                                onClick={openReview}
                            >
                                {busy
                                    ? "Processando..."
                                                                            : editing
                                            ? "Revisar alterações"
                                            : "Revisar pedido"}
                            </Button>

                        </section>

                    </div>

                </>

            ))}

            {review && (

                <Popup
                    title="Revisar pedido à fábrica"
                    disabled={busy}
                    onClosePopup={() => {
                        if (!lock.current) {
                            setReview(null)
                        }
                    }}
                >

                    <div className="purchases-dialog">

                        {error && (
                            <Notice error>{error}</Notice>
                        )}

                        <OrderReview
                            preview={review.preview}
                            busy={busy}
                            onConfirm={confirmReview}
                            editing={Boolean(editing)}
                        />

                    </div>

                </Popup>

            )}

        </>
    )
}
