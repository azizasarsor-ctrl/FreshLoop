import pg from 'pg';

/** The slice of a Postgres client the repository needs. */
export interface Tx {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
}

export interface Db {
  /**
   * Runs `fn` in one transaction with `app.user_id` set transaction-locally, so the row-level-security
   * policies see who is calling. Commits on success, rolls back on any error.
   */
  withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createPgDb(connectionString: string): Db {
  const pool = new pg.Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });

  return {
    async withUser(userId, fn) {
      if (!UUID.test(userId)) throw new Error('Refusing to set an invalid user id');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // is_local = true: the setting dies with the transaction, so a pooled connection never leaks an identity.
        await client.query("select set_config('app.user_id', $1, true)", [userId]);
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },
  };
}
