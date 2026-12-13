
import test from "node:test";
import assert from "node:assert/strict";

import {
    getFiscalCancellationView
} from "../src/utils/fiscalCancellationView.js";

function fixture() {

    return {

        fiscal: {

            requested: false,

            issued: false,

            number: null
        },

        fiscalCancellation: {

            documentStatus: "not_issued",

            requiresFiscalReview: false,

            authorizationVerified: false,

            canCancelFiscal: false
        }
    };
}

test("Pedido comum preserva cancelamento comercial", () => {

    const result =
        getFiscalCancellationView(fixture());

    assert.equal(result.requiresFiscalReview, false);

    assert.equal(result.canCancelFiscal, false);
});

test("Resposta antiga ou incompleta exige revisao", () => {

    const sale = fixture();

    delete sale.fiscalCancellation;

    assert.equal(

        getFiscalCancellationView(sale)
            .requiresFiscalReview,

        true
    );
});

test("Nota com numero divergente exige revisao", () => {

    const sale = fixture();

    sale.fiscal.number = "1";

    assert.equal(

        getFiscalCancellationView(sale)
            .requiresFiscalReview,

        true
    );
});

test("Emissao desconhecida nao aparece como nao emitida", () => {

    const sale = fixture();

    sale.fiscal.issued = null;

    assert.equal(

        getFiscalCancellationView(sale)
            .documentStatus,

        "unknown"
    );
});

test("Resposta inconsistente nao habilita cancelamento fiscal", () => {

    const sale = fixture();

    sale.fiscalCancellation.canCancelFiscal = true;

    const result =
        getFiscalCancellationView(sale);

    assert.equal(result.requiresFiscalReview, true);

    assert.equal(result.canCancelFiscal, false);
});

test("Emissao registrada permanece bloqueada", () => {

    const sale = fixture();

    sale.fiscal.issued = true;

    sale.fiscal.number = "1";

    sale.fiscalCancellation.documentStatus =
        "issuance_recorded";

    sale.fiscalCancellation.requiresFiscalReview =
        true;

    const result =
        getFiscalCancellationView(sale);

    assert.equal(

        result.documentStatus,

        "issuance_recorded"
    );

    assert.equal(result.requiresFiscalReview, true);

    assert.equal(result.canCancelFiscal, false);
});
