
export function getEmployeeStatus(employee) {
    if (employee.active !== true) {
        return {
            id: "inactive",
            label: "Inativo",
            tone: "neutral"
        }
    }

    if (employee.mustChangePassword === true) {
        if (employee.invitationStatus === "failed") {
            return {
                id: "failed",
                label: "Falha no envio",
                tone: "danger"
            }
        }

        if (employee.invitationStatus === "sending") {
            return {
                id: "sending",
                label: "Enviando convite",
                tone: "info"
            }
        }

        if (employee.temporaryPasswordBlocked === true) {
            return {
                id: "blocked",
                label: "Credencial bloqueada",
                tone: "danger"
            }
        }

        if (employee.temporaryPasswordExpired === true) {
            return {
                id: "expired",
                label: "Convite expirado",
                tone: "warning"
            }
        }

        return {
            id: "pending",
            label: "Aguardando troca de senha",
            tone: "warning"
        }
    }

    return {
        id: "active",
        label: "Ativo",
        tone: "success"
    }
}

function normalizeSearch(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

export function filterEmployees(employees, search, status) {
    const term = normalizeSearch(search)

    return employees.filter(employee => {
        const matchesText =
            normalizeSearch(employee.name).includes(term) ||
            normalizeSearch(employee.email).includes(term)

        const matchesStatus =
            status === "all" ||
            getEmployeeStatus(employee).id === status

        return matchesText && matchesStatus
    })
}

export function summarizeEmployees(employees) {
    return {
        total: employees.length,

        active: employees.filter(
            employee =>
                getEmployeeStatus(employee).id === "active"
        ).length,

        pending: employees.filter(
            employee =>
                employee.active === true &&
                employee.mustChangePassword === true
        ).length,

        inactive: employees.filter(
            employee => employee.active !== true
        ).length
    }
}

export function validateEmployeeList(data, storeId) {
    if (
        !Array.isArray(data) ||
        data.some(employee =>
            !employee ||
            !employee._id ||
            employee.role !== "employee" ||
            String(employee.store) !== String(storeId)
        )
    ) {
        throw new Error(
            "Lista de funcionarios da unidade invalida."
        )
    }

    if (
        new Set(data.map(employee => employee._id)).size !==
        data.length
    ) {
        throw new Error("Lista de funcionarios duplicada.")
    }

    return data
}
