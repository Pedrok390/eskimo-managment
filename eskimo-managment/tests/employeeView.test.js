
import test from "node:test"
import assert from "node:assert/strict"

import {
    getEmployeeStatus,
    filterEmployees,
    summarizeEmployees,
    validateEmployeeList
} from "../src/utils/employeeView.js"

const employee = {
    _id: "employee-1",
    name: "Jose da Silva",
    email: "jose@example.invalid",
    role: "employee",
    store: "store-1",
    active: true,
    mustChangePassword: false
}

test("Funcionario regular aparece ativo", () => {
    assert.equal(getEmployeeStatus(employee).id, "active")
})

test("Funcionario desativado aparece inativo", () => {
    assert.equal(getEmployeeStatus({
        ...employee,
        active: false
    }).id, "inactive")
})

test("Primeiro acesso pendente identificado", () => {
    assert.equal(getEmployeeStatus({
        ...employee,
        mustChangePassword: true,
        invitationStatus: "sent"
    }).id, "pending")
})

test("Falha de convite identificada", () => {
    assert.equal(getEmployeeStatus({
        ...employee,
        mustChangePassword: true,
        invitationStatus: "failed"
    }).id, "failed")
})

test("Envio em andamento identificado", () => {
    assert.equal(getEmployeeStatus({
        ...employee,
        mustChangePassword: true,
        invitationStatus: "sending"
    }).id, "sending")
})

test("Convite antigo nao altera funcionario regular", () => {
    assert.equal(getEmployeeStatus({
        ...employee,
        invitationStatus: "sent"
    }).id, "active")
})

test("Busca ignora acentos e maiusculas", () => {
    assert.equal(
        filterEmployees([employee], "JOSE", "all").length,
        1
    )

    assert.equal(
        filterEmployees([employee], "Jos\u00e9", "all").length,
        1
    )
})

test("Busca por e-mail", () => {
    assert.equal(
        filterEmployees([employee], "example.invalid", "all").length,
        1
    )
})

test("Filtro de situacao", () => {
    assert.equal(
        filterEmployees([employee], "", "inactive").length,
        0
    )
})

test("Indicadores nao duplicam funcionarios", () => {
    assert.deepEqual(summarizeEmployees([
        employee,
        {
            ...employee,
            _id: "employee-2",
            mustChangePassword: true
        },
        {
            ...employee,
            _id: "employee-3",
            active: false
        }
    ]), {
        total: 3,
        active: 1,
        pending: 1,
        inactive: 1
    })
})

test("Lista de outra unidade bloqueada", () => {
    assert.throws(
        () => validateEmployeeList([employee], "store-2")
    )
})

test("Lista de proprietarios bloqueada", () => {
    assert.throws(() => validateEmployeeList([
        { ...employee, role: "owner" }
    ], "store-1"))
})

test("Lista duplicada bloqueada", () => {
    assert.throws(() => validateEmployeeList(
        [employee, employee],
        "store-1"
    ))
})

test("Lista valida da unidade aceita", () => {
    assert.deepEqual(
        validateEmployeeList([employee], "store-1"),
        [employee]
    )
})


test("Convite expirado aparece na tabela", () => {

    assert.equal(

        getEmployeeStatus({

            ...employee,

            mustChangePassword: true,

            invitationStatus: "sent",

            temporaryPasswordExpired: true

        }).id,

        "expired"
    )
})

test("Credencial bloqueada aparece na tabela", () => {

    assert.equal(

        getEmployeeStatus({

            ...employee,

            mustChangePassword: true,

            invitationStatus: "sent",

            temporaryPasswordBlocked: true

        }).id,

        "blocked"
    )
})

test("Funcionario regular nao herda bloqueio antigo", () => {

    assert.equal(

        getEmployeeStatus({

            ...employee,

            mustChangePassword: false,

            temporaryPasswordBlocked: true

        }).id,

        "active"
    )
})

test("Funcionario inativo possui prioridade visual", () => {

    assert.equal(

        getEmployeeStatus({

            ...employee,

            active: false,

            mustChangePassword: true,

            temporaryPasswordExpired: true

        }).id,

        "inactive"
    )
})
