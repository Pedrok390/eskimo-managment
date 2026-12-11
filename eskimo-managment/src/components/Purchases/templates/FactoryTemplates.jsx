import { useEffect, useRef, useState } from "react"
import { FiUpload, FiDownload, FiRefreshCw, FiFileText } from "react-icons/fi"
import purchasesApi from "../../../utils/purchasesApi"
import Popup from "../../Popup/Popup"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"
import Metrics from "./FactoryTemplateMetrics"
import ProductTable from "./FactoryTemplateProductTable"
import Review from "./FactoryTemplateReview"
import { statusNames, date } from "./factoryTemplateUtils"

export default function FactoryTemplates({ storeId, supplier }) {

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
