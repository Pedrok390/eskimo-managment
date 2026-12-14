import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

const root = process.cwd()

function read(file) {

    return fs.readFileSync(

        path.join(root, file),

        "utf8"
    )
}

function listFiles(directory) {

    const entries = fs.readdirSync(
        directory,
        { withFileTypes: true }
    )

    return entries.flatMap(entry => {

        const file = path.join(
            directory,
            entry.name
        )

        if (entry.isDirectory()) {

            return listFiles(file)
        }

        return /\.(js|jsx|ts|tsx|mjs|cjs)$/i.test(
            entry.name
        )

            ? [file]

            : []
    })
}

test("Login grava JWT no sessionStorage", () => {

    const source = read(
        "src/components/App.jsx"
    )

    assert.match(

        source,

        /sessionStorage\s*\.\s*setItem\s*\(\s*["']jwt["']/
    )
})

test("Aplicacao consulta JWT no sessionStorage", () => {

    const source = read(
        "src/components/App.jsx"
    )

    assert.match(

        source,

        /sessionStorage\s*\.\s*getItem\s*\(\s*["']jwt["']/
    )
})

test("API consulta JWT no sessionStorage", () => {

    const source = read(
        "src/utils/api.js"
    )

    assert.match(

        source,

        /sessionStorage\s*\.\s*getItem\s*\(\s*["']jwt["']/
    )
})

test("Logout remove JWT do sessionStorage", () => {

    const source = read(
        "src/utils/api.js"
    )

    assert.match(

        source,

        /sessionStorage\s*\.\s*removeItem\s*\(\s*["']jwt["']/
    )
})

test("WebSocket utiliza JWT da sessao atual", () => {

    const source = read(
        "src/utils/useManagementRealtime.js"
    )

    assert.match(

        source,

        /sessionStorage\s*\.\s*getItem\s*\(\s*["']jwt["']/
    )
})

test("Nenhum modulo le JWT do armazenamento persistente", () => {

    const files = listFiles(
        path.join(root, "src")
    )

    for (const file of files) {

        const source = fs.readFileSync(
            file,
            "utf8"
        )

        assert.doesNotMatch(

            source,

            /\blocalStorage\s*\.\s*(getItem|setItem)\s*\(\s*["']jwt["']/,

            file
        )
    }
})

test("Inicializacao remove token legado sem migrar sessao", () => {

    const source = read(
        "src/main.jsx"
    )

    assert.match(

        source,

        /localStorage\s*\.\s*removeItem\s*\(\s*["']jwt["']\s*\)/
    )

    assert.doesNotMatch(

        source,

        /\blocalStorage\s*\.\s*clear\s*\(/
    )

    assert.doesNotMatch(

        source,

        /\bsessionStorage\s*\.\s*setItem\s*\(/
    )
})

test("Recuperacao de vendas continua no localStorage", () => {

    const source = read(
        "src/utils/usePdvCart.js"
    )

    assert.match(

        source,

        /localStorage\s*\.\s*getItem\s*\(/
    )
})

test("Registros persistentes de venda permanecem preservados", () => {

    const source = read(
        "src/utils/usePdvSale.js"
    )

    assert.match(

        source,

        /localStorage\s*\.\s*setItem\s*\(/
    )
})
