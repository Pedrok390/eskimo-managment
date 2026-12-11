import { useRef, useState } from "react"
import { FiTruck, FiPlus } from "react-icons/fi"
import purchasesApi from "../../utils/purchasesApi"
import Popup from "../Popup/Popup"
import FactoryMappings from "./FactoryMappings"
import FactoryOrders from "./FactoryOrders"
import FactoryTemplates from "./templates/FactoryTemplates"
import SupplierForm from "./suppliers/SupplierForm"
import useSuppliers from "./suppliers/useSuppliers"
import Button from "./shared/PurchaseButton"
import Notice from "./shared/PurchaseNotice"

export default function PurchasesWorkspace({ store, role }) {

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
