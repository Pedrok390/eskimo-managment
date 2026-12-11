import { orderMethods } from "./purchases/ordersApi.js"

import { mappingMethods } from "./purchases/mappingsApi.js"

import { supplierMethods } from "./purchases/suppliersApi.js"

import { templateMethods } from "./purchases/templatesApi.js"

const purchasesApi = {
    ...orderMethods,
    ...mappingMethods,
    ...supplierMethods,
    ...templateMethods
}

export default purchasesApi

export * from "./purchases/workbookApi.js"

export * from "./purchases/emailApi.js"

export * from "./purchases/receivingApi.js"

