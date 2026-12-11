import { useEffect, useRef, useState } from "react"
import { downloadFactoryOrderWorkbook } from "../../../utils/purchasesApi"

export default function FactoryWorkbookDownload({

    order,

    storeId,

    supplierId,

    activeTemplateId,

    busy,

    setBusy,

    lock

}) {

    const [downloading, setDownloading] =
        useState(false)

    const [error, setError] =
        useState("")

    const [message, setMessage] =
        useState("")

    const requestRef =
        useRef(null)

    const mounted =
        useRef(false)

    useEffect(() => {

        mounted.current = true

        return () => {

            mounted.current = false

            requestRef.current?.abort()
        }

    }, [])

    const validScope =

        String(order?.storeId) ===
            String(storeId) &&

        String(order?.supplierId) ===
            String(supplierId)

    const currentTemplate =

        Boolean(activeTemplateId) &&

        String(order?.templateId) ===
            String(activeTemplateId)

    const available =

        validScope &&

        currentTemplate &&

        order?.status === "draft" &&

        Number.isSafeInteger(
            order.revision
        ) &&

        order.revision > 0

    async function handleDownload() {

        if (

            !available ||

            busy ||

            downloading ||

            lock.current ||

            requestRef.current

        ) return

        const controller =
            new AbortController()

        requestRef.current = controller

        lock.current = true

        setBusy(true)

        setDownloading(true)

        setError("")

        setMessage("")

        try {

            const result =

                await downloadFactoryOrderWorkbook(

                    storeId,

                    supplierId,

                    order._id,

                    order.revision,

                    controller.signal
                )

            if (

                controller.signal.aborted ||

                !mounted.current

            ) return

            const url =
                URL.createObjectURL(
                    result.blob
                )

            const anchor =
                document.createElement("a")

            try {

                anchor.href = url

                anchor.download =
                    result.filename

                document.body.appendChild(
                    anchor
                )

                anchor.click()

            } finally {

                anchor.remove()

                setTimeout(() => {

                    URL.revokeObjectURL(url)

                }, 10000)
            }

            setMessage(

                "Download da planilha iniciado."
            )

        } catch (error) {

            if (

                !controller.signal.aborted &&

                mounted.current

            ) {

                setError(

                    error.message ||

                    "Não foi possível baixar a planilha."
                )
            }

        } finally {

            requestRef.current = null

            lock.current = false

            setBusy(false)

            if (mounted.current) {

                setDownloading(false)
            }
        }
    }

    return (

        <div className="factory-history__details">

            <strong>
                Planilha da fábrica
            </strong>

            <p>
                Baixe o modelo oficial preenchido
                com as quantidades e os valores
                deste pedido.
            </p>

            {!currentTemplate && (

                <p>
                    O pedido está vinculado a um
                    modelo que não está mais vigente.
                </p>

            )}

            {order.status !== "draft" && (

                <p>
                    Este pedido não está disponível
                    para exportação.
                </p>

            )}

            {error && (

                <div
                    role="alert"
                    className="purchases__notice purchases__notice_error"
                >
                    {error}
                </div>

            )}

            {message && (

                <div
                    role="status"
                    className="purchases__notice"
                >
                    {message}
                </div>

            )}

            <button

                type="button"

                className="purchases__button purchases__button_primary"

                disabled={

                    !available ||

                    busy ||

                    downloading

                }

                onClick={handleDownload}

            >

                {downloading

                    ? "Gerando planilha..."

                    : "Baixar planilha Excel"

                }

            </button>

        </div>
    )
}
