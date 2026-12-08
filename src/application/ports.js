/**
 * Repository contracts for the application layer. Implementations use PostgreSQL,
 * while unit tests can provide small in-memory objects with the same methods.
 *
 * @typedef {Object} UserRepositoryPort
 * @property {(values: {name:string,email:string,passwordHash:string}) => Promise<import('../domain/models.js').User>} create
 * @property {(email:string) => Promise<import('../domain/models.js').User|null>} getByEmail
 * @property {(id:string) => Promise<import('../domain/models.js').User|null>} getById
 * @property {(limit:number,offset:number) => Promise<import('../domain/models.js').User[]>} list
 * @property {(id:string,values:object) => Promise<import('../domain/models.js').User|null>} update
 * @property {(id:string) => Promise<boolean>} delete
 *
 * @typedef {Object} BoardRepositoryPort
 * @property {(values: {name:string,description?:string}, managerId:string, database?:object) => Promise<import('../domain/models.js').Board>} create
 * @property {(userId:string) => Promise<import('../domain/models.js').Board[]>} listForUser
 * @property {(id:string) => Promise<import('../domain/models.js').Board|null>} getById
 * @property {(id:string, values:object) => Promise<import('../domain/models.js').Board|null>} update
 * @property {(id:string) => Promise<boolean>} delete
 * @property {(boardId:string,userId:string) => Promise<'manager'|'executor'|null>} roleFor
 *
 * @typedef {Object} TaskRepositoryPort
 * @property {(boardId:string,assigneeId?:string|null,limit?:number,offset?:number) => Promise<import('../domain/models.js').Task[]>} listByBoard
 * @property {(id:string) => Promise<import('../domain/models.js').Task|null>} getById
 * @property {(values:object) => Promise<import('../domain/models.js').Task>} create
 * @property {(id:string,values:object) => Promise<import('../domain/models.js').Task|null>} update
 * @property {(id:string) => Promise<boolean>} delete
 */
export {};
