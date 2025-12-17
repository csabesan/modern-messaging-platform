import { PoolClient, QueryResult, QueryResultRow } from 'pg';
declare class Database {
    private pool;
    constructor();
    query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
    getClient(): Promise<PoolClient>;
    transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T>;
    close(): Promise<void>;
    healthCheck(): Promise<boolean>;
}
export declare const db: Database;
export {};
//# sourceMappingURL=index.d.ts.map