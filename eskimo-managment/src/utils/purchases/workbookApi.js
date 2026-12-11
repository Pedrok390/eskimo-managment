import { request } from "./client.js"

import { factoryOrderPath } from "./paths.js"

export async function downloadFactoryOrderWorkbook(
    storeId,
    supplierId,
    orderId,
    revision,
    signal
) {

    if (
        !/^[a-f0-9]{24}$/i.test(
            String(orderId || "")
        )
    ) {

        throw new Error(
            "Identificador do pedido inválido."
        )
    }

    if (

        !Number.isSafeInteger(revision) ||

        revision < 1

    ) {

        throw new Error(
            "Revisão do pedido inválida."
        )
    }

    const path =

        factoryOrderPath(
            storeId,
            supplierId
        ) +

        "/" +

        encodeURIComponent(orderId) +

        "/workbook?revision=" +

        encodeURIComponent(revision)

    const response = await request(
        path,
        {
            method: "GET",
            signal
        }
    )

    if (!response.ok) {

        throw new Error(
            "Não foi possível exportar o pedido."
        )
    }

    const contentType =

        response.headers.get(
            "content-type"
        ) || ""

    if (
        !contentType
            .toLowerCase()
            .includes(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            )
    ) {

        throw new Error(
            "O servidor retornou um arquivo inválido."
        )
    }

    const blob = await response.blob()

    if (

        blob.size < 4 ||

        blob.size > 5 * 1024 * 1024

    ) {

        throw new Error(
            "Tamanho da planilha inválido."
        )
    }

    // Conferir assinatura ZIP do XLSX.

    const signature =
        new Uint8Array(

            await blob.slice(0, 4)
                .arrayBuffer()
        )

    if (

        signature[0] !== 0x50 ||

        signature[1] !== 0x4B ||

        signature[2] !== 0x03 ||

        signature[3] !== 0x04

    ) {

        throw new Error(
            "A planilha recebida está corrompida."
        )
    }

    const serverRevision =
        response.headers.get(
            "x-factory-order-revision"
        )

    if (

        serverRevision !== null &&

        Number(serverRevision) !== revision

    ) {

        throw new Error(
            "A revisão recebida não corresponde ao pedido."
        )
    }

    const disposition =

        response.headers.get(
            "content-disposition"
        ) || ""

    const filenameMatch =

        /filename="([a-zA-Z0-9_-]+\.xlsx)"/i
            .exec(disposition)

    const filename =

        filenameMatch?.[1] ||

        "Pedido-" +

        orderId +

        "-r" +

        revision +

        ".xlsx"

    return {
        blob,
        filename
    }
}
