
const LABELS = {

    not_issued:
        "N\u00e3o emitida",

    issuance_recorded:
        "Emiss\u00e3o registrada",

    unknown:
        "Situa\u00e7\u00e3o fiscal n\u00e3o verificada"
};

export function getFiscalCancellationView(sale) {

    const fiscal = sale?.fiscal;

    const status = sale?.fiscalCancellation;

    // Sem resposta valida do servidor,
    // manter o cancelamento indisponivel.

    const validNotIssued =

        status?.documentStatus === "not_issued" &&

        status.requiresFiscalReview === false &&

        status.canCancelFiscal === false &&

        status.authorizationVerified === false &&

        fiscal?.issued === false &&

        !fiscal?.number;

    const recorded =

        status?.documentStatus ===
            "issuance_recorded" &&

        status.requiresFiscalReview === true &&

        status.canCancelFiscal === false &&

        fiscal?.issued === true &&

        Boolean(fiscal?.number);

    const documentStatus = validNotIssued

        ? "not_issued"

        : recorded

            ? "issuance_recorded"

            : "unknown";

    const requiresFiscalReview =
        documentStatus !== "not_issued";

    let notice = "";

    if (documentStatus === "unknown") {

        notice =
            "Confira a situa\u00e7\u00e3o fiscal antes de cancelar a venda.";

    } else if (recorded) {

        notice =
            "O registro local de emiss\u00e3o n\u00e3o comprova autoriza\u00e7\u00e3o ou cancelamento pela SEFAZ.";

    } else if (fiscal?.requested) {

        notice =
            "N\u00e3o existe NFC-e emitida para cancelar. Uma pr\u00e9via fiscal n\u00e3o equivale a uma nota autorizada.";
    }

    return {

        documentStatus,

        label: LABELS[documentStatus],

        requiresFiscalReview,

        canCancelFiscal: false,

        notice
    };
}
