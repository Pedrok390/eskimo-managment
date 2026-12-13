
import test from "node:test"
import assert from "node:assert/strict"

import {
    processLoginResponse,
    validateNewPassword
} from "../src/utils/managementLogin.js"

test("Login normal conclui autenticacao", async () => {

    const completed = []

    const result = await processLoginResponse({

        token: "regular-token",

        mustChangePassword: false

    }, async token => {

        completed.push(token)
    })

    assert.deepEqual(completed, ["regular-token"])

    assert.deepEqual(result, {

        mustChangePassword: false
    })
})

test("Token restrito nao conclui login administrativo", async () => {

    const result = await processLoginResponse({

        token: "restricted-token",

        mustChangePassword: true

    }, async () => {

        assert.fail("Login administrativo indevido")
    })

    assert.equal(result.mustChangePassword, true)

    assert.equal(result.token, "restricted-token")
})

test("Resposta sem token rejeitada", async () => {

    await assert.rejects(

        () => processLoginResponse({

            mustChangePassword: false

        }, async () => {

            assert.fail("Login indevido")
        })
    )
})

test("Resposta sem estado de primeiro acesso rejeitada", async () => {

    await assert.rejects(

        () => processLoginResponse({

            token: "invalid-response"

        }, async () => {

            assert.fail("Login indevido")
        })
    )
})

test("Falha ao obter usuario impede conclusao do login", async () => {

    await assert.rejects(

        () => processLoginResponse({

            token: "regular-token",

            mustChangePassword: false

        }, async () => {

            throw new Error("Falha de autenticacao")
        }),

        /Falha de autenticacao/
    )
})

test("Senha curta rejeitada", () => {

    assert.notEqual(

        validateNewPassword("12345678", "12345678"),

        ""
    )
})

test("Senhas divergentes rejeitadas", () => {

    assert.notEqual(

        validateNewPassword(

            "senha-segura-123",

            "senha-diferente-123"
        ),

        ""
    )
})

test("Senha acima do limite de bytes rejeitada", () => {

    const value = "a".repeat(73)

    assert.notEqual(

        validateNewPassword(value, value),

        ""
    )
})

test("Senha multibyte respeita limite do bcrypt", () => {

    const value = "\u00e9".repeat(37)

    assert.notEqual(

        validateNewPassword(value, value),

        ""
    )
})

test("Senha composta apenas por espacos rejeitada", () => {

    const value = " ".repeat(15)

    assert.notEqual(

        validateNewPassword(value, value),

        ""
    )
})

test("Senha definitiva valida aceita", () => {

    assert.equal(

        validateNewPassword(

            "senha-segura-123",

            "senha-segura-123"
        ),

        ""
    )
})
